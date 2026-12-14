/*
 * Validation of Signal methodology 3.0.0 against real creative and the real model.
 *
 *   npx tsx scripts/validate-v3.ts <manifest.json> [--repeats 3] [--out validation-v3] [--measure-only]
 *
 * For every asset in the manifest it runs the same pipeline the app runs (runV3Pipeline) and records:
 *   fresh      N runs with NO cache: every run extracts evidence and assesses afresh (repeatability of scores and categories)
 *   cached     one more run with the cache warm: must cost zero tokens and give an identical assessment (determinism of scoring)
 *   context    the same file under a different objective: evidence must be reused (no vision call), only the assessment repeats
 *   revision   where the manifest names a `revisionOf`, the score change between the two and which categories moved
 *   human      where the manifest gives independent human ratings (overall 0-100 and/or per category 0-4), agreement with them
 *   cost       tokens per stage and, only if the provider's prices are given, cost; wall time per stage
 *
 * Nothing is simulated. With no ANTHROPIC_API_KEY it stops and exits 2 ("blocked", never "passed"), unless --measure-only, which runs
 * only the deterministic stages (probe, sound, cuts and movement, frame plan and coverage, transcription if GROQ_API_KEY is set) and
 * reports their timing. Prices are never assumed: set SIGNAL_PRICE_INPUT_PER_MTOK and SIGNAL_PRICE_OUTPUT_PER_MTOK (USD).
 *
 * Manifest entry: { id, kind, file | slides[], format: "video"|"static"|"carousel", placements: Platform[], objective?, contrastObjective?,
 *   revisionOf?, human?: { overall?: number, categories?: Record<CategoryId, 0-4>, raters?: number } }
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isPlatform, type Platform } from "../src/app/signal/data";
import { isObjective, type Objective } from "../src/app/signal/methodology";
import { HOOK_WINDOW_SECONDS } from "../src/app/signal/data";
import { detectAudioEvidence } from "../src/lib/signal/criteria";
import { analyseShots } from "../src/lib/signal/shots";
import { coverageOf, planFrameTimesV3, type AssetEvidence } from "../src/lib/signal/v3/evidence";
import { probeImageFile, probeVideoFile } from "../src/lib/signal/v3/probe";
import { runV3Pipeline, type V3Cache } from "../src/lib/signal/v3/pipeline";
import { transcribeSpeech } from "../src/lib/signal/v3/transcribe";
import type { Judgements } from "../src/lib/signal/v3/judgements";
import type { V3Assessment } from "../src/lib/signal/v3/types";
import type { CategoryId } from "../src/lib/signal/v3/config";

type Entry = {
  id: string; kind: string; file?: string; slides?: string[]; format: "video" | "static" | "carousel"; placements: Platform[];
  objective?: Objective; contrastObjective?: Objective; revisionOf?: string;
  human?: { overall?: number; categories?: Partial<Record<CategoryId, number>>; raters?: number };
};

function memoryCache(): V3Cache & { hits: { evidence: number; assessment: number } } {
  const ev = new Map<string, AssetEvidence>();
  const as = new Map<string, Judgements>();
  const hits = { evidence: 0, assessment: 0 };
  return {
    hits,
    getEvidence: async (h) => { const x = ev.get(h) ?? null; if (x) hits.evidence++; return x; },
    setEvidence: async (h, e) => { ev.set(h, e); },
    getAssessment: async (k) => { const x = as.get(k) ?? null; if (x) hits.assessment++; return x; },
    setAssessment: async (k, j) => { as.set(k, j); },
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };
function spearman(a: number[], b: number[]): number | null {
  if (a.length < 3) return null;
  const rank = (xs: number[]) => { const s = xs.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]); const r = new Array(xs.length); s.forEach(([, i], k) => (r[i] = k + 1)); return r as number[]; };
  const ra = rank(a), rb = rank(b);
  const ma = mean(ra), mb = mean(rb);
  const num = ra.reduce((acc, x, i) => acc + (x - ma) * (rb[i] - mb), 0);
  const den = Math.sqrt(ra.reduce((acc, x) => acc + (x - ma) ** 2, 0) * rb.reduce((acc, x) => acc + (x - mb) ** 2, 0));
  return den === 0 ? null : Math.round((num / den) * 100) / 100;
}
const levelsOf = (v: V3Assessment) => Object.fromEntries([...v.strategy, ...(v.placements[0]?.platform ?? [])].map((k) => [k.id, k.level]));

async function measureOnly(e: Entry, base: string) {
  const file = path.resolve(base, e.file ?? "");
  const t0 = Date.now();
  if (e.format !== "video") {
    const facts = await probeImageFile(file);
    return { id: e.id, ms: Date.now() - t0, facts };
  }
  const facts = await probeVideoFile(file);
  const tProbe = Date.now();
  const [audio, shots] = await Promise.all([detectAudioEvidence(file, facts.durationSeconds), analyseShots(file)]);
  const tMeasure = Date.now();
  const window = Math.max(5, ...e.placements.map((p) => HOOK_WINDOW_SECONDS[p]));
  const frames = planFrameTimesV3(facts.durationSeconds ?? 0, window, shots?.cuts ?? []);
  const speech = await transcribeSpeech(file, audio.status === "detected" || audio.status === "too_quiet");
  const tSpeech = Date.now();
  return {
    id: e.id,
    facts: { size: `${facts.width}x${facts.height}`, duration: facts.durationSeconds, codec: facts.videoCodec, audio: facts.audioCodec, fps: facts.frameRate, kbps: facts.bitrateKbps, bytes: facts.sizeBytes },
    audio: audio.status,
    cutsAtLeast: shots?.cuts.length ?? null,
    motionFrom: shots?.motionOnsetSeconds ?? null,
    frames,
    coverage: coverageOf(frames, facts.durationSeconds, window),
    speech: speech.status === "transcribed" ? `${speech.segments.length} segments` : speech.status === "no_speech" ? "no speech" : `not measured: ${speech.reason}`,
    ms: { probe: tProbe - t0, soundAndShots: tMeasure - tProbe, transcription: tSpeech - tMeasure, total: tSpeech - t0 },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const manifestPath = args.find((a) => !a.startsWith("--"));
  const flag = (n: string, d?: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] ?? d : d; };
  const measure = args.includes("--measure-only");
  const repeats = Math.max(1, Number(flag("repeats", "3")));
  const out = flag("out", "validation-v3")!;
  if (!manifestPath || !existsSync(manifestPath)) { console.error("Blocked: give a manifest file (see the header of this script)."); process.exit(2); }
  const base = path.dirname(path.resolve(manifestPath));
  const raw = JSON.parse(readFileSync(manifestPath, "utf8")) as Entry[];
  const problems: string[] = [];
  for (const e of raw) {
    if (!e.id || !["video", "static", "carousel"].includes(e.format)) problems.push(`${e.id ?? "?"}: needs an id and a format.`);
    if (!Array.isArray(e.placements) || e.placements.length === 0 || !e.placements.every(isPlatform)) problems.push(`${e.id}: placements must be known placements.`);
    const files = e.format === "carousel" ? e.slides ?? [] : [e.file ?? ""];
    for (const f of files) if (!existsSync(path.resolve(base, f))) problems.push(`${e.id}: file not found: ${f}`);
    if (e.objective && !isObjective(e.objective)) problems.push(`${e.id}: unknown objective ${e.objective}.`);
  }
  if (problems.length) { console.error(`Blocked:\n${problems.join("\n")}`); process.exit(2); }
  mkdirSync(out, { recursive: true });

  if (measure) {
    const rows = [];
    for (const e of raw) rows.push(await measureOnly(e, base));
    writeFileSync(path.join(out, "measure.json"), JSON.stringify(rows, null, 2));
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY) { console.error("Blocked: ANTHROPIC_API_KEY is not set, so the model stages cannot run. Use --measure-only for the deterministic stages."); process.exit(2); }
  const priceIn = Number(process.env.SIGNAL_PRICE_INPUT_PER_MTOK);
  const priceOut = Number(process.env.SIGNAL_PRICE_OUTPUT_PER_MTOK);
  const cost = (t: { input: number; output: number }) => (Number.isFinite(priceIn) && Number.isFinite(priceOut) && priceIn > 0 ? Math.round(((t.input * priceIn + t.output * priceOut) / 1e6) * 10000) / 10000 : null);

  const results: Record<string, unknown>[] = [];
  const byId = new Map<string, V3Assessment>();
  for (const e of raw) {
    const input = e.format === "carousel" ? { format: "carousel" as const, slidePaths: (e.slides ?? []).map((s) => path.resolve(base, s)) } : { format: e.format, filePath: path.resolve(base, e.file!) };
    const objective = e.objective ?? "general";
    const fresh: { v3: V3Assessment; stats: Awaited<ReturnType<typeof runV3Pipeline>>["stats"] }[] = [];
    for (let i = 0; i < repeats; i++) {
      const r = await runV3Pipeline(input as never, e.placements, { objective });
      fresh.push({ v3: r.v3, stats: r.stats });
    }
    const warm = memoryCache();
    const first = await runV3Pipeline(input as never, e.placements, { objective, cache: warm });
    const again = await runV3Pipeline(input as never, e.placements, { objective, cache: warm });
    const contrast = e.contrastObjective ? await runV3Pipeline(input as never, e.placements, { objective: e.contrastObjective, cache: warm }) : null;
    const scores = fresh.map((f) => f.v3.readiness);
    const cats = Object.keys(levelsOf(fresh[0].v3));
    const categoryAgreement = cats.map((c) => ({ c, same: fresh.every((f) => levelsOf(f.v3)[c] === levelsOf(fresh[0].v3)[c]) }));
    byId.set(e.id, fresh[0].v3);
    const tokens = fresh.map((f) => ({ input: f.stats.evidence.tokens.input + f.stats.assessment.tokens.input, output: f.stats.evidence.tokens.output + f.stats.assessment.tokens.output }));
    results.push({
      id: e.id, kind: e.kind, objective, placements: e.placements,
      readiness: { runs: scores, mean: Math.round(mean(scores) * 10) / 10, sd: Math.round(sd(scores) * 10) / 10, range: [Math.min(...scores), Math.max(...scores)] },
      components: fresh.map((f) => ({ platform: f.v3.platformScore, strategy: f.v3.strategyScore, technical: f.v3.technical })),
      categoryLevelAgreement: Math.round((categoryAgreement.filter((x) => x.same).length / Math.max(1, cats.length)) * 100) / 100,
      provisional: fresh.map((f) => f.v3.provisional),
      findings: fresh[0].v3.findings.map((f) => `${f.class}: ${f.title}`),
      cachedRepeat: { identical: JSON.stringify(first.v3) === JSON.stringify(again.v3), tokens: again.stats.evidence.tokens.input + again.stats.assessment.tokens.input, evidenceCached: again.stats.evidence.cached, assessmentCached: again.stats.assessment.cached },
      contextChange: contrast ? { objective: e.contrastObjective, evidenceReused: contrast.stats.evidence.cached, assessmentRepeated: !contrast.stats.assessment.cached, readiness: contrast.v3.readiness } : null,
      tokens: { perRun: tokens, meanInput: Math.round(mean(tokens.map((t) => t.input))), meanOutput: Math.round(mean(tokens.map((t) => t.output))) },
      costUsd: tokens.map(cost),
      ms: fresh.map((f) => ({ total: f.stats.totalMs, measure: f.stats.measureMs, evidence: f.stats.evidence.ms, assessment: f.stats.assessment.ms, transcription: f.stats.transcription.ms })),
      human: e.human ?? null,
    });
  }
  // Revisions and human agreement, across the set.
  const revisions = raw.filter((e) => e.revisionOf && byId.has(e.revisionOf)).map((e) => ({ id: e.id, of: e.revisionOf, delta: byId.get(e.id)!.readiness - byId.get(e.revisionOf!)!.readiness }));
  const rated = raw.filter((e) => typeof e.human?.overall === "number");
  const overallAgreement = spearman(rated.map((e) => e.human!.overall!), rated.map((e) => byId.get(e.id)!.readiness));
  const catPairs: [number, number][] = [];
  for (const e of raw) for (const [c, h] of Object.entries(e.human?.categories ?? {})) { const l = levelsOf(byId.get(e.id)!)[c]; if (typeof l === "number" && typeof h === "number") catPairs.push([h, l]); }
  const report = {
    methodology: "3.0.0", generatedAt: new Date().toISOString(), repeats, assets: results, revisions,
    human: { ratedAssets: rated.length, spearmanOverall: overallAgreement, categoryPairs: catPairs.length, categoryExactAgreement: catPairs.length ? Math.round((catPairs.filter(([h, l]) => h === l).length / catPairs.length) * 100) / 100 : null, categoryWithinOne: catPairs.length ? Math.round((catPairs.filter(([h, l]) => Math.abs(h - l) <= 1).length / catPairs.length) * 100) / 100 : null },
  };
  writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
