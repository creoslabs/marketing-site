// What Signal knows about a file's sound, and how much it trusts it.
//
// Pure functions only (no ffmpeg, no I/O), so every rule here is tested against
// recorded tool output and fixtures. The measurement itself lives in criteria.ts.
//
// The lesson behind this module: a missing or failed measurement must stay missing.
// An earlier version read "the end of the first silence anywhere in the file" as when
// the sound began. On a file with loud audio from the first frame and a 0.6-second
// silent tail, that returned the end of the file, and the report said the audio began
// at 1:00. A value like that is not an observation; it is a fallback that looked like
// one. Everything below exists so that cannot happen again.

// How the sound was measured. Audio onset (when anything audible starts) and speech
// onset (when someone starts speaking) are different measurements: music or effects
// can begin long before dialogue, so they are never substituted for one another.
export type AudioEvidence =
  // There is sound, and it first becomes audible at onsetSeconds.
  | { status: "detected"; onsetSeconds: number; peakDb?: number }
  // An audio track exists and carries essentially no signal.
  | { status: "silent"; peakDb?: number }
  // An audio track exists and has sound, but it never rises above Signal's silence
  // floor, so when it starts can't be placed with confidence.
  | { status: "too_quiet"; peakDb: number }
  // The file has no audio track at all.
  | { status: "no_track" }
  // The tool could not read the file or crashed. Nothing is known about the sound.
  | { status: "failed" }
  // A result came back but can't be trusted (it is implausible, or contradicts other
  // evidence). Nothing is known about the sound.
  | { status: "unavailable"; reason: string };

export type AudioStatus = AudioEvidence["status"];

// Statuses that are findings about the sound, as opposed to "we could not tell".
export const AUDIO_FINDING_STATUSES: AudioStatus[] = ["detected", "silent", "no_track"];

// Below this peak the track is, for practical purposes, silence. Between it and the
// silence floor the track has sound that is simply recorded very quietly.
export const SILENT_PEAK_DB = -70;
// The level below which silencedetect calls a stretch silent.
export const SILENCE_FLOOR_DB = -30;
// An onset this close to the end of the file is not a start at all.
const MIN_PLAUSIBLE_REMAINING_SECONDS = 0.5;

const parseDb = (text: string, label: string): number | undefined => {
  const m = text.match(new RegExp(`${label}: (-?[\\d.]+|-inf) dB`));
  if (!m) return undefined;
  return m[1] === "-inf" ? Number.NEGATIVE_INFINITY : parseFloat(m[1]);
};

const hasInput = (stderr: string) => /Input #0/.test(stderr);
const hasAudioStream = (stderr: string) => /Stream #\d+:\d+[^\n]*Audio:/.test(stderr);

// Reads ffmpeg's silencedetect + volumedetect output into one status.
export function parseAudioEvidence(stderr: string): AudioEvidence {
  // ffmpeg prints the input description first. Without it, the file was never read.
  if (!hasInput(stderr)) return { status: "failed" };
  if (!hasAudioStream(stderr)) return { status: "no_track" };

  const peak = parseDb(stderr, "max_volume");
  const starts = [...stderr.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => parseFloat(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => parseFloat(m[1]));
  const dm = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const total = dm ? Number(dm[1]) * 3600 + Number(dm[2]) * 60 + parseFloat(dm[3]) : null;

  const silentFromStart = starts.length > 0 && starts[0] <= 0.1;
  // ffmpeg closes a trailing silence at the end of the file, so a silence that ends
  // where the file does covers all of it.
  const coversWholeFile = silentFromStart && (ends.length === 0 || (total !== null && ends[0] >= total - 0.15));

  if (coversWholeFile) {
    // Nothing rose above the floor. Digital silence and a quietly recorded track look
    // the same to silencedetect, so the peak level tells them apart.
    if (peak === undefined || peak < SILENT_PEAK_DB) return { status: "silent", peakDb: peak };
    return { status: "too_quiet", peakDb: peak };
  }
  // Sound from the very start. A silence later in the file (a pause, a silent tail)
  // says nothing about when the sound began.
  if (!silentFromStart) return { status: "detected", onsetSeconds: 0, peakDb: peak };
  // Silent from the start: the onset is where that silence ends.
  return { status: "detected", onsetSeconds: ends[0], peakDb: peak };
}

// Refuses an onset that cannot be real. An onset at or beyond the end of the file is
// what a fallback looks like, not what a measurement looks like.
export function validateAudioOnset(e: AudioEvidence, durationSeconds: number | null | undefined): AudioEvidence {
  if (e.status !== "detected") return e;
  if (!Number.isFinite(e.onsetSeconds) || e.onsetSeconds < 0) {
    return { status: "unavailable", reason: "The measured start of the sound was not a valid time." };
  }
  if (durationSeconds && durationSeconds > 0 && e.onsetSeconds >= durationSeconds - MIN_PLAUSIBLE_REMAINING_SECONDS) {
    return { status: "unavailable", reason: "The measured start of the sound fell at the very end of the file, which is not a possible start." };
  }
  return e;
}

// ---------------------------------------------------------------------
// Speech, kept separate from sound
// ---------------------------------------------------------------------

export type SpeechEvidence = { status: "detected"; onsetSeconds: number } | { status: "not_measured"; reason: string };

export type TranscriptSegment = { start: number; end: number; text?: string };

// Brings a transcript time to seconds, whatever unit the source used.
export function toSeconds(value: number, unit: "s" | "ms"): number {
  return unit === "ms" ? value / 1000 : value;
}

// When speech starts, from transcript timestamps. Segments that cannot be real (not a
// number, negative, ending before they start, beyond the end of the file) are ignored
// rather than trusted. No usable segment means speech was not measured, not that
// there was none.
export function speechOnsetFromTranscript(segments: TranscriptSegment[] | null | undefined, durationSeconds: number | null | undefined, unit: "s" | "ms" = "s"): SpeechEvidence {
  if (!segments || segments.length === 0) return { status: "not_measured", reason: "No transcript was available." };
  const usable = segments
    .map((s) => ({ start: toSeconds(s.start, unit), end: toSeconds(s.end, unit) }))
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.start >= 0 && s.end >= s.start && (!durationSeconds || s.start < durationSeconds));
  if (usable.length === 0) return { status: "not_measured", reason: "The transcript had no usable timestamps." };
  return { status: "detected", onsetSeconds: Math.min(...usable.map((s) => s.start)) };
}

// ---------------------------------------------------------------------
// Reconciling evidence that disagrees
// ---------------------------------------------------------------------

// Tolerance when comparing a transcript time with a measured one, in seconds.
const TIMING_TOLERANCE = 1;

export type Reconciliation = {
  audio: AudioEvidence;
  // Plain-language notes to show with the result.
  notes: string[];
  // True when two measurements contradicted each other. The audio result has then been
  // set to "unavailable", and the caller may measure again once before accepting that.
  contradiction: boolean;
};

// Checks the deterministic measurement against the other evidence and says so when they
// disagree. Hard rules: speech cannot start before any sound exists, and cannot exist in a
// file that has no sound. Soft rule: a visible speaker is not proof of audible speech, so an
// AI description of someone talking never overrides a measurement; it is only noted.
export function reconcileAudio(args: { audio: AudioEvidence; speech: SpeechEvidence; aiDescribesSpeech?: boolean }): Reconciliation {
  const { audio, speech } = args;
  const notes: string[] = [];

  if (speech.status === "detected") {
    if (audio.status === "detected" && speech.onsetSeconds + TIMING_TOLERANCE < audio.onsetSeconds) {
      return {
        audio: { status: "unavailable", reason: `The transcript puts speech at ${speech.onsetSeconds.toFixed(1)}s but the measurement puts the first sound at ${audio.onsetSeconds.toFixed(1)}s. Both cannot be right.` },
        notes: ["Audio and transcript timing disagree, so the start of the sound is not reported."],
        contradiction: true,
      };
    }
    if (audio.status === "silent" || audio.status === "no_track" || audio.status === "too_quiet") {
      return {
        audio: { status: "unavailable", reason: `The transcript contains speech but the file measures as ${audio.status === "no_track" ? "having no audio track" : audio.status === "silent" ? "silent" : "too quiet to measure"}. Both cannot be right.` },
        notes: ["Audio and transcript disagree, so the start of the sound is not reported."],
        contradiction: true,
      };
    }
  }

  // Speech on screen is not sound in the file. Note it; never let it overrule a measurement.
  if (args.aiDescribesSpeech && (audio.status === "silent" || audio.status === "no_track" || audio.status === "too_quiet")) {
    notes.push("The analysis described a speaker in the frames, but a visible speaker is not proof that the audio is audible, and the file's sound measures differently.");
  }
  return { audio, notes, contradiction: false };
}

// Whether the analysis explicitly describes a person speaking in the frames. Deliberately narrow: it used to match any mention of "says",
// "narrative" or "dialogue", including "no dialogue", and a match produced a sentence claiming the frames show someone speaking. This
// needs a person-speaking phrase and ignores one that is negated just before it.
const SPEAKING = /\b(?:presenter|speaker|spokesperson|host|founder|customer|creator|talent|someone|a (?:man|woman|person))\s+(?:is |are |was |were )?(?:speaking|talking|saying|explaining|addressing)\b|\b(?:speaking|talking)\s+(?:directly\s+)?to\s+(?:the\s+)?camera\b|\btalking[- ]head\b|\bon[- ]camera\s+(?:presenter|speaker|host)\b/gi;
const NEGATION = /\b(?:no|not|without|never|isn'?t|aren'?t|doesn'?t|don'?t|lacks?|absence of)\b[^.]{0,40}$/i;

export function describesVisibleSpeaker(text: string): boolean {
  for (const m of text.matchAll(SPEAKING)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 45), m.index ?? 0);
    if (!NEGATION.test(before)) return true;
  }
  return false;
}
// Kept under its old name for callers that only want "does it mention speech".
export const describesSpeech = describesVisibleSpeaker;

// Whether what is known about the creative leaves room for a person speaking at all. An animation, a screen recording or a product-only
// creative has no speaker to describe, so a sentence about one is unsupported whatever a text match said.
export type SpeakerContext = { presentation?: string; productionStyle?: string | null; archetype?: string | null; audioIntent?: string | null } | null | undefined;
export function contextAllowsSpeaker(ctx: SpeakerContext): boolean {
  if (!ctx) return true;
  if (["animation_graphic", "screen_recording", "product_only"].includes(ctx.presentation ?? "")) return false;
  if (["animation", "motion_graphics", "stop_motion", "typography_led", "screen_recording"].includes(ctx.productionStyle ?? "")) return false;
  return true;
}

// The sentence appended when a described speaker meets a file whose sound does not measure as speech (and the older wording of it).
const SPEAKER_NOTE = /\s*The (?:frames show someone speaking|analysis described a speaker in the frames), but a visible speaker is not proof[^.]*\./gi;
// Stored evidence is never edited, but it is read through this: a sentence about a speaker is dropped when the creative has none.
export function withoutUnsupportedSpeakerNote(text: string, ctx: SpeakerContext): string {
  return contextAllowsSpeaker(ctx) ? text : text.replace(SPEAKER_NOTE, "").replace(/\s{2,}/g, " ").trim();
}

// ---------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------

export function formatPeak(db: number | undefined): string {
  return db === undefined || !Number.isFinite(db) ? "" : ` (peak ${db.toFixed(0)} dB)`;
}

// What the strategic assessment says when the sound could not be placed.
export function unverifiedAudioText(e: AudioEvidence): string {
  switch (e.status) {
    case "too_quiet":
      return `The audio track has sound but it is recorded very quietly${formatPeak(e.peakDb)}, too low to place when it starts with confidence. Nothing is claimed about the opening audio. Normalising the audio and re-analysing would measure it.`;
    case "failed":
      return "The audio could not be read from this file, so nothing is claimed about when the sound begins. Re-analyse the file to try again.";
    case "unavailable":
      return `${e.reason} Nothing is claimed about when the sound begins. Re-analyse the file to measure it again.`;
    default:
      return "The audio could not be measured for this file, so nothing is claimed about when the sound begins.";
  }
}
