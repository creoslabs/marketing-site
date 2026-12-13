import { describe, expect, it } from "vitest";
import { AUTO_ANALYZE_MIN_MULTIPLE, TRANSCRIPT_LABEL, canTranscribe, transcriptState } from "./auto-analysis";

describe("when Outlier transcribes by itself", () => {
  it("is at 3× the creator's median or more", () => {
    expect(AUTO_ANALYZE_MIN_MULTIPLE).toBe(3);
  });

  it("calls a TikTok or Instagram post that has not been analysed and is at 3× or more 'due'", () => {
    for (const platform of ["TT", "IG"] as const) {
      expect(transcriptState({ platform, analysisStatus: "none", score: 3 })).toBe("due");
      expect(transcriptState({ platform, analysisStatus: "none", score: 80 })).toBe("due");
    }
  });

  it("leaves a post under 3× for the person to ask for (no label)", () => {
    expect(transcriptState({ platform: "TT", analysisStatus: "none", score: 2.99 })).toBe("manual");
    expect(TRANSCRIPT_LABEL.manual).toBeNull();
  });

  it("says what has happened to a post that has been tried", () => {
    expect(transcriptState({ platform: "IG", analysisStatus: "done", score: 1 })).toBe("done");
    expect(transcriptState({ platform: "IG", analysisStatus: "analyzing", score: 9 })).toBe("analyzing");
    expect(transcriptState({ platform: "TT", analysisStatus: "failed", score: 9 })).toBe("failed");
  });

  it("never promises a YouTube Short a transcript, whatever its score or state", () => {
    expect(canTranscribe("YT")).toBe(false);
    for (const analysisStatus of ["none", "analyzing", "done", "failed"] as const) expect(transcriptState({ platform: "YT", analysisStatus, score: 50 })).toBe("unavailable");
    expect(TRANSCRIPT_LABEL.unavailable).toBeNull();
  });

  it("has words for every state that is shown", () => {
    for (const s of ["done", "analyzing", "failed", "due"] as const) expect(TRANSCRIPT_LABEL[s]?.short.length).toBeGreaterThan(0);
    expect(TRANSCRIPT_LABEL.due?.long).toContain("3×");
  });
});
