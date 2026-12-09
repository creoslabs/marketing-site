import type { VersionStep } from "../../live-data";

// One plain line on the Overview about where this version stands against the one before it, from the saved readiness scores.
// Null when there is only one version. A version without a score is never read as zero: the change is left out instead.
export function revisionLine(steps: VersionStep[]): string | null {
  const at = steps.findIndex((v) => v.current);
  if (steps.length < 2 || at < 0) return null;
  const head = `Version ${at + 1} of ${steps.length}`;
  const before = at > 0 ? steps[at - 1] : null;
  const now = steps[at].score;
  if (!before || before.score === null || now === null) return head;
  const delta = now - before.score;
  if (delta === 0) return `${head} · no change in readiness from the previous version`;
  return `${head} · ${delta > 0 ? "up" : "down"} ${Math.abs(delta)} point${Math.abs(delta) === 1 ? "" : "s"} from the previous version (${before.score} to ${now})`;
}
