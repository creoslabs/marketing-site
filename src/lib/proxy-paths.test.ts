import { describe, expect, it } from "vitest";
import { rewritePath } from "./proxy-paths";

describe("rewritePath", () => {
  it("serves a product host's pages from the product's route tree", () => {
    expect(rewritePath("/", "signal")).toBe("/products/signal");
    expect(rewritePath("/app", "signal")).toBe("/signal");
    expect(rewritePath("/report/abc", "signal")).toBe("/signal/report/abc");
    expect(rewritePath("/feed", "outlier")).toBe("/outlier/feed");
  });

  it("does not double a path that already names the product, and leaves the API alone", () => {
    expect(rewritePath("/signal/report/abc", "signal")).toBe("/signal/report/abc");
    expect(rewritePath("/api/signal/upload-url", "signal")).toBe("/api/signal/upload-url");
  });

  it("leaves a client's report link public on a product host, instead of sending it into the signed-in app", () => {
    expect(rewritePath("/share/signal/AAAAAAAAAAAAAAAAAAAAAAAA", "signal")).toBe("/share/signal/AAAAAAAAAAAAAAAAAAAAAAAA");
    expect(rewritePath("/share/signal/AAAAAAAAAAAAAAAAAAAAAAAA/favicon", "outlier")).toBe("/share/signal/AAAAAAAAAAAAAAAAAAAAAAAA/favicon");
    expect(rewritePath("/share/repurpose/x", "outlier")).toBe("/share/repurpose/x");
  });

  it("changes nothing off a product host", () => {
    for (const p of ["/", "/share/signal/x", "/signal/report/1", "/about"]) expect(rewritePath(p, null)).toBe(p);
  });
});
