# Signal methodology 2.2.0: context-aware assessment

2.2.0 changes how criteria apply, not what Signal measures. Analyses made under 2.1.0 and earlier are read exactly as before:
every rule below is gated on `versionAtLeast(version, "2.2.0")` and nothing stored is rewritten.

## Principle
Assess whether the creative achieves its intended outcome, not whether it uses a particular technique. Only the *expected
technique* adapts to what the creative is. The outcome (attention, a clear message, a next step suited to the objective) is
always assessed, and technical requirements never change.

## Applicability states
| State | Meaning | Scored? |
|---|---|---|
| Applicable | Relevant to this creative | Yes |
| Optional technique | One valid technique for an outcome the creative reaches another way | No (weight 0, no required change) |
| Not applicable | Does not apply to this kind of creative or file | No |
| Unable to verify | Not enough evidence | No (never a failure) |

Optional and not-applicable are stored as `status: "na"`; optional also carries `applicability: "optional"`.
Excluded checks leave the denominator (existing normalisation), and a score with too few assessable checks is provisional.

## Rules (code, not model)
- **Silent file** (`no_track` or `silent`, measured from the file, no model needed): opening audio is an optional technique;
  sound-off redundancy is not applicable; text coverage is read as on-screen messaging, not dialogue captions.
- **Human presence**: applicable for human-led archetypes (UGC, talking head, testimonial, founder-led, expert explainer, case study).
  Optional for animation, motion graphics, stop motion, typography-led, screen recordings and product-only creative.
- **Platform-native style**: applicable (capped at Opportunity) for UGC or live action; optional for polished or animated work.
- **Pacing**: capped at Opportunity for testimonial, brand storytelling, educational, expert, case-study, cinematic and documentary work.
- **Product visibility**: unchanged from 2.1.0 (read as the service, role, event or brand that is actually advertised).
- **Attention outcome**: motion, a face, opening text and opening audio serve one outcome. If any is Strong, the others that are not
  Strong become optional techniques. If none is Strong, all stay scored. Remaining members share a bounded weight
  (`attention` group, same correlation model as `communication`).
- **Uncertainty exempts nothing**: a `low` confidence reading sets nothing aside. A person's confirmed correction outranks inference.

## Recommendations
Edits improve the creative within its own approach. Changes that would replace the approach (a presenter for an animation, UGC styling for a produced ad, dialogue for a
silent one, discounts for a luxury film, faster cuts for a deliberate edit) are not revisions: they become **Alternative concepts to test**,
worded as tests, outside the readiness score and any estimate. The model is told this in the prompt, and a deterministic check enforces it.

## Not in 2.2.0
Reassessment on user correction of the context (the data model records `confirmed`, the edit and re-run flow is not built), a transcription step (speech is not measured), and
calibration against human-rated data.
