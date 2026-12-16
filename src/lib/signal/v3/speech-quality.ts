// Whether a transcribed segment can be trusted as something the creative says (SIG-001).
//
// Whisper is known to write text that was never spoken when the audio is music, noise or silence: most often its own prompt repeated
// back (the spelling hint Signal passes), a stock phrase, or one line repeated. Such a segment is not evidence. It is kept out of the
// transcript every surface reads, so it can never be quoted as speech, become a recommendation or reach a score; its span and the reason
// are kept (never its text) so the report can say a stretch of audio could not be confirmed.
//
// The same rules run when a creative is transcribed (with the request's own hint and Whisper's confidence values) and when a stored
// analysis is read (timing and text only: older analyses kept no confidence values and no record of the hint).

export const SPEECH_SCREEN_VERSION = "1";

export type UncertainReason = "prompt_echo" | "too_sparse" | "low_confidence" | "repetition" | "not_speech";
export type UncertainSpan = { start: number; end: number; reason: UncertainReason };

type RawSegment = { start: number; end: number; text: string; avg_logprob?: number; compression_ratio?: number; no_speech_prob?: number };

const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").split(/\s+/).filter(Boolean);
// Words that carry content; the joining words of any language's list are not evidence of an echo.
const JOIN = new Set(["a", "an", "the", "and", "or", "of", "for", "to", "in", "on", "with", "by", "at", "&", "-"]);
const content = (t: string) => words(t).filter((w) => !JOIN.has(w) && w.length > 1);

// Whisper's own published thresholds for a hallucinated or unreliable segment (openai/whisper transcribe.py): an average log
// probability under -1, or a compression ratio over 2.4 (the text repeats itself). A segment the model rates as probably not speech
// (no_speech_prob 0.6 or more) is already dropped before this.
const LOGPROB_FLOOR = -1;
const COMPRESSION_CEILING = 2.4;
// Speech runs at about two to three words a second. A segment of six seconds or more holding fewer than one word every two seconds is
// a few words laid over a long stretch of something else (music, silence), which is where Whisper writes text that was not said.
const SPARSE_MIN_SECONDS = 6;
const SPARSE_WORDS_PER_SECOND = 0.5;

// The segment repeats the prompt: it is a list, as the hint is sent ("A, B, C"), and most of its content words are the hint's own. A
// product named in a sentence ("Introducing the Hismile V34 Colour Corrector") is speech, even though every word of the name is in the
// hint: it is not a list of the hint's entries.
export function echoesHint(text: string, hint: string[]): boolean {
  if (hint.length === 0) return false;
  const seg = content(text);
  if (seg.length < 3) return false;
  if ((text.match(/[,;\n]/g) ?? []).length < 2) return false;
  const vocab = new Set(hint.flatMap((h) => content(h)));
  const shared = seg.filter((w) => vocab.has(w) || vocab.has(w.replace(/^s(?=s)/, ""))).length;
  return shared / seg.length >= 0.7;
}

// The same run of three or more words three times or more: Whisper looping, not speech.
function repeats(text: string): boolean {
  const w = words(text);
  for (let n = 1; n <= 4; n++) {
    const seen = new Map<string, number>();
    for (let i = 0; i + n <= w.length; i++) {
      const k = w.slice(i, i + n).join(" ");
      if (k.length < 6) continue;
      const c = (seen.get(k) ?? 0) + 1;
      seen.set(k, c);
      if (c >= 3) return true;
    }
  }
  return false;
}

export function segmentRisk(s: RawSegment, hint: string[] = []): UncertainReason | null {
  if (echoesHint(s.text, hint)) return "prompt_echo";
  if (typeof s.avg_logprob === "number" && s.avg_logprob < LOGPROB_FLOOR) return "low_confidence";
  if ((typeof s.compression_ratio === "number" && s.compression_ratio > COMPRESSION_CEILING) || repeats(s.text)) return "repetition";
  const span = s.end - s.start;
  if (span >= SPARSE_MIN_SECONDS && words(s.text).length / span < SPARSE_WORDS_PER_SECOND) return "too_sparse";
  return null;
}

export function screenSegments<T extends RawSegment>(segments: T[], hint: string[] = []): { kept: T[]; uncertain: UncertainSpan[] } {
  const kept: T[] = [];
  const uncertain: UncertainSpan[] = [];
  for (const s of segments) {
    const reason = segmentRisk(s, hint);
    if (reason) uncertain.push({ start: s.start, end: s.end, reason });
    else kept.push(s);
  }
  return { kept, uncertain };
}

// A spelling hint for the recogniser: proper names only (the brand, its products), never descriptions or categories. A description
// ("Ad creative intelligence") is exactly what Whisper repeats over music; a name is short enough that an echo of it is caught above.
// "Signal (ad creative intelligence tool)" is the name "Signal".
export function spellingHint(names: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const raw of names) {
    const name = (raw ?? "").replace(/\s*[([].*$/, "").replace(/\s+[–—-]\s+.*$/, "").trim();
    if (name.length < 2 || name.length > 30 || name.split(/\s+/).length > 3) continue;
    // A name is written with a capital or a digit somewhere ("Hismile", "V34", "iD Mouthwash"); a phrase in lower case is a description.
    if (!/[A-Z0-9]/.test(name)) continue;
    out.add(name);
  }
  return [...out].slice(0, 8);
}

export const UNCERTAIN_NOTE = (spans: UncertainSpan[], clock: (t: number) => string) =>
  spans.length === 0
    ? null
    : `Speech could not be confirmed ${spans.map((s) => `${clock(s.start)}–${clock(s.end)}`).join(", ")}: the audio there is most likely music or background sound, so nothing in that stretch is quoted or used.`;
