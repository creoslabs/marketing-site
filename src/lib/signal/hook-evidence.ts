// What the sampled frames can and cannot establish about the opening of a video.
//
// Signal looks at a small set of still frames, not continuous video. When the model says "a face first
// appears at 0:05" it means "the earliest sampled frame showing one is at 0:05". The previous sampled
// frame did not show it, so it appeared somewhere in the gap before. Whether that is inside or outside a
// 3-second hook window can only be said if the gap does not straddle the window's edge.
//
// Pure functions, no I/O, so the rules are testable and shared by the pipeline and the tests.

// Frames sent for a clip that needs one a second or fewer: unchanged from before.
export const LEGACY_FRAME_CAP = 12;
// For longer clips, up to two more frames so the opening can be sampled densely without thinning out the rest of
// the clip (about 17% more image input on those clips; see docs/signal-engine-audit.md).
export const MAX_SAMPLED_FRAMES = 14;

// Frame times (whole seconds) for a video.
//
// Short clips keep one frame per second. For longer clips, frames are placed densely through the hook window
// (every second to 0:03, then the window's edge), because that is where second-specific claims are made, and
// the rest are spread evenly to the end. The total never exceeds `cap`.
export function planFrameTimes(durationSeconds: number, hookWindowSeconds: number, cap: number = MAX_SAMPLED_FRAMES): number[] {
  const roundedDuration = Math.max(1, Math.floor(durationSeconds));
  // A fast seek right at the final frame can come back empty, so the last sample sits a little short of the end.
  const safeMax = Math.max(0, Math.min(roundedDuration, durationSeconds - 0.5));
  const count = Math.min(LEGACY_FRAME_CAP, Math.max(4, roundedDuration + 1));
  const even = (n: number, from: number, to: number) => (n <= 1 ? [Math.round(to)] : Array.from({ length: n }, (_, i) => Math.round(from + (i / (n - 1)) * (to - from))));

  // One frame a second already covers the opening as finely as it can be covered.
  if (roundedDuration + 1 <= LEGACY_FRAME_CAP) return [...new Set(even(count, 0, safeMax))];

  const window = Math.max(1, Math.min(Math.floor(hookWindowSeconds), Math.floor(safeMax)));
  const hook: number[] = [];
  for (let s = 0; s <= Math.min(window, 3); s++) hook.push(s);
  if (window > 3) hook.push(window);
  const rest = cap - hook.length;
  const tail = rest > 0 ? even(rest + 1, hook[hook.length - 1], safeMax).slice(1) : [];
  return [...new Set([...hook, ...tail, Math.round(safeMax)])].sort((a, b) => a - b).slice(0, cap);
}

// The widest gap between neighbouring frames inside [0, window]: how finely the opening is covered.
export function hookWindowMaxGap(frameTimes: number[], windowSeconds: number): number {
  const ts = [...frameTimes].sort((a, b) => a - b);
  if (ts.length === 0) return windowSeconds;
  let worst = 0;
  let prev = 0;
  for (const t of ts) {
    if (t > windowSeconds) {
      // A frame exactly on the window's edge leaves nothing unseen inside it.
      return prev >= windowSeconds ? worst : Math.max(worst, t - prev);
    }
    worst = Math.max(worst, t - prev);
    prev = t;
  }
  return Math.max(worst, windowSeconds - prev);
}

export type HookMoment =
  // Seen in a sampled frame inside the window: it started by then, whatever came before.
  | { status: "within"; atSeconds: number }
  // Not seen in any sampled frame inside the window, and a sampled frame at or after its edge was already past it.
  | { status: "outside"; atSeconds: number }
  // First seen after the window's edge, but the sampled frame before that fell inside it: it could have started
  // on either side.
  | { status: "ambiguous"; between: [number, number]; atSeconds: number }
  // Not seen in any sampled frame. `dense` says whether the frames covered the window finely enough (no gap over
  // 1 s) for that to count as absent from it; if not, nothing can be said about the window.
  | { status: "not_observed"; dense: boolean };

// Where the model's reported time lands among the frames it was actually given. A time that isn't a frame's
// own is moved to the nearest frame: the model only ever saw those moments.
export function snapToFrame(reportedSeconds: number, frameTimes: number[]): number | null {
  const ts = [...frameTimes].filter(Number.isFinite).sort((a, b) => a - b);
  if (ts.length === 0 || !Number.isFinite(reportedSeconds)) return null;
  return ts.reduce((best, t) => (Math.abs(t - reportedSeconds) < Math.abs(best - reportedSeconds) ? t : best), ts[0]);
}

export function resolveHookMoment(reportedSeconds: number | null, frameTimes: number[], windowSeconds: number): HookMoment {
  if (reportedSeconds === null || !Number.isFinite(reportedSeconds)) return { status: "not_observed", dense: hookWindowMaxGap(frameTimes, windowSeconds) <= 1 };
  const ts = [...frameTimes].filter(Number.isFinite).sort((a, b) => a - b);
  const first = snapToFrame(reportedSeconds, ts);
  if (first === null) return { status: "not_observed", dense: false };
  if (first <= windowSeconds) return { status: "within", atSeconds: first };
  const before = [...ts].reverse().find((t) => t < first);
  // No earlier sampled frame, or the one before was already past the edge: it started outside the window.
  if (before === undefined || before >= windowSeconds) return { status: "outside", atSeconds: first };
  return { status: "ambiguous", between: [before, first], atSeconds: first };
}
