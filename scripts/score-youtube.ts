// Scores a local video or image for the YouTube placements, so the scoring can
// be tried without uploading anything.
//
//   npx tsx scripts/score-youtube.ts path/to/ad.mp4
//   npx tsx scripts/score-youtube.ts path/to/ad.mp4 --objective sales
//   npx tsx scripts/score-youtube.ts path/to/ad.mp4 --ai        (real analysis; spends Claude credits)
//
// Without --ai nothing is sent anywhere. It measures what code can measure
// (dimensions, length, audio onset, cuts) and runs the technical checks and the
// guideline checks. The AI-judged criteria (product, message, hook elements,
// safe zone) are skipped, and the readiness number is only for those checks.
import { readFileSync } from "node:fs";
import path from "node:path";
import { probeVideo, probeImage } from "../src/lib/signal/media";
import { detectAudioEvidence, cutPaceCheck, durationCriterion, audioOnsetCriterion } from "../src/lib/signal/criteria";
import { analyseShots, CUT_DETECTOR_VALIDATED } from "../src/lib/signal/shots";
import { runVideoPipeline, runStaticPipeline } from "../src/lib/signal/pipeline";
import { assess, fitCriteria, isObjective, STRATEGIC_LABEL, TECHNICAL_LABEL, type Objective } from "../src/app/signal/methodology";
import { PLATFORM_LABEL, type Criterion, type Platform } from "../src/app/signal/data";
import { formatClock, dimensionsLabel } from "../src/app/signal/format";

const YOUTUBE: Platform[] = ["YouTube Shorts", "YouTube Demand Gen", "YouTube In-Stream"];

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--objective");
  if (!file) return console.error("Usage: npx tsx scripts/score-youtube.ts <file> [--objective sales] [--ai]");
  readFileSync(file); // fail early if it can't be read
  const oi = args.indexOf("--objective");
  const objective: Objective = oi >= 0 && isObjective(args[oi + 1]) ? (args[oi + 1] as Objective) : "general";
  const isImage = /\.(png|jpe?g|webp)$/i.test(file);
  const format = isImage ? "static" : "video";
  console.log(`\n${path.basename(file)} · ${format} · objective: ${objective}\n`);

  if (args.includes("--ai")) {
    const run = isImage ? runStaticPipeline : runVideoPipeline;
    const r = await run(file, YOUTUBE, { objective });
    for (const p of r.platformResults) {
      const a = assess({ platform: p.platform, format, objective, criteria: p.criteria, width: r.width, height: r.height, durationSeconds: r.durationSeconds });
      print(p.platform, a);
    }
    return;
  }

  const meta: { width: number; height: number; durationSeconds?: number } = isImage ? await probeImage(file) : await probeVideo(file);
  const duration = meta.durationSeconds;
  console.log(dimensionsLabel(meta.width, meta.height) + (duration ? ` · ${formatClock(duration)}` : ""));
  const audio = isImage ? null : await detectAudioEvidence(file);
  const shots = isImage ? null : await analyseShots(file);
  for (const platform of YOUTUBE) {
    const criteria: Criterion[] = [...fitCriteria(platform, format, { width: meta.width, height: meta.height })];
    const unverified: { name: string; evidence: string }[] = [];
    if (!isImage && duration) {
      criteria.push(durationCriterion(duration, platform));
      const onsetCriterion = audio ? audioOnsetCriterion(audio, platform) : null;
      if (onsetCriterion) criteria.push(onsetCriterion);
      const pace = shots ? cutPaceCheck(duration, shots.cuts, platform, CUT_DETECTOR_VALIDATED) : null;
      if (pace && "criterion" in pace) criteria.push(pace.criterion);
      if (pace && "unverified" in pace) unverified.push(pace.unverified);
    }
    print(platform, assess({ platform, format, objective, criteria, unverified, width: meta.width, height: meta.height, durationSeconds: duration, audio: audio?.status ?? null }));
  }
  console.log("\nAI-judged criteria were skipped (run with --ai for the full analysis).");
}

function print(platform: Platform, a: ReturnType<typeof assess>) {
  console.log(`\n=== ${PLATFORM_LABEL[platform]} · readiness ${a.readiness} (strategic ${a.strategicScore}, technical ${a.technicalPassRate ?? "n/a"})`);
  for (const t of a.technical) console.log(`  [technical] ${TECHNICAL_LABEL[t.status].padEnd(16)} ${t.name}: ${t.evidence}`);
  for (const s of a.strategic) console.log(`  [strategic] ${STRATEGIC_LABEL[s.status].padEnd(16)} ${s.name}: ${s.evidence}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
