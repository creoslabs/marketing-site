import { extensionOf } from "./upload-types";

// A carousel: several images that are one ad in one placement (Meta's carousel feed), analysed together, in order, as one creative.
// It counts as one analysis however many slides it has. Pure and client-safe, so the upload screen and the routes use one set of rules.

// Off until the carousel analysis exists end to end (see docs/signal-carousels.md); set NEXT_PUBLIC_CAROUSELS=on to offer it.
export const carouselsEnabled = () => process.env.NEXT_PUBLIC_CAROUSELS === "on";

// Shown when a carousel reaches the analysis before it is built (the feature flag is on without the analysis).
export const CAROUSEL_PENDING_MESSAGE = "Carousel analysis isn't switched on yet, so this carousel wasn't analysed and doesn't count towards your analyses.";

export const MIN_SLIDES = 2;
export const MAX_SLIDES = 10;
export const MAX_SLIDE_BYTES = 20 * 1024 * 1024;
// Still images only. An animated GIF is not a slide, and a video is analysed on its own.
export const SLIDE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
export const SLIDE_TYPES_TEXT = "JPG, PNG or WebP";

export const isSlideFile = (filename: string) => SLIDE_EXTENSIONS.includes(extensionOf(filename));

type Candidate = { name: string; size: number };

// Can these files be offered as one carousel? Null when yes; otherwise the reason, in words, shown beside the switch. Fewer than two
// files is no offer at all (the caller does not show the switch), so it is not an error here.
export function carouselBlocker(files: Candidate[]): string | null {
  if (files.length < MIN_SLIDES) return null;
  if (files.some((f) => !isSlideFile(f.name))) return `Carousel slides are ${SLIDE_TYPES_TEXT} images. Videos and GIFs are analysed on their own.`;
  const big = files.find((f) => f.size > MAX_SLIDE_BYTES);
  if (big) return `Each slide can be up to ${MAX_SLIDE_BYTES / 1024 / 1024} MB. ${big.name} is larger.`;
  return null;
}

// A problem with the slide count, when switched on: more than the placement allows. (Below the minimum the switch is not offered.)
export function slideCountProblem(count: number): string | null {
  if (count > MAX_SLIDES) return `A carousel has up to ${MAX_SLIDES} slides. Remove ${count - MAX_SLIDES} to analyse them as one.`;
  return null;
}

// Exchange two entries of a list, returning a new list. Out of range indexes change nothing.
export function swapSlides<T>(list: T[], i: number, j: number): T[] {
  if (i < 0 || j < 0 || i >= list.length || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

// What the routes accept for one slide, after the browser has uploaded it.
export type SlideInput = { path: string; filename: string; width: number | null; height: number | null };

// Slides must be distinct files, in the order given, within the limits. Null when valid, else the reason.
export function slidesProblem(slides: { path: string }[]): string | null {
  if (slides.length < MIN_SLIDES) return `A carousel needs at least ${MIN_SLIDES} slides.`;
  if (slides.length > MAX_SLIDES) return `A carousel has up to ${MAX_SLIDES} slides.`;
  if (new Set(slides.map((s) => s.path)).size !== slides.length) return "The same slide appears twice.";
  return null;
}
