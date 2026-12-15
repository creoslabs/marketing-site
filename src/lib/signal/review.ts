// Where a creative stands, in one decision a person makes. There is no review pipeline: upload, see what needs fixing, upload a
// revision, and when the score and its trade-offs are good enough, mark the analysis complete. The AI assessment (the score and
// findings) is separate and never sets this by itself.

export const REVIEW_STATUSES = ["in_progress", "analysis_complete"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  in_progress: "In progress",
  // A person's review, never the AI assessment: "Review complete" so it cannot be read as "the analysis succeeded" beside an
  // analysis that could not be scored (lib/signal/completeness.ts). The stored value keeps its name.
  analysis_complete: "Review complete",
};

export const isReviewStatus = (v: unknown): v is ReviewStatus => typeof v === "string" && (REVIEW_STATUSES as readonly string[]).includes(v);

// Rows saved before this model carry one of eight older values, and the column keeps them until migration 0036 has been run. Read
// them as what they mean now: only a creative a person had approved was ever signed off; every other value is work still open
// (the old default, "assessment complete", only meant the AI had finished). Anything unknown is open, never complete.
export function normaliseStatus(v: unknown): ReviewStatus {
  return v === "analysis_complete" || v === "approved_for_testing" ? "analysis_complete" : "in_progress";
}

// Who may do what, on top of the roles already used across Signal (roles.ts).
import { atLeast, type Role } from "./roles";
export const reviewCan = {
  // Mark an analysis complete or reopen it, add notes and tags.
  review: (role: Role) => atLeast(role, "member"),
  // Archive or restore.
  archive: (role: Role) => atLeast(role, "member"),
};

// Is this move allowed? Anyone who can change a creative can mark it complete or reopen it.
export function validateTransition(from: ReviewStatus, to: ReviewStatus, role: Role): { ok: true } | { ok: false; reason: string } {
  if (from === to) return { ok: false, reason: "It already has that status." };
  if (!reviewCan.review(role)) return { ok: false, reason: "Your role can look at creative but not change its status." };
  return { ok: true };
}
