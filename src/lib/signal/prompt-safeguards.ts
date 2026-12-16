// The rules every Signal model call that writes recommendations is given. The same rules are enforced again, deterministically, after
// the model has answered (lib/signal/rec-refine.ts), so a recommendation that breaks one is repaired before anyone reads it. The prompt
// keeps such recommendations rare; the code makes sure none is shown.
export const RECOMMENDATION_SAFEGUARDS =
  " Rules for every recommendation, edit, hook line, call-to-action line and test idea: " +
  "(1) Never recommend removing, shortening, shrinking, fading, hiding or rewording away a legal disclaimer, qualifying statement, terms, " +
  "or a commercial-relationship disclosure (for example 'Paid partnership', 'Sponsored', '#ad', 'Affiliate', 'Gifted'), and never replace " +
  "such a label with wording that drops the relationship. If a disclosure competes visually, recommend better position, contrast, spacing " +
  "or hierarchy while keeping its full wording and time on screen; never reduce its size or contrast, and if it is hard to read, " +
  "recommend making it larger or higher in contrast. " +
  "(2) Never introduce a claim the creative does not already make: no clinical, scientific, laboratory, in-house, independent or " +
  "third-party testing or research claims, no test references or measurements, no expert or professional endorsements or credentials, " +
  "no customer numbers or testimonials, no scarcity or urgency, certifications, awards, rankings or statistics, no guarantees, no measurable results or timeframes " +
  "(for example a number of shades or days), no comparisons with other products, no reviews or ratings, no prices, discounts or offers, " +
  "and no ingredients or product properties. Never leave a figure to be filled in ('X days', 'N%'). A claim the creative makes shows " +
  "only that it was made, not that it is true. If substantiation would help, describe the kind of evidence needed conditionally " +
  "('if supporting research is available, identify its method or source') without writing the claim. Never make an existing claim " +
  "more absolute than it is. " +
  "(3) Never present an assumption as verified, and never describe anything as legally approved or compliant. " +
  "(4) Do not recommend opposite changes to the same element (larger and smaller, add and remove, earlier and later); if placements need " +
  "different treatment, say so in one recommendation. Do not suggest improving something you rated strong unless you say why. " +
  "(5) Every call to action you suggest must suit the campaign objective; on an awareness objective a hard-sell action is optional. " +
  "(6) Never promise campaign results (conversions, CTR, ROAS, CPA, retention): say what the edit changes for a viewer. " +
  "(7) Only state what the evidence shows: if a frame or the transcript was not available, do not say something never appears; say it " +
  "was not seen in the sampled frames. " +
  "(8) Never criticise, or ask the brand to substantiate, a claim, statistic, test, endorsement or guarantee the creative does not itself " +
  "make; advice about a claim names the creative's own claim. " +
  "(9) Never say something is missing when the evidence you cite shows it: a clinic visible in a frame is a clinical setting, even if the " +
  "research behind a claim is not shown. Keep what is shown apart from what is substantiated. " +
  "(10) Each title names the change on its own (never 'use that instead', 'make this clearer'); quote on-screen text, disclaimers and " +
  "sources in full, never cut mid-word. " +
  "(11) A time range in an instruction includes every moment that instruction names.";
