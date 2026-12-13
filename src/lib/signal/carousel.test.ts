import { describe, expect, it } from "vitest";
import { MAX_SLIDES, MAX_SLIDE_BYTES, carouselBlocker, isSlideFile, slideCountProblem, swapSlides, slidesProblem } from "./carousel";

const f = (name: string, size = 1000) => ({ name, size });

describe("who can be a slide", () => {
  it("takes JPG, PNG and WebP only", () => {
    for (const n of ["a.jpg", "a.JPEG", "a.png", "a.webp"]) expect(isSlideFile(n), n).toBe(true);
    for (const n of ["a.gif", "a.mp4", "a.mov", "a.pdf", "a", "a.svg"]) expect(isSlideFile(n), n).toBe(false);
  });
});

describe("offering a carousel", () => {
  it("makes no offer for fewer than two files", () => {
    expect(carouselBlocker([])).toBeNull();
    expect(carouselBlocker([f("a.mp4")])).toBeNull();
  });
  it("is fine for two or more slide images", () => {
    expect(carouselBlocker([f("a.png"), f("b.jpg"), f("c.webp")])).toBeNull();
  });
  it("says why when a video or GIF is in the batch", () => {
    expect(carouselBlocker([f("a.png"), f("b.mp4")])).toMatch(/analysed on their own/);
    expect(carouselBlocker([f("a.png"), f("b.gif")])).toMatch(/analysed on their own/);
  });
  it("names an oversized slide", () => {
    expect(carouselBlocker([f("a.png"), f("huge.png", MAX_SLIDE_BYTES + 1)])).toMatch(/huge\.png/);
  });
});

describe("how many slides", () => {
  it("allows up to the limit and says how many to remove beyond it", () => {
    expect(slideCountProblem(MAX_SLIDES)).toBeNull();
    expect(slideCountProblem(MAX_SLIDES + 3)).toMatch(/Remove 3/);
  });
  it("server side: at least two, at most the limit, no repeats", () => {
    const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ path: `p${i}` }));
    expect(slidesProblem(slides(1))).toMatch(/at least/);
    expect(slidesProblem(slides(2))).toBeNull();
    expect(slidesProblem(slides(MAX_SLIDES))).toBeNull();
    expect(slidesProblem(slides(MAX_SLIDES + 1))).toMatch(/up to/);
    expect(slidesProblem([{ path: "x" }, { path: "x" }])).toMatch(/twice/);
  });
});

describe("reordering slides", () => {
  it("exchanges two places and leaves a bad index alone", () => {
    expect(swapSlides(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(swapSlides(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
    expect(swapSlides(["a", "b", "c"], 0, 5)).toEqual(["a", "b", "c"]);
    expect(swapSlides(["a", "b", "c"], -1, 1)).toEqual(["a", "b", "c"]);
  });
  it("does not change the list it was given", () => {
    const list = ["a", "b"];
    swapSlides(list, 0, 1);
    expect(list).toEqual(["a", "b"]);
  });
});
