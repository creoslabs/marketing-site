import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import { formatClock } from "@/app/signal/format";
import {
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
  const label = formatClock(durationSeconds);
  return {
    name: "Duration",
    tier: 1,
    evidence: `${label} — ${PLATFORM_LABEL[platform]} favours ≤${passSeconds}s`,
    verdict: rounded <= passSeconds ? "pass" : rounded <= partialSeconds ? "partial" : "fail",
  };
}

export function cutPaceCriterion(avgSecondsPerCut: number, platform: Platform, cutsCounted?: number): Criterion {
  const { fastSeconds, moderateSeconds } = CUT_PACE_THRESHOLDS[platform];
  return {
    name: "Cut frequency vs platform pacing",
    tier: 1,
    evidence: `Average shot lasts ${avgSecondsPerCut.toFixed(1)}s${cutsCounted != null ? ` (${cutsCounted} cut${cutsCounted === 1 ? "" : "s"} counted in the file)` : ""}. Signal's guideline for ${PLATFORM_LABEL[platform]} is ${fastSeconds}s or faster.`,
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
    evidence: `${formatClock(momentSeconds)} — hook window on ${PLATFORM_LABEL[platform]} is ${window}s`,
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
  format: Format,
  // When the closest approach to an edge was, for video (from per-frame
  // measurements). Lets the evidence point at a moment.
  worst?: { topT?: number; bottomT?: number }
): Criterion {
  const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[platform];
  const worstShortfall = Math.max(topPct - topClearancePct, bottomPct - bottomClearancePct);
  const verdict: Criterion["verdict"] = worstShortfall <= 0 ? "pass" : worstShortfall <= 5 ? "partial" : "fail";
  return {
    name: SAFE_ZONE_CRITERION_NAME[format],
    tier: 1,
    evidence: `Closest key content is ${topClearancePct}% from the top${worst?.topT != null ? ` (at ${formatClock(worst.topT)})` : ""} and ${bottomClearancePct}% from the bottom${worst?.bottomT != null ? ` (at ${formatClock(worst.bottomT)})` : ""}, estimated from sampled frames. Signal's guideline for ${PLATFORM_LABEL[platform]} is ${topPct}% / ${bottomPct}% clear.`,
    verdict,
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
    // Audio starts at the first moment that isn't silent. Only a silence that
    // begins at the very start delays it; a silent gap later in the file says
    // nothing about when the sound began (the old code read the end of the
    // first silence anywhere, so a file with sound from 0:00 and a pause at
    // 0:50 was reported as starting at 0:50).
    if (!stderr.includes("Audio:")) return null;
    const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => parseFloat(m[1]));
    const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
    if (starts.length === 0 || starts[0] > 0.1) return 0;
    // Silent from the start: onset is where that silence ends. No end means
    // the whole track is silent, so there is no onset.
    // ffmpeg closes a trailing silence at end of file, so a silence that ends
    // where the file does means the track never made a sound.
    const dm = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
    const total = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + parseFloat(dm[3]) : null;
    if (ends.length === 0 || (total !== null && ends[0] >= total - 0.15)) return null;
    return ends[0];
  } catch {
    return null;
  }
}

// Counts hard cuts by scene detection, so edit pace is a measurement and not
// the model's estimate (two runs of the same file used to give two answers).
// Returns the cut timestamps; average seconds per shot is derived from them.
// A threshold of 0.3 catches hard cuts and ignores camera movement.
export const SCENE_THRESHOLD = 0.3;

export async function detectCutTimes(filePath: string): Promise<number[] | null> {
  try {
    const { stderr } = await run(
      ffmpegPath.path,
      ["-i", filePath, "-an", "-vf", `scale=320:-2,select='gt(scene,${SCENE_THRESHOLD})',showinfo`, "-f", "null", "-"],
      { maxBuffer: 32 * 1024 * 1024 }
    );
    const times = [...stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => parseFloat(m[1])).filter((t) => Number.isFinite(t) && t > 0.2);
    return times;
  } catch {
    return null;
  }
}

export function avgSecondsPerShot(durationSeconds: number, cutTimes: number[]): number {
  return durationSeconds / (cutTimes.length + 1);
}

export function audioOnsetCriterion(onsetSeconds: number | null, platform: Platform): Criterion {
  return hookMomentCriterion("Hook window audio onset", 1, onsetSeconds, platform, "No audio track detected");
}
