# Carousel checks: APPROVED definitions (2026-12-13)

Approved by the owner with the three choices at the end. Implemented in `carousel-assess.ts`, `carousel-pipeline.ts` and `claude.ts` (`judgeCarouselCriteria`).

**A wording to confirm.** "Text legibility is stricter: one Weak slide caps it at Opportunity" adds nothing to the combining rule as written, because one Weak slide in the
middle already gives Opportunity (it cannot be Strong). It is implemented as the same rule as the other slide checks. If a stricter reading was
intended (for example, any Weak slide makes legibility Weak), say so; it is a one-line change in `combineSlideVerdicts`. They follow how Signal already scores a still image
(`src/lib/signal/criterion-registry.ts`, `src/app/signal/methodology.ts`): each check has a name, a category, what it is judged from,
a verdict of Strong, Opportunity or Weak, and "Not assessed" when the evidence is missing. Readiness stays 75% strategic (weighted by
campaign objective and by category) and 25% technical pass rate. **No new categories and no new weights**: carousel checks use the
existing ones, so every objective's weighting keeps its meaning.

## How a carousel is judged

- One AI call sees all slides, in order, each downsized as a still is today. Up to 10 slides; one call; one analysis credit.
- Some checks are **sequence checks** (judged across the slides). Some are **slide checks** (judged on each slide, then combined by a
  fixed rule, never by the AI's overall impression). Some are **measured** from the files, with no AI.
- A finding names its slide ("Slide 2") and, as for a still, the region of that slide.
- Evidence is never invented. If a slide cannot be read, the checks that need it say "Not assessed".

## The checks, in the four groups the design draws

| Group (Figma sub-label) | Check | Category | Type | What it asks | Source |
|---|---|---|---|---|---|
| Sequence clarity | **Opening slide** | Hook | Sequence, AI | Does slide 1 work alone: a clear benefit, offer or question that gives a reason to swipe? | AI judgement |
| Sequence clarity | **Sequence flow** | Message | Sequence, AI | Does each slide give a reason to see the next, and do the slides follow a sensible order (for example problem, product, proof, action)? | AI judgement |
| Sequence clarity | **Closing action** | Message | Sequence, AI | Does the last slide make the next step clear and readable (an offer, a call to action, where to go)? | AI judgement |
| Slide content | **Message per slide** | Message | Slide, AI | Does each slide carry one idea that reads at a glance? | AI judgement, combined by rule |
| Slide content | **Text legibility** | Craft | Slide, AI | Is the text on each slide large and contrasting enough to read? | AI judgement, combined by rule |
| Slide content | **Product framing** | Product | Slide, AI | Is the product or offer framed clearly and large enough where it appears, and does it appear early enough? | AI judgement, combined by rule |
| Card consistency | **Visual consistency** | Craft | Sequence, AI | Do type, colour, logo and product treatment carry across the slides so they read as one sequence? | AI judgement |
| Card consistency | **Slides share one shape** | Platform fit | Measured | Are all slides the same aspect ratio (within 3%)? | Signal guideline |
| Card consistency | **Resolution per slide** | Craft | Measured | Is the shortest slide's resolution high enough to look sharp? | Signal guideline |
| Carousel fit | **Slide count** | Platform fit | Measured | Is the number of slides within the placement's range (2 to 10)? | Signal guideline |
| Carousel fit | **Safe zones** | Platform fit | Measured | Does key content on each slide sit clear of the areas the interface covers? | Estimate, as for a still |
| Carousel fit | **Aspect ratio fit** | Platform fit | Measured | Does the shared shape suit the placement (1:1, or 4:5 where the placement takes it)? | Signal guideline |

Set aside for carousels (not applicable, never scored): opening audio, motion, human presence, caption coverage, sound-off, cut
frequency, native feel, duration. Technical requirements (the 25%) are the measured shape and resolution checks, applied to every
slide, with the worst slide deciding.

## Combining slide checks (fixed rules)

Each slide gets its own verdict for the three slide checks. The carousel's verdict is then:

- **Strong** when every slide is Strong.
- **Weak** when the opening or closing slide is Weak, or when half or more of the slides are Weak.
- **Opportunity** otherwise.
- **Text legibility is stricter:** one Weak slide caps the carousel at Opportunity, because unreadable text on any slide loses that card.
- A slide that cannot be read counts as "not assessed", never as Weak.

## Verdict meanings

Same as today: Strong (works), Opportunity (could be better, with the change that would help), Weak (likely to cost performance). The
findings list shows at most the strongest few, each tied to a slide.

## Sources, honestly

The slide count (2 to 10), the 1:1 shape, and roughly 1080 pixels come from third-party ad-spec guides, not from Meta's own current
documentation, and the guides disagree on whether 4:5 is accepted. So these are labelled **Signal guideline**, not "published
platform requirement", and none of them fails a carousel outright: they raise an Opportunity. Before they are called requirements, check
Meta's Ads Guide for the carousel feed.

## Placement

Carousels are scored under the **Meta Feed** placement with carousel rules, not under a new platform value, so no list of platforms
changes. The report calls it "Meta carousel feed", as the design does. Other placements (LinkedIn, TikTok photo carousels, Pinterest)
come later.

## Cost

One call carrying up to 10 slide images is roughly ten times a still's image input, once per carousel. It is cached by the slides'
content, so re-analysing the same carousel costs nothing, as for a still.

## Choices, as decided

1. **How slide checks combine:** the hybrid rule above (Strong only if every slide is Strong; Weak if the opening or closing slide, or half or
   more of the slides, are Weak; otherwise Opportunity; text legibility capped at Opportunity by one Weak slide).
2. **Mixed slide shapes:** an Opportunity (a heads-up and a fix). It never fails a carousel, because the sources are third-party.
3. **Opening slide weight:** the same as the existing Hook weighting for each campaign objective. No new weights.

Before any of the "Signal guideline" limits are described as platform requirements, check Meta's Ads Guide for the carousel feed.
