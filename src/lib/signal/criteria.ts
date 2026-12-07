import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import { formatClock } from "@/app/signal/format";
import { formatPeak, parseAudioEvidence, SILENCE_FLOOR_DB, validateAudioOnset, type AudioEvidence } from "./audio-evidence";

export type { AudioEvidence, AudioStatus } from "./audio-evidence";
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

// Measures the sound of a file. The rules for reading the result, and for what is
// trusted, are in audio-evidence.ts. This only runs the tool.
//
// One pass reads two things: where silence starts and ends (silencedetect), and how loud
// the track is at its peak (volumedetect), so a quietly recorded track is not mistaken for
// a silent one. Whatever comes back is checked for plausibility before it is returned.
export async function detectAudioEvidence(filePath: string, durationSeconds?: number | null, noiseDb: number = SILENCE_FLOOR_DB): Promise<AudioEvidence> {
  try {
    const { stderr } = await run(ffmpegPath.path, ["-i", filePath, "-af", `silencedetect=noise=${noiseDb}dB:d=0.2,volumedetect`, "-f", "null", "-"], { maxBuffer: 16 * 1024 * 1024 });
    return validateAudioOnset(parseAudioEvidence(stderr), durationSeconds);
  } catch (err) {
    // ffmpeg exits non-zero for a file it cannot decode, but still prints what it read before
    // failing. A file with no audio stream can also end up here on some builds.
    const stderr = typeof (err as { stderr?: unknown })?.stderr === "string" ? (err as { stderr: string }).stderr : "";
    if (stderr && /Input #0/.test(stderr) && !/Stream #\d+:\d+[^\n]*Audio:/.test(stderr)) return { status: "no_track" };
    return { status: "failed" };
  }
}

// The onset as a number, or null when there isn't one to report. Kept for callers that
// only want the time; it does not distinguish the reasons for null.
export async function detectAudioOnsetSeconds(filePath: string): Promise<number | null> {
  const e = await detectAudioEvidence(filePath);
  return e.status === "detected" ? e.onsetSeconds : null;
}

// How the sound is described to the model: exactly what was measured, with no invention.
// "Not measured" is said as such, never as "no audio track".
export function describeAudioEvidence(e: AudioEvidence): string {
  switch (e.status) {
    case "detected":
      return `first audible at ${formatClock(e.onsetSeconds)} (this is when any sound starts; whether anyone is speaking is a separate question that was not measured)`;
    case "silent":
      return "the audio track is silent throughout";
    case "too_quiet":
      return `the audio track has sound but is recorded very quietly${formatPeak(e.peakDb)}, so its start could not be placed; make no statement about when the sound starts or whether there is speech`;
    case "no_track":
      return "the file has no audio track";
    case "failed":
    case "unavailable":
      return "not measured, so make no statement about the sound";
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

// The opening-audio check. Null when the sound could not be placed (too quiet, unreadable,
// or an implausible result): the check is then "unable to verify", not failed, and never
// given a time that was not observed. `note` carries any qualification from reconciling the
// measurement with other evidence.
export function audioOnsetCriterion(audio: AudioEvidence, platform: Platform, note?: string): Criterion | null {
  const withNote = (evidence: string) => (note ? `${evidence} ${note}` : evidence);
  switch (audio.status) {
    case "detected": {
      const c = hookMomentCriterion("Hook window audio onset", 1, audio.onsetSeconds, platform, "");
      return note ? { ...c, evidence: withNote(c.evidence) } : c;
    }
    case "silent":
      return { name: "Hook window audio onset", tier: 1, evidence: withNote("The audio track is silent throughout (measured from the whole file)."), verdict: "fail" };
    case "no_track":
      return { name: "Hook window audio onset", tier: 1, evidence: withNote("The file has no audio track (measured from the file)."), verdict: "fail" };
    case "too_quiet":
    case "failed":
    case "unavailable":
      return null;
  }
}
