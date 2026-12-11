// The colour a score takes from its band, as the file draws it: green when ready, yellow while fixes remain (minor or revise), red only when major revision is needed. One map, used by
// every score bar, ring and number, so a score is the same colour wherever it appears. The word beside it (Ready, Minor fixes, Revise) carries
// the meaning; the colour never stands alone.
export type BandTone = "toneReady" | "toneMinor" | "toneRevise" | "toneBad";

export const BAND_COLOUR: Record<BandTone, string> = {
  toneReady: "var(--sg-status-good)",
  toneMinor: "var(--sg-status-average)",
  toneRevise: "var(--sg-status-average)",
  toneBad: "var(--sg-status-poor)",
};
