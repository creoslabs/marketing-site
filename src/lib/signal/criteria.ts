import { clearanceInPlacement, type PlacementFit } from "@/app/signal/placements";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import { formatClock } from "@/app/signal/format";
import { resolveHookMoment, type HookMoment } from "./hook-evidence";
import { formatPeak, parseAudioEvidence, SILENCE_FLOOR_DB, validateAudioOnset, type AudioEvidence } from "./audio-evidence";

export type { AudioEvidence, AudioStatus } from "./audio-evidence";
import {
  CUT_PACE_THRESHOLDS,
  DURATION_THRESHOLDS,
  HOOK_WINDOW_SECONDS,
  PLATFORM_LABEL,
  SAFE_ZONE_CRITERION_NAME,
  SAFE_ZONE_SIDES,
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

export type HookCheck = { criterion: Criterion } | { unverified: { name: string; evidence: string } };

// The same check, reading the model's reported time as what it is: the earliest SAMPLED frame that showed the
// element. If the frame before that was inside the window and this one is outside, the element appeared somewhere
// in a gap that straddles the window's edge, so the check is "unable to verify", never a pass or a fail, and no
// time between the frames is made up. Otherwise the verdict is the one the plain check gives.
export function hookMomentFromSample(name: string, tier: 1 | 2, reportedSeconds: number | null, frameTimes: number[], platform: Platform, missingEvidence: string): HookCheck {
  const window = HOOK_WINDOW_SECONDS[platform];
  const moment: HookMoment = resolveHookMoment(reportedSeconds, frameTimes, window);
  if (moment.status === "ambiguous") {
    const [a, b] = moment.between;
    return {
      unverified: {
        name,
        evidence: `First observed at ${formatClock(b)} in the sampled frames; the frame before it (${formatClock(a)}) did not show it, so it appeared somewhere between ${formatClock(a)} and ${formatClock(b)}. The hook window on ${PLATFORM_LABEL[platform]} is ${window}s, and the sampled frames cannot place it either side of that: insufficient evidence.`,
      },
    };
  }
  if (moment.status === "not_observed") {
    if (!moment.dense) {
      return { unverified: { name, evidence: `Not observed in the sampled frames, but they are too far apart inside the ${window}s hook window on ${PLATFORM_LABEL[platform]} to show it was absent: insufficient evidence.` } };
    }
    return { criterion: { name, tier, evidence: `Not observed in any sampled frame through the first ${window}s on ${PLATFORM_LABEL[platform]} (frames at most 1s apart).`, verdict: "fail" } };
  }
  const c = hookMomentCriterion(name, tier, moment.atSeconds, platform, missingEvidence);
  // The time is a sampled frame's, not a measured instant, and the evidence says so.
  const where = moment.status === "within" ? `inside the ${window}s hook window` : `after the ${window}s hook window`;
  return { criterion: { ...c, evidence: `First observed at ${formatClock(moment.atSeconds)} in the sampled frames, ${where} on ${PLATFORM_LABEL[platform]}.` } };
}

// How clearly the message comes across in the opening. It is judged from the picture and any on-screen text. When the
// message is probably carried by speech, Signal cannot hear it (no transcription), so a message that never becomes clear
// in the frames is "unable to verify", never a failure: captions being absent does not mean the message is unclear.
export function messageClarityCheck(
  measurements: { messageClarityTimestampSeconds: number | null; messageMayBeSpoken?: boolean },
  frameTimes: number[],
  platform: Platform,
  audioStatus: AudioEvidence["status"]
): HookCheck {
  const name = "Message clarity in hook window";
  if (measurements.messageClarityTimestampSeconds === null && measurements.messageMayBeSpoken && audioStatus === "detected") {
    return { unverified: { name, evidence: "The opening message seems to be carried by speech, which Signal cannot hear (it does not transcribe), so it could not be judged from the frames: insufficient evidence." } };
  }
  return hookMomentFromSample(name, 2, measurements.messageClarityTimestampSeconds, frameTimes, platform, "Message never becomes clear");
}

// Movement in the opening, measured from consecutive frames of the file (see shots.ts), not inferred from a still.
// Continuous frames cover the whole window, so "none measured" is a measured absence, not a gap in the evidence.
export function hookMotionCriterion(onsetSeconds: number | null, platform: Platform): Criterion {
  const window = HOOK_WINDOW_SECONDS[platform];
  const name = "Hook window motion detected";
  if (onsetSeconds === null) return { name, tier: 1, evidence: "No sustained movement was measured between frames anywhere in the file.", verdict: "fail" };
  const within = onsetSeconds <= window;
  return {
    name,
    tier: 1,
    evidence: `Movement measured from ${onsetSeconds.toFixed(1)}s (between consecutive frames); the hook window on ${PLATFORM_LABEL[platform]} is ${window}s.`,
    verdict: within ? (onsetSeconds <= window / 2 ? "pass" : "partial") : "fail",
  };
}

// Edit pace from counted cuts. Cuts are detected from the picture and can be missed (dissolves, subtle changes), so the
// count is a minimum and duration / (cuts + 1) is an upper bound on the true average shot. That is enough to confirm a
// fast pace and never enough to confirm a slow one, so until the detector is validated on representative footage only
// the first is scored; the second is "unable to verify". With a validated detector the plain two-sided check is used.
export function cutPaceCheck(durationSeconds: number, cutTimes: number[], platform: Platform, validated: boolean): HookCheck {
  const name = "Cut frequency vs platform pacing";
  const upper = avgSecondsPerShot(durationSeconds, cutTimes);
  if (validated) return { criterion: cutPaceCriterion(upper, platform, cutTimes.length) };
  const { fastSeconds, moderateSeconds } = CUT_PACE_THRESHOLDS[platform];
  const counted = `${cutTimes.length} cut${cutTimes.length === 1 ? "" : "s"} detected, so the average shot is at most ${upper.toFixed(1)}s`;
  if (upper <= fastSeconds) {
    return { criterion: { name, tier: 1, evidence: `${counted}. Cuts are counted by detecting picture changes and some can be missed, so the true average may be shorter. Signal's guideline for ${PLATFORM_LABEL[platform]} is ${fastSeconds}s or faster.`, verdict: "pass" } };
  }
  return {
    unverified: {
      name,
      evidence: `${counted} (${upper <= moderateSeconds ? "within" : "beyond"} the ${moderateSeconds}s moderate range). The count is a minimum: dissolves and subtle changes can be missed, so the edit may be faster than this and a slow pace cannot be confirmed. Signal's guideline for ${PLATFORM_LABEL[platform]} is ${fastSeconds}s or faster. Not scored until cut detection is validated on representative footage.`,
    },
  };
}

// Claude reports how much clear space there is between each frame edge and
// the nearest key content (text/logo/product), once, regardless of platform —
// this turns that measurement into a per-placement verdict without a second
// vision call. Each placement's own UI chrome covers a margin at the top and
// bottom, and on Meta's Stories and Reels at each side too (from 2.4.0); content
// is safe when its clearance from every edge is at least that margin. A few
// points short is still "partial" (occasional/brief overlap); further short is a
// "fail".
export function safeZoneCriterion(
  topClearancePct: number,
  bottomClearancePct: number,
  platform: Platform,
  format: Format,
  // When the closest approach to an edge was, for video (from per-frame
  // measurements). Lets the evidence point at a moment.
  worst?: { topT?: number; bottomT?: number; leftT?: number; rightT?: number },
  // From 2.3.0: the creative's shape against the placement's screen. Where the platform says it shows this shape with bars (a
  // horizontal video in Shorts), the interface covers the bars first, so clearance is measured against the placement's frame and
  // the evidence says so. Anywhere else the creative's own frame is used, as before.
  fit?: PlacementFit,
  // From 2.4.0: clearance from the left and right edges, as a percentage of the creative's width. Read only where the platform
  // publishes side margins (SAFE_ZONE_SIDES). Missing (a judgement kept from before the sides were asked for) is "not measured":
  // the verdict then rests on top and bottom, and the evidence says the sides were not checked.
  sides?: { leftClearancePct?: number; rightClearancePct?: number }
): Criterion {
  const { topPct, bottomPct } = SAFE_ZONE_THRESHOLDS[platform];
  const sidePct = SAFE_ZONE_SIDES[platform];
  const inFrame = fit ? clearanceInPlacement(fit, topClearancePct, bottomClearancePct) : { topPct: topClearancePct, bottomPct: bottomClearancePct, adjusted: false };
  const left = sides?.leftClearancePct;
  const right = sides?.rightClearancePct;
  const sidesMeasured = sidePct != null && Number.isFinite(left) && Number.isFinite(right);
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const shortfalls = [topPct - inFrame.topPct, bottomPct - inFrame.bottomPct];
  if (sidesMeasured) shortfalls.push(sidePct - clamp(left as number), sidePct - clamp(right as number));
  const worstShortfall = Math.max(...shortfalls);
  const verdict: Criterion["verdict"] = worstShortfall <= 0 ? "pass" : worstShortfall <= 5 ? "partial" : "fail";
  const at = (t?: number) => (t != null ? ` (at ${formatClock(t)})` : "");
  const edges = [`${topClearancePct}% from the top${at(worst?.topT)}`, `${bottomClearancePct}% from the bottom${at(worst?.bottomT)}`];
  if (sidesMeasured) edges.push(`${clamp(left as number)}% from the left${at(worst?.leftT)}`, `${clamp(right as number)}% from the right${at(worst?.rightT)}`);
  const measuredText = `Closest key content is ${edges.slice(0, -1).join(", ")} and ${edges[edges.length - 1]}, estimated from sampled frames`;
  const frameText = inFrame.adjusted && fit?.note ? ` ${fit.note} In ${PLATFORM_LABEL[platform]}'s frame that is ${inFrame.topPct}% from the top and ${inFrame.bottomPct}% from the bottom.` : "";
  const guideline = sidePct != null ? `${topPct}% / ${bottomPct}% clear, and ${sidePct}% at each side` : `${topPct}% / ${bottomPct}% clear`;
  const notMeasured = sidePct != null && !sidesMeasured ? " The side margins were not measured for this analysis, so only the top and bottom are checked." : "";
  return {
    name: SAFE_ZONE_CRITERION_NAME[format],
    tier: 1,
    evidence: `${measuredText}.${frameText} Signal's guideline for ${PLATFORM_LABEL[platform]} is ${guideline}.${notMeasured}`,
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

// Cuts and movement come from one pass over the file's own frames (shots.ts).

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
