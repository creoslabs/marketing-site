import { describe, expect, it } from "vitest";
import { isCrossSiteWrite } from "./same-origin";

const host = "signal.creos-labs.com";
describe("isCrossSiteWrite", () => {
  it("lets a page on the same host change things", () => {
    expect(isCrossSiteWrite({ method: "POST", origin: "https://signal.creos-labs.com", host })).toBe(false);
    expect(isCrossSiteWrite({ method: "PATCH", origin: "http://localhost:3000", host: "localhost:3000" })).toBe(false);
  });
  it("refuses another site or a sibling subdomain", () => {
    expect(isCrossSiteWrite({ method: "POST", origin: "https://evil.example", host })).toBe(true);
    expect(isCrossSiteWrite({ method: "DELETE", origin: "https://outlier.creos-labs.com", host })).toBe(true);
    expect(isCrossSiteWrite({ method: "POST", origin: "https://signal.creos-labs.com.evil.example", host })).toBe(true);
  });
  it("refuses an opaque or malformed origin", () => {
    expect(isCrossSiteWrite({ method: "POST", origin: "null", host })).toBe(true);
    expect(isCrossSiteWrite({ method: "POST", origin: "not a url", host })).toBe(true);
  });
  it("does not touch reads, or requests with no origin (webhooks, cron)", () => {
    expect(isCrossSiteWrite({ method: "GET", origin: "https://evil.example", host })).toBe(false);
    expect(isCrossSiteWrite({ method: "POST", origin: null, host })).toBe(false);
  });
});
