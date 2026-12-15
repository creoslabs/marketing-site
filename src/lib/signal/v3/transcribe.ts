// Speech in a Signal creative, transcribed with timestamps (methodology 3.0.0).
//
// The same transcription service Outlier uses (Groq's hosted Whisper, the server's GROQ_API_KEY). Never fatal: with no key, no audio
// track or a failed request, speech is "not measured" with the reason, and nothing downstream treats that as "no speech".
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpegPath from "@ffmpeg-installer/ffmpeg";
import { optionalServerKey } from "@/lib/server-keys";
import type { SpeechEvidenceV3, SpeechSegment } from "./evidence";

const run = promisify(execFile);
export const TRANSCRIBE_MODEL = "whisper-large-v3";

// Whisper invents short phrases over music or silence ("Thank you.", "you"). A segment Whisper itself rates as probably not speech,
// or that is only a known filler, is dropped rather than treated as something said.
const FILLER = /^(?:thank you\.?|thanks for watching\.?|you\.?|\.+|♪+|music)$/i;
export function cleanSegments(raw: { start?: number; end?: number; text?: string; no_speech_prob?: number; avg_logprob?: number }[]): SpeechSegment[] {
  return raw
    .filter((s) => typeof s.start === "number" && typeof s.end === "number" && typeof s.text === "string")
    .filter((s) => (s.no_speech_prob ?? 0) < 0.6)
    .map((s) => ({ start: Math.round((s.start as number) * 10) / 10, end: Math.round((s.end as number) * 10) / 10, text: (s.text as string).trim() }))
    .filter((s) => s.text.length > 0 && !FILLER.test(s.text));
}

// Words with their own times, when the service returns them: the first mention of a brand or product is then timed to the word, not
// to the start of a several-second segment.
export type SpeechWord = { start: number; end: number; word: string };
export function cleanWords(raw: unknown): SpeechWord[] {
  return (Array.isArray(raw) ? raw : [])
    .filter((w): w is { start: number; end: number; word: string } => !!w && typeof (w as SpeechWord).start === "number" && typeof (w as SpeechWord).end === "number" && typeof (w as SpeechWord).word === "string")
    .map((w) => ({ start: Math.round(w.start * 10) / 10, end: Math.round(w.end * 10) / 10, word: w.word.trim() }))
    .filter((w) => w.word.length > 0)
    .slice(0, 3000);
}

// `vocabulary`: names from the workspace's approved brand profile, passed to the recogniser as a spelling hint (Whisper's prompt), so a
// brand is more likely to be written as the brand writes it. A hint only: what was heard is still what is stored, never rewritten.
export async function transcribeSpeech(filePath: string, hasAudio: boolean, vocabulary: string[] = []): Promise<SpeechEvidenceV3> {
  if (!hasAudio) return { status: "not_measured", reason: "The file has no audible sound to transcribe." };
  const key = optionalServerKey("GROQ_API_KEY");
  if (!key) return { status: "not_measured", reason: "Transcription is not configured on this server, so speech was not measured." };
  const audioPath = path.join(tmpdir(), `signal-speech-${randomUUID()}.mp3`);
  try {
    // Mono 16 kHz is Whisper's native rate.
    await run(ffmpegPath.path, ["-i", filePath, "-vn", "-ar", "16000", "-ac", "1", "-b:a", "64k", "-y", audioPath]);
    const buffer = await readFile(audioPath);
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(buffer)], { type: "audio/mpeg" }), "audio.mp3");
    form.append("model", TRANSCRIBE_MODEL);
    form.append("response_format", "verbose_json");
    // Word times as well as segments, in the same request (no extra cost).
    form.append("timestamp_granularities[]", "segment");
    form.append("timestamp_granularities[]", "word");
    const hint = [...new Set(vocabulary.map((v) => v.trim()).filter((v) => v.length > 1 && v.length < 40))].slice(0, 12).join(", ");
    if (hint) form.append("prompt", hint);
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
    if (!res.ok) return { status: "not_measured", reason: `Transcription failed (${res.status}), so speech was not measured.` };
    const data = (await res.json()) as { language?: string; segments?: { start?: number; end?: number; text?: string; no_speech_prob?: number }[]; words?: unknown };
    const segments = cleanSegments(data.segments ?? []);
    if (segments.length === 0) return { status: "no_speech", model: TRANSCRIBE_MODEL };
    const words = cleanWords(data.words);
    return { status: "transcribed", model: TRANSCRIBE_MODEL, language: data.language ?? null, segments: segments.slice(0, 200), ...(words.length ? { words } : {}) };
  } catch {
    return { status: "not_measured", reason: "Transcription could not be completed, so speech was not measured." };
  } finally {
    await unlink(audioPath).catch(() => {});
  }
}
