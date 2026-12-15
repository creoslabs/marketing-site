// The rules every Signal model call that writes recommendations is given. The same rules are enforced again, deterministically, after
// the model has answered (lib/signal/rec-refine.ts), so a recommendation that breaks one is repaired before anyone reads it. The prompt
// keeps such recommendations rare; the code makes sure none is shown.
export const RECOMMENDATION_SAFEGUARDS =
  " Rules for every recommendation, edit, hook line, call-to-action line and test idea: " +
  "(1) Never recommend removing, shortening, shrinking, fading, hiding or rewording away a legal disclaimer, qualifying statement, terms, " +
  "or a commercial-relationship disclosure (for example 'Paid partnership', 'Sponsored', '#ad', 'Affiliate', 'Gifted'), and never replace " +
  "such a label with wording that drops the relationship. If a disclosure competes visually, recommend better position, contrast, spacing " +
  "or hierarchy while keeping its meaning, size and time on screen. " +
  "(2) Never introduce a claim the creative does not already make: no clinical, scientific, laboratory or research claims, no expert or " +
  "professional endorsements, certifications, awards, rankings or statistics, and no guarantees. If substantiation would help, say so " +
  "conditionally ('if you hold verified evidence, ...'). Never make an existing claim more absolute than it is. " +
  "(3) Never present an assumption as verified, and never describe anything as legally approved or compliant. " +
  "(4) Do not recommend opposite changes to the same element (larger and smaller, add and remove, earlier and later); if placements need " +
  "different treatment, say so in one recommendation. Do not suggest improving something you rated strong unless you say why. " +
  "(5) Every call to action you suggest must suit the campaign objective; on an awareness objective a hard-sell action is optional.";
