// The human review of a creative: where it stands, who is looking at it, and a reliable record of every change. This is separate
// from the AI assessment. An assessment can say a creative is ready; only a person can approve it for testing.

export const REVIEW_STATUSES = ["uploaded", "analysing", "assessment_complete", "revision_required", "awaiting_revised", "ready_for_review", "approved_for_testing", "archived"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const REVIEW_LABEL: Record<ReviewStatus, string> = {
  uploaded: "Uploaded",
  analysing: "Analysing",
  assessment_complete: "Assessment complete",
  revision_required: "Revision required",
  awaiting_revised: "Awaiting revised creative",
  ready_for_review: "Ready for human review",
  approved_for_testing: "Approved for testing",
  archived: "Archived",
};

export const isReviewStatus = (v: unknown): v is ReviewStatus => typeof v === "string" && (REVIEW_STATUSES as readonly string[]).includes(v);

// The statuses a person can set by hand. Uploaded and Analysing belong to the pipeline, and Archived is the archive action.
export const MANUAL_STATUSES: ReviewStatus[] = ["assessment_complete", "revision_required", "awaiting_revised", "ready_for_review", "approved_for_testing"];

// Approval is a person's decision and is recorded as one: setting this status writes an approval event naming who did it.
export const isApproval = (to: ReviewStatus) => to === "approved_for_testing";

// Who may do what, on top of the roles already used across Signal (roles.ts).
import { atLeast, type Role } from "./roles";
export const reviewCan = {
  // Move a creative between statuses, assign a reviewer, add notes.
  review: (role: Role) => atLeast(role, "member"),
  // Record the approval for testing. Kept to people who manage the workspace so that approval means something.
  approve: (role: Role) => atLeast(role, "admin"),
  // Archive or restore.
  archive: (role: Role) => atLeast(role, "member"),
};

// Is this move allowed? A person may not set a pipeline-owned status or jump to the same status.
export function validateTransition(from: ReviewStatus, to: ReviewStatus, role: Role): { ok: true } | { ok: false; reason: string } {
  if (from === to) return { ok: false, reason: "It already has that status." };
  if (!MANUAL_STATUSES.includes(to)) return { ok: false, reason: "That status is set by Signal, not by hand." };
  if (!reviewCan.review(role)) return { ok: false, reason: "Your role can look at creative but not change its review status." };
  if (isApproval(to) && !reviewCan.approve(role)) return { ok: false, reason: "Only an admin or owner can approve a creative for testing." };
  return { ok: true };
}
