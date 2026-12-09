import { reconcileFailure, type Assessment } from "../../methodology";

// How a narrated finding is labelled, taken from the authoritative result for the check it names (the scoring itself is not touched).
//   failure   the check is weak or an opportunity, or a technical requirement failed, and the finding was flagged as a problem
//   note      the finding does not agree with the authoritative result: the check was set aside (not applicable, optional), could not be
//             verified, or is not Strong while the finding is not flagged as a problem. It is shown as an observation, never as a Strength
//   strength  everything else: the finding is not a problem and the check is Strong or Pass, or is not one of the assessed checks
export function findingOutcome(criterion: string, flaggedAsFailure: boolean, assessment: Assessment): { failure: boolean; note: boolean } {
  const failure = reconcileFailure(criterion, flaggedAsFailure, assessment);
  if (failure) return { failure: true, note: false };
  const s = assessment.strategic.find((r) => r.name === criterion);
  const t = assessment.technical.find((r) => r.name === criterion);
  const agrees = s ? s.status === "strong" : t ? t.status === "pass" : true;
  return { failure: false, note: !agrees };
}
