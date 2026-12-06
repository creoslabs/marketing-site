import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import {
  ASPECT_TARGETS,
  CUT_PACE_THRESHOLDS,
  DURATION_THRESHOLDS,
  HOOK_WINDOW_SECONDS,
  PLATFORM_LABEL,
  SAFE_ZONE_CRITERION_NAME,
  SAFE_ZONE_THRESHOLDS,
  type Criterion,
  type Format,
  type Platform,
} from "@/app/signal/data";

const run = promisify(execFile);

export function durationCriterion(durationSeconds: number, platform: Platform): Criterion {
  const { passSeconds, partialSeconds } = DURATION_THRESHOLDS[platform];
  const rounded = Math.round(durationSeconds);
  const label = `0:${String(rounded).padStart(2, "0")}`;
  return {
    name: "Duration",
    tier: 1,
    evidence: `${label} — ${PLATFORM_LABEL[platform]} favours ≤${passSeconds}s`,
    verdict: rounded <= passSeconds ? "pass" : rounded <= partialSeconds ? "partial" : "fail",
  };
}

export function cutPaceCriterion(avgSecondsPerCut: number, platform: Platform): Criterion {
  const { fastSeconds, moderateSeconds } = CUT_PACE_THRESHOLDS[platform];
  return {
    name: "Cut frequency vs platform pacing",
    tier: 1,
    evidence: `Avg ${avgSecondsPerCut.toFixed(1)}s between cuts — ${PLATFORM_LABEL[platform]} favours ≤${fastSeconds}s`,
    verdict: avgSecondsPerCut <= fastSeconds ? "pass" : avgSecondsPerCut <= moderateSeconds ? "partial" : "fail",
  };
}

// Shared shape for every "does X happen inside the hook window" criterion
// (motion/face/text detected, message clarity) — Claude reports the raw
// timestamp once; this turns it into a per-platform verdict without asking
// Claude to judge against a window it doesn't know the size of.
export function hookMomentCriterion(
  name: string,
  tier: 1 | 2,
  momentSeconds: number | null,
  platform: Platform,
  missingEvidence: string
): Criterion {
  const window = HOOK_WINDOW_SECONDS[platform];
  if (momentSeconds === null) {
    return { name, tier, evidence: missingEvidence, verdict: "fail" };
  }
  const within = momentSeconds <= window;
  return {
    name,
    tier,
    evidence: `0:${String(Math.round(momentSeconds)).padStart(2, "0")} — hook window on ${PLATFORM_LABEL[platform]} is ${window}s`,
    verdict: within ? (momentSeconds <= window / 2 ? "pass" : "partial") : "fail",
  };
}

// Claude reports how much clear space there is between each frame edge and
// the nearest key content (text/logo/product), once, regardless of platform —
// this turns that measurement into a per-placement verdict without a second
// vision call. Each placement's own UI chrome covers a margin at the top and
// bottom; content is safe when its clearance from the edge is at least that
// margin. A few points short is still "partial" (occasional/brief overlap);
// further short is a "fail".
export function safeZoneCriterion(
  topClearancePct: number,
  bottomClearancePct: number,
  platform: Platform,
  format: Format
): Criterion {
  const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[platform];
  const worstShortfall = Math.max(topPct - topClearancePct, bottomPct - bottomClearancePct);
  const verdict: Criterion["verdict"] = worstShortfall <= 0 ? "pass" : worstShortfall <= 5 ? "partial" : "fail";
  return {
    name: SAFE_ZONE_CRITERION_NAME[format],
    tier: 1,
    evidence: `Key content sits ${topClearancePct}% from the top, ${bottomClearancePct}% from the bottom — ${PLATFORM_LABEL[platform]} needs ${topPct}%/${bottomPct}% clear`,
    verdict,
  };
}

// Criteria that are exactly measurable from file metadata don't need a
// vision model's judgment — computing them in code is both cheaper and
// more accurate than asking Claude to eyeball an aspect ratio.

export function aspectRatioCriterion(width: number, height: number, format: Format, platform: Platform): Criterion {
  const ratio = width / height;
  const accepted = ASPECT_TARGETS[platform][format];
  const withinTolerance = accepted.some((t) => Math.abs(ratio - t.ratio) < 0.03);
  const wants = accepted.length === 1 ? accepted[0].label : `${accepted[0].label} (or ${accepted.slice(1).map((t) => t.label).join(", ")})`;
  return {
    name: "Aspect ratio",
    tier: 1,
    evidence: `${width}×${height} (${ratio < 1 ? (1 / ratio).toFixed(2) : ratio.toFixed(2)}:1) — ${PLATFORM_LABEL[platform]} wants ${wants}`,
    verdict: withinTolerance ? "pass" : "partial",
  };
}

export function resolutionCriterion(width: number, height: number): Criterion {
  const minDimension = Math.min(width, height);
  return {
    name: "Resolution",
    tier: 1,
    evidence: `${width}×${height}`,
    verdict: minDimension >= 1080 ? "pass" : minDimension >= 720 ? "partial" : "fail",
  };
}

// Finds the first non-silent moment via ffmpeg's silencedetect filter —
// a real (if approximate) signal for "hook window audio onset" without
// needing a separate transcription service.
export async function detectAudioOnsetSeconds(filePath: string): Promise<number | null> {
  try {
    const { stderr } = await run(ffmpegPath.path, [
      "-i",
      filePath,
      "-af",
      "silencedetect=noise=-30dB:d=0.2",
      "-f",
      "null",
      "-",
    ]);
    const match = stderr.match(/silence_end: ([\d.]+)/);
    if (match) return parseFloat(match[1]);
    // No silence detected at all means audio starts at 0.
    if (stderr.includes("Stream") && !stderr.includes("silence_start")) return 0;
    return null;
  } catch {
    return null;
  }
}

export function audioOnsetCriterion(onsetSeconds: number | null, platform: Platform): Criterion {
  return hookMomentCriterion("Hook window audio onset", 1, onsetSeconds, platform, "No audio track detected");
}
