// How much a readiness score varies when the same file is analysed again, and so how large a difference between two creatives has to be
// before Signal describes it as a difference rather than as similar scores.
//
// The band is NOT set: Signal has not yet run fresh repeat analyses of identical assets under the current methods. Until it has, every
// difference is shown with its exact number and neutral wording, and no threshold is assumed. To establish one, run the existing
// harnesses with authorised files and API credits (they call the model on every repeat, with no cache):
//   npx tsx scripts/validate-live.ts <manifest.json> --repeats 5      (methodology 2.x)
//   npx tsx scripts/validate-v3.ts <manifest.json> --repeats 5        (methodology 3.0.0, "fresh" runs)
// then pass each asset's repeat scores to repeatSpread() and record the result below with its date, method version and sample size.

export type RepeatabilityBand = { points: number; methodologyVersion: string; assets: number; repeats: number; measuredOn: string };

// Measured bands, by methodology version. Empty until measured: never fill this with an estimate.
export const REPEATABILITY: Record<string, RepeatabilityBand> = {};

export function repeatabilityFor(version: string | null | undefined): RepeatabilityBand | null {
  return (version && REPEATABILITY[version]) || null;
}

// The spread of one asset's repeat scores: the range, and the largest distance of any run from their median.
export function repeatSpread(scores: number[]): { runs: number; min: number; max: number; range: number; median: number; maxDeviation: number } | null {
  const xs = scores.filter((s) => Number.isFinite(s)).sort((a, b) => a - b);
  if (xs.length < 2) return null;
  const mid = Math.floor(xs.length / 2);
  const median = xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
  return { runs: xs.length, min: xs[0], max: xs[xs.length - 1], range: xs[xs.length - 1] - xs[0], median, maxDeviation: Math.max(...xs.map((x) => Math.abs(x - median))) };
}

// A band from several assets' spreads: the largest observed range, so a difference inside it is never called a real one.
export function bandFrom(spreads: NonNullable<ReturnType<typeof repeatSpread>>[]): number | null {
  if (spreads.length === 0) return null;
  return Math.max(...spreads.map((s) => s.range));
}

// How to word a difference between two compatible scores.
export function differenceWording(delta: number, version: string | null | undefined): "same" | "within_band" | "difference" | "unmeasured" {
  if (delta === 0) return "same";
  const band = repeatabilityFor(version);
  if (!band) return "unmeasured";
  return Math.abs(delta) <= band.points ? "within_band" : "difference";
}
