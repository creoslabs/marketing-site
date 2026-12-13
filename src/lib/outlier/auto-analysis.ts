// When Outlier transcribes and analyses a post by itself, and when it waits for a click. One definition, used by the pull (which decides) and by the
// cards and the post page (which say what is going to happen), so a label can never promise what the pull will not do.
//
// The rule, per pull of a handle:
//   - Only ONE post is analysed automatically: the post with the most views among those that are eligible.
//   - Eligible = never analysed, not failed and not already running, from TikTok or Instagram (YouTube Shorts have no downloadable video, so they
//     can never be transcribed), at AUTO_ANALYZE_MIN_MULTIPLE times the handle's median views or more, and the handle has a median to compare with.
//   - Everything else waits for the person to press "Transcribe & analyse" on the post (a failed one: "Retry analysis").
// Each analysis is a paid video fetch, a transcription and an AI call, which is why it is one per pull and not every post.
export const AUTO_ANALYZE_MIN_MULTIPLE = 3;

export type PostPlatform = "TT" | "IG" | "YT";
export const canTranscribe = (platform: PostPlatform) => platform !== "YT";

export type TranscriptState =
  // Transcribed and analysed: the transcript, beats and hook style are on the post.
  | "done"
  // Running now.
  | "analyzing"
  // It was tried and failed; "Retry analysis" on the post runs it again (a pull does not).
  | "failed"
  // Not done yet, but eligible: a pull will pick it up, when it is the best of the eligible posts.
  | "due"
  // Not done, and not going to be unless the person asks.
  | "manual"
  // Can never be: YouTube Shorts have no video file to transcribe.
  | "unavailable";

export function transcriptState(post: { platform: PostPlatform; analysisStatus: "none" | "analyzing" | "done" | "failed"; score: number }): TranscriptState {
  if (!canTranscribe(post.platform)) return "unavailable";
  if (post.analysisStatus === "done") return "done";
  if (post.analysisStatus === "analyzing") return "analyzing";
  if (post.analysisStatus === "failed") return "failed";
  return post.score >= AUTO_ANALYZE_MIN_MULTIPLE ? "due" : "manual";
}

// The words on a card or a post for each state. `manual` has none on a card (most posts: a label on all of them would be noise).
export const TRANSCRIPT_LABEL: Record<TranscriptState, { short: string; long: string } | null> = {
  done: { short: "Transcribed", long: "Transcribed and analysed" },
  analyzing: { short: "Transcribing…", long: "Transcribing and analysing now" },
  failed: { short: "Transcript failed", long: "The transcript failed. Retry the analysis from the post." },
  due: { short: "Transcript due", long: "Due to be transcribed on the next pull: it is at 3× the creator's median or more and has not been analysed yet." },
  manual: null,
  unavailable: null,
};
