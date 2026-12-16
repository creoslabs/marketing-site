// Internal quality counts for one analysis (SIG section 20): how often each validation rule had to act, and whether anything it could not
// repair is still there. Counts and versions only: no transcript, quotation, title or creative content is ever included. Computed once
// when an analysis completes, by the same read-time steps the report uses, so the counts describe what a customer would see.
import type { Platform } from "@/app/signal/data";
import type { Objective } from "@/app/signal/methodology";
import { sentenceProblems } from "./editorial";
import { classificationProblems, refineRecommendations, titleProblems, VALIDATION_VERSION } from "./rec-refine";
import { readStoredV3, transcriptOf, v3Assessments, v3Recommendations } from "./v3/view";

export type QualityCounts = {
  validation_version: string;
  recommendations_in: number;
  recommendations_out: number;
  uncertain_speech_spans: number;
  unconfirmed_speech_withheld: number;
  consolidated: number;
  merged: number;
  title_fallbacks: number;
  classification_fixed: number;
  unresolved_title_problems: number;
  unresolved_classification_problems: number;
  unresolved_text_problems: number;
};

export function qualityCounts(meta: { v3?: unknown; v3Evidence?: unknown } | null | undefined, ctx: { platforms: Platform[]; objective: Objective | null; format: "video" | "static" | "carousel"; durationSeconds: number | null }): QualityCounts | null {
  const stored = readStoredV3(meta?.v3);
  if (!stored) return null;
  const assessments = v3Assessments(stored, ctx.platforms);
  if (assessments.length === 0) return null;
  const spoken = transcriptOf(meta?.v3Evidence);
  const input = v3Recommendations(stored, ctx.objective);
  const refineCtx = { assessment: assessments[0], assessments, objective: ctx.objective, durationSeconds: ctx.durationSeconds, transcript: spoken.segments, uncertainSpeech: spoken.uncertainText, uncertainSpans: spoken.uncertain, format: ctx.format };
  const { recs, notes } = refineRecommendations(input, refineCtx);
  const count = (code: string) => notes.filter((n) => n.code === code).length;
  return {
    validation_version: VALIDATION_VERSION,
    recommendations_in: input.length,
    recommendations_out: recs.length,
    uncertain_speech_spans: spoken.uncertain.length,
    unconfirmed_speech_withheld: count("UNCONFIRMED_SPEECH"),
    consolidated: count("CONSOLIDATED"),
    merged: count("MERGED"),
    title_fallbacks: count("TITLE_FALLBACK"),
    classification_fixed: count("CLASSIFICATION_FIXED"),
    unresolved_title_problems: recs.filter((r) => titleProblems(r.title, r.actions.map((a) => a.text).join(" ")).length > 0).length,
    unresolved_classification_problems: recs.filter((r) => classificationProblems(r, refineCtx).length > 0).length,
    unresolved_text_problems: recs.filter((r) => [r.issue, ...r.actions.map((a) => a.text), ...r.evidenceRefs.map((e) => e.evidence)].some((t) => t && sentenceProblems(t).some((p) => p !== "unfinished"))).length,
  };
}
