// Duration advice (SIG-033), decided per placement and written once.
//
// Signal scores length against its own guideline for each placement (DURATION_THRESHOLDS: the "ideal" length that scores in full, and
// a longer "workable" one). These are Signal's guidance, not platform rules: every length from 6 to 120 seconds is within each
// placement's technical limits (specs.ts). The advice therefore:
//   - names, for each placement the length check fell short on, that placement's own target: its ideal length. Never another
//     placement's figure, never a target at or above the creative's own length, and the same target whatever the length (no jump at
//     60 or 61 seconds);
//   - groups placements that share a target, shortest cut first, and says when one cut serves the others;
//   - states the platforms' own behaviour as fact where it applies (Stories over 15 seconds may be split into cards; YouTube Shorts
//     plays only the first 60 seconds), and Signal's figures as Signal's guideline.
// Levels and scores are unchanged: this only decides what the recommendation says.
import { DURATION_THRESHOLDS, PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { formatClock } from "@/app/signal/format";

export type DurationTarget = { placement: Platform; target: number };

export function durationTargets(placements: Platform[], durationSeconds: number): DurationTarget[] {
  return placements
    .map((placement) => ({ placement, target: DURATION_THRESHOLDS[placement]?.passSeconds ?? 0 }))
    .filter((t) => t.target > 0 && t.target < durationSeconds);
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const isStories = (p: Platform) => /Stories/.test(p);

// When the parts an edit must keep first appear in this creative (seconds), from its evidence; a part it does not have is null and is
// never named ("keep the closing call to action" in a creative with none).
export type KeepMoments = { hook?: number | null; product?: number | null; message?: number | null; cta?: number | null };

function keepPhrase(m: KeepMoments | undefined): string {
  if (!m) return "the opening hook, the core message and the closing call to action";
  const at = (t: number | null | undefined) => (t == null ? "" : ` (at ${formatClock(t)})`);
  const parts = [`the opening hook${at(m.hook)}`];
  if (m.product != null) parts.push(`the product's first appearance${at(m.product)}`);
  if (m.message != null && m.message !== m.product) parts.push(`the main message${at(m.message)}`);
  if (m.cta != null) parts.push(`the call to action${at(m.cta)}`);
  return list(parts);
}

export function durationAdvice(placements: Platform[], durationSeconds: number, moments?: KeepMoments): { title: string; edit: string; problem: string; placements: Platform[] } | null {
  const targets = durationTargets(placements, durationSeconds);
  if (targets.length === 0) return null;
  const byTarget = new Map<number, Platform[]>();
  for (const t of targets) byTarget.set(t.target, [...(byTarget.get(t.target) ?? []), t.placement]);
  const groups = [...byTarget.entries()].sort((a, b) => a[0] - b[0]);
  const [shortest, first] = groups[0];
  const names = (ps: Platform[]) => list(ps.map((p) => PLATFORM_LABEL[p] ?? p));
  const guideline = groups.map(([t, ps]) => `${names(ps)}: ${t} seconds or less`).join("; ");
  const facts: string[] = [];
  if (targets.some((t) => isStories(t.placement)) && durationSeconds > 15) facts.push("Stories over 15 seconds may be split into separate cards");
  if (targets.some((t) => /Shorts/.test(t.placement)) && durationSeconds > 60) facts.push("YouTube Shorts plays only the first 60 seconds in the feed");
  const others = groups.slice(1).map(([, ps]) => ps).flat();
  const serves = others.length ? ` A ${shortest}-second cut also fits ${names(others)}.` : "";
  return {
    title: `Cut a ${shortest}-second version for ${names(first)}`,
    edit: `Cut a version of ${shortest} seconds or less for ${names(first)}${groups.length > 1 ? `, and ${groups.slice(1).map(([t, ps]) => `${t} seconds or less for ${names(ps)}`).join(", ")}` : ""}, by shortening the middle while keeping ${keepPhrase(moments)}.${serves}`,
    problem: `The creative runs ${formatClock(durationSeconds)}. Signal's length guideline (its own, not a platform rule): ${guideline}.${facts.length ? ` ${facts.join("; ")}.` : ""}`,
    placements: targets.map((t) => t.placement),
  };
}
