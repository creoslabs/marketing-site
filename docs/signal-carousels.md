# Carousels

A carousel is several images that are one ad in one placement (Meta's carousel feed), analysed together, in order, as **one creative**:
one report, one score, **one analysis credit** however many slides it has.

Branch `carousel-assets`. **Not for release until phase 2 is done.** It is off by default: set `NEXT_PUBLIC_CAROUSELS=on` to offer it. With
it off the screen, the upload route and the analyze route all behave as before.

## Rules (defaults, `src/lib/signal/carousel.ts`)

- 2 to 10 slides; JPG, PNG or WebP only (no GIF, no video); each up to 20 MB.
- Slides of different shapes are allowed, with a heads-up that a carousel's cards should share one shape.
- Order is the order on the upload screen, set with buttons.
- Meta carousel feed is the placement the design draws; other placements come later.

## Phases

| Phase | What | State |
|---|---|---|
| 1 | Data model (`0041`: `carousel` format, `signal_asset_slides`), the switch and ordering on the upload screen, upload URL per slide, analyze route takes `slides`, slide files kept by the cleanup | Built, tested, not released |
| 2 | The analysis: one multi-image AI call; sequence-level checks; findings that name slides; placement rules. Checks approved in `docs/signal-carousel-checks.md`. | Definitions approved; not built. Until then a carousel fails with "Carousel analysis isn't switched on yet", uncharged. |
| 3 | Report as drawn (slide viewer, per-slide findings, safe zone), library card and filter, PDF, share link, compare, integrations, light and dark | Not started |
| 4 | Fixtures and tests for each | Phase 1 only |

## What phase 1 does, in order

1. Two or more still images are queued: a switch "Analyse as one carousel" appears (off). On, the rows become slides.
2. Run: each slide is uploaded with `POST /api/signal/upload-url` (`kind: "slide"`), then `POST /api/signal/analyze` with
   `format: "carousel"` and `slides: [{ path, filename, width, height }]`.
3. The route checks every path is the person's own upload, 2 to 10 slides, no repeats, all slide types; applies the usual duplicate,
   allowance and organisation checks (the first slide's path stands for the carousel); inserts one `signal_assets` row (format
   `carousel`) and the `signal_asset_slides` rows; if the slides cannot be saved the asset row is removed too.
4. The analysis (phase 2) will read the slides; for now it stops with a plain message. A failed carousel's slide files are deleted.

## Decisions needed for phase 2 (the owner's)

- The checks. The design file names four sub-scores (Sequence clarity, Slide content, Card consistency, Carousel fit). Each needs a
  definition of what is measured, from what evidence, and what a pass, partial and fail look like, with no invented benchmark figures.
- Whether per-slide image checks (text legibility, safe zones, contrast) reuse the still-image criteria or are carousel-specific.
- Cost: one AI call carrying up to 10 images costs more than a single still. Decide whether a ceiling or plan limit applies.
