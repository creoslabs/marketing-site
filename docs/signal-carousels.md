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
| 2 | The analysis: one multi-image AI call; sequence-level checks; findings that name slides; placement rules. Checks approved in `docs/signal-carousel-checks.md`. | Built and tested with a mocked model. **Not yet run against a real model**: try a few real carousels before release. | Until then a carousel fails with "Carousel analysis isn't switched on yet", uncharged. |
| 3 | Report as drawn (slide viewer, per-slide findings, safe zone), library card, PDF, share link, compare, export, delete | Built and tested on fixtures; light and dark checked at 1280 and 390. Not yet seen with a real analysis. See below. |
| 4 | Fixtures and tests | `/qa/report?format=carousel`, `/qa/library?carousel=1`, `e2e/carousel-report.spec.ts`, `src/lib/signal/carousel-report.test.ts` |

## What phase 1 does, in order

1. Two or more still images are queued: a switch "Analyse as one carousel" appears (off). On, the rows become slides.
2. Run: each slide is uploaded with `POST /api/signal/upload-url` (`kind: "slide"`), then `POST /api/signal/analyze` with
   `format: "carousel"` and `slides: [{ path, filename, width, height }]`.
3. The route checks every path is the person's own upload, 2 to 10 slides, no repeats, all slide types; applies the usual duplicate,
   allowance and organisation checks (the first slide's path stands for the carousel); inserts one `signal_assets` row (format
   `carousel`) and the `signal_asset_slides` rows; if the slides cannot be saved the asset row is removed too.
4. The analysis (`runAnalysis`, carousel branch): downloads each slide, checks each is a real image (else the carousel fails, uncharged, and the
   slides are deleted), then `runCarouselPipeline` (`src/lib/signal/carousel-pipeline.ts`): one model call sees all slides in order
   (`judgeCarouselCriteria`); the slide checks are combined by the fixed rule; the files are measured; `assessCarousel`
   (`carousel-assess.ts`) scores it with the existing methodology and weights. Always scored for Meta's carousel feed (stored under the
   Meta Feed placement). Saved: the asset row, criteria, platform score, findings (with their slide), and each slide's own judgement
   (`signal_asset_slides.analysis`). A failed carousel's slide files are deleted; a temporary failure is re-run like any other.
5. Cached by the slides' content and order (and the carousel prompt version), so the same carousel costs nothing twice.

## What phase 3 does

- **Report** (`/signal/report/[id]`): the slide viewer replaces the single preview (Overview and Creative); the header chips say Carousel, N slides and the slide size
  ("1080 × 1080 per slide", or "Mixed slide sizes"); findings say which slides they are about and the ones about the slide on screen are outlined;
  the side column shows that slide's safe zone (the placement's margins over it and how close the nearest content is) and its three checks.
  The score, the tabs, status ("Mark analysis complete") and Upload revision are the same as for any creative.
- **Library and dashboard**: the card says "Carousel · N slides" with the first slide as the picture; the format label is one helper (`FORMAT_LABEL`).
- **PDF**: the cover is the first slide uncropped; page 2 has every slide in order with the number of problems on each.
- **Share link**: the shared client page shows the same viewer, read-only, with white-label text cleaned.
- **Compare**: a carousel can only be compared with another carousel. **Round export (CSV/PDF)**: carousels are ranked among themselves.
- **Delete**: removes every slide file. (Before phase 3 only the first slide's file was removed.)
- **Data**: `getAssetDetail` reads `signal_asset_slides` (signed URLs, each slide's checks and edge clearance) and the findings' `slide`; a carousel is
  scored again on read by `assessCarousel` from the saved criteria and the slides' sizes, so the report and the stored score agree.

## Do not turn the flag on in production yet

With `NEXT_PUBLIC_CAROUSELS=on` a carousel can be uploaded, scored and read in full. What is left before release: migrations `0039` to `0041` applied; a few real
carousels run through the model and read by a person; the shared page and the PDF looked at with real data; and the owner's answers in the
discrepancies file ("Carousel report, library and PDF").

## Decisions needed for phase 2 (the owner's)

- The checks. The design file names four sub-scores (Sequence clarity, Slide content, Card consistency, Carousel fit). Each needs a
  definition of what is measured, from what evidence, and what a pass, partial and fail look like, with no invented benchmark figures.
- Whether per-slide image checks (text legibility, safe zones, contrast) reuse the still-image criteria or are carousel-specific.
- Cost: one AI call carrying up to 10 images costs more than a single still. Decide whether a ceiling or plan limit applies.
