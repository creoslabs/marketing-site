/*
 * Live validation of the Signal analysis engine (methodology 2.2.0) against real creative and the real model.
 *
 *   npx tsx scripts/validate-live.ts <manifest.json> [--repeats 3] [--out validation-out] [--dry-run]
 *
 * It runs the same pipeline the app runs, with no judgement cache (every run calls the model), and records for each asset and each
 * repeat: how the creative was read, which checks applied, the technical and strategic results, the recommendations, the scores,
 * the methodology version, how long it took, the tokens used and, only if you supply the provider's prices, the estimated cost.
 * Where the manifest gives an expected outcome (reviewed by a person), each run is checked against it. Nothing is simulated:
 * with no key, no files or no manifest it stops and says what is missing, and exits non-zero. That is "blocked", not "passed".
 *
 * Prerequisites (all required for a real run):
 *   ANTHROPIC_API_KEY                    the server key the app uses
 *   SIGNAL_PRICE_INPUT_PER_MTOK          USD per million input tokens for the model in use (from the provider's price list)
 *   SIGNAL_PRICE_OUTPUT_PER_MTOK         USD per million output tokens
 *   ffmpeg                               bundled via @ffmpeg-installer/ffmpeg
 *   authorised creative files            listed in the manifest, with a person's expected outcomes where practical
 * Prices are never assumed. Without them the cost column reads "not computed" and token counts are still recorded.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { assess, METHODOLOGY_VERSION } from "../src/app/signal/methodology";
import { buildRecommendations, testIdeasOf } from "../src/app/signal/presentation";
import { applyCorrection } from "../src/lib/signal/context-correction";
import { runStaticPipeline, runVideoPipeline } from "../src/lib/signal/pipeline";
import { AI_VERSION } from "../src/lib/signal/claude";
import { PLATFORMS, type Platform } from "../src/app/signal/data";

export type Expect = {
  archetype?: string[]; // any of these is acceptable
  productionStyle?: string[];
  // Checks that must be set aside (not applicable or optional) for this creative, by internal name.
  setAside?: string[];
  // Checks that must still be scored (the outcome must not be switched off).
  scored?: string[];
  mustRecommend?: string[]; // regular expressions, matched against the revision brief
  mustNotRecommend?: string[];
  scoreRange?: [number, number];
  // Whether the creative is silent. Compared with what the file measures.
  silent?: boolean;
};
export type Entry = { id: string; kind: string; file: string; format: "video" | "static"; platforms: Platform[]; objective?: string; expect?: Expect; reviewedBy?: string };

export function validateManifest(raw: unknown, baseDir: string): { entries: Entry[]; problems: string[] } {
  const problems: string[] = [];
  const list = Array.isArray(raw) ? raw : [];
  if (!Array.isArray(raw)) problems.push("The manifest must be a JSON array.");
  const entries: Entry[] = [];
  for (const [i, e] of list.entries()) {
    const at = `entry ${i + 1}${e?.id ? ` (${e.id})` : ""}`;
    if (!e || typeof e !== "object") { problems.push(`${at}: not an object.`); continue; }
    if (typeof e.id !== "string" || !e.id) problems.push(`${at}: needs an id.`);
    if (e.format !== "video" && e.format !== "static") problems.push(`${at}: format must be "video" or "static".`);
    if (!Array.isArray(e.platforms) || e.platforms.length === 0 || e.platforms.some((p: string) => !(PLATFORMS as string[]).includes(p))) problems.push(`${at}: platforms must be a non-empty list of: ${PLATFORMS.join(", ")}.`);
    if (typeof e.file !== "string" || !existsSync(path.resolve(baseDir, e.file))) problems.push(`${at}: file not found: ${e?.file}`);
    entries.push(e as Entry);
  }
  return { entries, problems };
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const sd = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
const jaccard = (a: string[], b: string[]) => { const A = new Set(a), B = new Set(b); const i = [...A].filter((x) => B.has(x)).length; return A.size + B.size - i === 0 ? 1 : i / (A.size + B.size - i); };

export type Run = {
  id: string; repeat: number; methodologyVersion: string; aiVersion: string; durationMs: number;
  tokens: { input: number; output: number } | null; costUsd: number | null;
  context: unknown; audio: unknown; scores: Record<string, number>; strategicScore: number; technicalScore: number | null;
  applicability: Record<string, { name: string; status: string; optional: boolean; reason: string }[]>;
  technical: Record<string, { name: string; status: string; evidence: string }[]>;
  recommendations: { title: string; type: string; timestamps: number[]; criteria: string[]; actions: string[] }[]; testIdeas: string[];
  evidence: { sampledFrames?: number; frameTimes?: number[] };
  checks: { name: string; pass: boolean; detail?: string }[];
};

async function main() {
  const args = process.argv.slice(2);
  const manifestPath = args.find((a) => !a.startsWith("--"));
  const flag = (n: string, d?: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] ?? d : d; };
  const dry = args.includes("--dry-run");
  const repeats = Math.max(1, Number(flag("repeats", "2")) || 2);
  const out = path.resolve(flag("out", "validation-out")!);

  const blocked: string[] = [];
  if (!manifestPath) blocked.push("No manifest given. See scripts/validate-live.example.json.");
  let entries: Entry[] = [];
  if (manifestPath) {
    if (!existsSync(manifestPath)) blocked.push(`Manifest not found: ${manifestPath}`);
    else {
      const v = validateManifest(JSON.parse(readFileSync(manifestPath, "utf8")), path.dirname(path.resolve(manifestPath)));
      entries = v.entries;
      blocked.push(...v.problems);
    }
  }
  const key = !!process.env.ANTHROPIC_API_KEY?.trim();
  if (!dry && !key) blocked.push("ANTHROPIC_API_KEY is not set. The live model cannot be called.");
  const pIn = Number(process.env.SIGNAL_PRICE_INPUT_PER_MTOK), pOut = Number(process.env.SIGNAL_PRICE_OUTPUT_PER_MTOK);
  const priced = Number.isFinite(pIn) && pIn > 0 && Number.isFinite(pOut) && pOut > 0;
  if (!priced) console.warn("Note: SIGNAL_PRICE_INPUT_PER_MTOK / SIGNAL_PRICE_OUTPUT_PER_MTOK not set, so cost will read \"not computed\".");

  if (blocked.length) {
    console.error("BLOCKED. Live validation did not run:\n - " + blocked.join("\n - "));
    process.exit(2);
  }
  console.log(`Methodology ${METHODOLOGY_VERSION} · ${entries.length} asset(s) × ${repeats} run(s) · ${dry ? "DRY RUN (no model calls)" : "LIVE"}`);
  if (dry) { for (const e of entries) console.log(`  would analyse ${e.id} (${e.kind}, ${e.format}) on ${e.platforms.join(", ")}`); return; }

  mkdirSync(out, { recursive: true });
  const runs: Run[] = [];
  for (const e of entries) {
    for (let r = 1; r <= repeats; r++) {
      const file = path.resolve(path.dirname(path.resolve(manifestPath!)), e.file);
      const started = Date.now();
      // No cache: each run is a fresh judgement, so repeats measure the model's stability.
      const res = e.format === "video" ? await runVideoPipeline(file, e.platforms, { objective: (e.objective ?? "general") as never }) : await runStaticPipeline(file, e.platforms, { objective: (e.objective ?? "general") as never });
      const durationMs = Date.now() - started;
      const context = applyCorrection(res.meta.creativeContext ?? null, null);
      const tokens = res.meta.tokens ?? null;
      const costUsd = priced && tokens ? (tokens.input * pIn + tokens.output * pOut) / 1_000_000 : null;
      const assessments = e.platforms.map((p, i) => assess({ platform: p, format: e.format, objective: (e.objective ?? "general") as never, criteria: res.platformResults[i]?.criteria ?? res.criteria, width: res.width, height: res.height, durationSeconds: res.durationSeconds, audio: res.meta.audio?.status, context, unverified: res.meta.unverifiedChecks?.[p] } as never));
      const recs = buildRecommendations({ assessment: assessments[0], assessments, topFix: { ...res.topFix }, fixPlan: res.fixPlan, format: e.format, durationSeconds: res.durationSeconds, objective: e.objective ?? null, context, silentFile: res.meta.audio?.status === "no_track" || res.meta.audio?.status === "silent" });
      const brief = recs.flatMap((x) => [x.title, ...x.actions.map((a) => a.text)]).join(" | ");
      const ex = e.expect ?? {};
      const checks: Run["checks"] = [];
      const c = (name: string, pass: boolean, detail?: string) => checks.push({ name, pass, detail });
      if (ex.archetype) c("archetype", ex.archetype.includes(String((context as { archetype?: string } | null)?.archetype)), String((context as { archetype?: string } | null)?.archetype));
      if (ex.productionStyle) c("production style", ex.productionStyle.includes(String((context as { productionStyle?: string } | null)?.productionStyle)), String((context as { productionStyle?: string } | null)?.productionStyle));
      for (const n of ex.setAside ?? []) c(`set aside: ${n}`, assessments[0].strategic.some((s) => s.name === n && s.status === "na"));
      for (const n of ex.scored ?? []) c(`still scored: ${n}`, assessments[0].strategic.some((s) => s.name === n && s.status !== "na"));
      for (const re of ex.mustRecommend ?? []) c(`recommends /${re}/`, new RegExp(re, "i").test(brief));
      for (const re of ex.mustNotRecommend ?? []) c(`does not recommend /${re}/`, !new RegExp(re, "i").test(brief));
      if (ex.scoreRange) c("score in expected range", res.score >= ex.scoreRange[0] && res.score <= ex.scoreRange[1], String(res.score));
      if (ex.silent !== undefined) c("silent as expected", ex.silent === (res.meta.audio?.status === "no_track" || res.meta.audio?.status === "silent"), String(res.meta.audio?.status));
      runs.push({
        id: e.id, repeat: r, methodologyVersion: res.meta.methodologyVersion, aiVersion: AI_VERSION, durationMs, tokens, costUsd, context, audio: res.meta.audio ?? null,
        scores: Object.fromEntries(assessments.map((a) => [a.platform, a.readiness])), strategicScore: res.strategicScore, technicalScore: res.technicalScore,
        applicability: Object.fromEntries(assessments.map((a) => [a.platform, a.strategic.map((s) => ({ name: s.name, status: s.status, optional: s.applicability === "optional", reason: s.evidence.slice(0, 200) }))])),
        technical: Object.fromEntries(assessments.map((a) => [a.platform, a.technical.map((t) => ({ name: t.name, status: t.status, evidence: t.evidence }))])),
        recommendations: recs.map((x) => ({ title: x.title, type: x.type, timestamps: x.timestamps, criteria: x.criteriaRaw, actions: x.actions.map((a) => a.text) })),
        testIdeas: testIdeasOf(res.fixPlan, context),
        evidence: { sampledFrames: res.meta.sampledFrames, frameTimes: res.meta.frameTimes }, checks,
      });
      console.log(`  ${e.id} #${r}: score ${res.score}, ${durationMs} ms, ${tokens ? `${tokens.input}+${tokens.output} tokens` : "no token record"}, ${checks.filter((x) => !x.pass).length} expectation(s) failed`);
    }
  }
  // Stability across repeats, per asset.
  const stability = entries.map((e) => {
    const rs = runs.filter((r) => r.id === e.id);
    const primary = rs.map((r) => Object.values(r.scores)[0]);
    return { id: e.id, runs: rs.length, scoreMedian: median(primary), scoreSd: Number(sd(primary).toFixed(2)), scoreRange: [Math.min(...primary), Math.max(...primary)], recommendationTitleSimilarity: rs.length > 1 ? Number((rs.slice(1).reduce((a, r) => a + jaccard(rs[0].recommendations.map((x) => x.title.toLowerCase()), r.recommendations.map((x) => x.title.toLowerCase())), 0) / (rs.length - 1)).toFixed(2)) : null, medianDurationMs: median(rs.map((r) => r.durationMs)), totalCostUsd: priced ? Number(rs.reduce((a, r) => a + (r.costUsd ?? 0), 0).toFixed(4)) : null };
  });
  const failed = runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => ({ id: r.id, repeat: r.repeat, ...c })));
  const report = { generatedAt: new Date().toISOString(), methodologyVersion: METHODOLOGY_VERSION, aiVersion: AI_VERSION, priced, runs, stability, expectationsFailed: failed, reviewedExpectations: entries.filter((e) => e.expect).length, unreviewed: entries.filter((e) => !e.expect).map((e) => e.id) };
  writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2));
  const md = ["# Signal live validation", `Methodology ${METHODOLOGY_VERSION} · ${AI_VERSION} · ${new Date().toISOString()}`, "", "| Asset | Runs | Score median | SD | Range | Rec. similarity | Median ms | Cost (USD) |", "|---|---|---|---|---|---|---|---|", ...stability.map((s) => `| ${s.id} | ${s.runs} | ${s.scoreMedian} | ${s.scoreSd} | ${s.scoreRange.join("–")} | ${s.recommendationTitleSimilarity ?? "n/a"} | ${s.medianDurationMs} | ${s.totalCostUsd ?? "not computed"} |`), "", failed.length ? `## Expectations not met (${failed.length})\n${failed.map((f) => `- ${f.id} #${f.repeat}: ${f.name}${f.detail ? ` (${f.detail})` : ""}`).join("\n")}` : "All stated expectations met.", "", report.unreviewed.length ? `Assets with no human-reviewed expectation (their results are recorded but not judged): ${report.unreviewed.join(", ")}` : ""].join("\n");
  writeFileSync(path.join(out, "report.md"), md);
  console.log(`\nWrote ${path.join(out, "report.json")} and report.md. ${failed.length} expectation(s) not met.`);
  if (failed.length) process.exitCode = 1;
}

if (process.argv[1] && /validate-live\.ts$/.test(process.argv[1])) main().catch((e) => { console.error(e); process.exit(1); });
