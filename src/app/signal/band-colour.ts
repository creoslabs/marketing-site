// The colour a score takes from its band, as the file draws it: green when ready, yellow for minor fixes, red-tinted to revise. One map, used by
// every score bar, ring and number, so a score is the same colour wherever it appears. The word beside it (Ready, Minor fixes, Revise) carries
// the meaning; the colour never stands alone.
export type BandTone = "toneReady" | "toneMinor" | "toneRevise" | "toneBad";

export const BAND_COLOUR: Record<BandTone, string> = {
  toneReady: "var(--sg-status-good)",
  toneMinor: "var(--sg-status-average)",
  toneRevise: "var(--sg-status-poor)",
  toneBad: "var(--sg-status-poor)",
};
