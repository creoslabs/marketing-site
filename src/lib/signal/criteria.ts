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

// What was measured about a file's sound. Four distinct outcomes, so the report
// never has to guess which one it is looking at:
//   detected     there is sound, and it first becomes audible at onsetSeconds
//   silent       there is an audio track, and it never makes a sound
//   no_track     the file has no audio track at all
//   unavailable  the measurement could not be made (the tool failed or the file
//                could not be read); nothing is known about the sound
// Only `detected` and the two silent outcomes are findings. `unavailable` is
// "unable to verify", never a failure and never a guessed time.
export type AudioEvidence = { status: "detected"; onsetSeconds: number } | { status: "silent" } | { status: "no_track" } | { status: "unavailable" };

export type AudioStatus = AudioEvidence["status"];

// Reads ffmpeg's silencedetect output into one of the four outcomes. Pure, so it
// can be tested against recorded output.
export function parseAudioEvidence(stderr: string): AudioEvidence {
  // ffmpeg prints the input description first. Without it the file was never read.
  if (!/Input #0/.test(stderr)) return { status: "unavailable" };
  if (!/Stream #\d+:\d+[^\n]*Audio:/.test(stderr)) return { status: "no_track" };
  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => parseFloat(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  // Sound from the very start. Only a silence that begins at the start delays the
  // onset; a pause later in the file says nothing about when the sound began.
  if (starts.length === 0 || starts[0] > 0.1) return { status: "detected", onsetSeconds: 0 };
  // Silent from the start: the onset is where that silence ends. ffmpeg closes a
  // trailing silence at the end of the file, so a silence that ends where the file
  // does means the track never made a sound.
  const dm = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const total = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + parseFloat(dm[3]) : null;
  if (ends.length === 0 || (total !== null && ends[0] >= total - 0.15)) return { status: "silent" };
  return { status: "detected", onsetSeconds: ends[0] };
}

// Measures the audio from the file itself with ffmpeg's silencedetect filter. A
// real (if approximate) signal, and deliberately never a default: when it cannot
// be measured the result is `unavailable`, not zero and not the end of the file.
export async function detectAudioEvidence(filePath: string): Promise<AudioEvidence> {
  try {
    const { stderr } = await run(ffmpegPath.path, ["-i", filePath, "-af", "silencedetect=noise=-30dB:d=0.2", "-f", "null", "-"]);
    return parseAudioEvidence(stderr);
  } catch (err) {
    // ffmpeg exits non-zero for a file it cannot decode, but still prints what it
    // read before failing; a file that has no audio stream also ends here on some builds.
    const stderr = typeof (err as { stderr?: unknown })?.stderr === "string" ? ((err as { stderr: string }).stderr) : "";
    if (stderr && /Input #0/.test(stderr) && !/Stream #\d+:\d+[^\n]*Audio:/.test(stderr)) return { status: "no_track" };
    return { status: "unavailable" };
  }
}

// The onset as a number, or null when there isn't one to report. Kept for callers
// that only want the time; it does not distinguish the reasons for null.
export async function detectAudioOnsetSeconds(filePath: string): Promise<number | null> {
  const e = await detectAudioEvidence(filePath);
  return e.status === "detected" ? e.onsetSeconds : null;
}

// How the sound is described to the model: exactly what was measured, with no
// invention. "Not measured" is said as such, never as "no audio track".
export function describeAudioEvidence(e: AudioEvidence): string {
  switch (e.status) {
    case "detected":
      return `first audible at ${formatClock(e.onsetSeconds)}`;
    case "silent":
      return "the audio track is silent throughout";
    case "no_track":
      return "the file has no audio track";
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

// The opening-audio check. Null when the audio could not be measured: the check is
// then reported as "unable to verify", not failed and not given a made-up time.
export function audioOnsetCriterion(audio: AudioEvidence, platform: Platform): Criterion | null {
  switch (audio.status) {
    case "detected":
      return hookMomentCriterion("Hook window audio onset", 1, audio.onsetSeconds, platform, "");
    case "silent":
      return { name: "Hook window audio onset", tier: 1, evidence: "The audio track is silent throughout (measured from the whole file).", verdict: "fail" };
    case "no_track":
      return { name: "Hook window audio onset", tier: 1, evidence: "The file has no audio track (measured from the file).", verdict: "fail" };
    case "unavailable":
      return null;
  }
}
