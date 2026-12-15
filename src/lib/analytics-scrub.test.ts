import { describe, expect, it } from "vitest";
import { prepareEvent, scrubShare, shareTokenOf } from "./analytics-scrub";

const TOKEN = "rDKvZjxLB3rZhLhL9xl8IFYE";
const SHARE = `/share/signal/${TOKEN}`;
const SHARE_URL = `https://www.creos-labs.com${SHARE}?view=production#top`;

describe("shareTokenOf", () => {
  it("reads the secret from a share page's address only", () => {
    expect(shareTokenOf(SHARE)).toBe(TOKEN);
    expect(shareTokenOf(`${SHARE}/favicon`)).toBe(TOKEN);
    expect(shareTokenOf("/signal/report/abc")).toBeNull();
    expect(shareTokenOf("/")).toBeNull();
  });
});

describe("scrubShare", () => {
  it("replaces the share path and the bare token", () => {
    expect(scrubShare(`GET ${SHARE_URL} failed`, TOKEN)).toBe("GET https://www.creos-labs.com/share/signal/[token]?view=production#top failed");
    expect(scrubShare(`token ${TOKEN} not found`, TOKEN)).toBe("token [token] not found");
  });
  it("does not treat a short token as one", () => {
    expect(scrubShare("a b a", "a")).toBe("a b a");
  });
});

describe("prepareEvent", () => {
  it("returns null for no event", () => {
    expect(prepareEvent(null, "/")).toBeNull();
  });

  it("drops everything but errors on a share page", () => {
    expect(prepareEvent({ event: "$pageview", properties: { $current_url: SHARE_URL } }, SHARE)).toBeNull();
    expect(prepareEvent({ event: "report_viewed", properties: {} }, SHARE)).toBeNull();
    // The page address property alone is enough, whatever location says.
    expect(prepareEvent({ event: "$pageview", properties: { $current_url: SHARE_URL } }, "/")).toBeNull();
  });

  it("keeps a share page's error with the secret gone from every string", () => {
    const at = new Date("2026-12-15T00:00:00Z");
    const out = prepareEvent(
      {
        event: "$exception",
        timestamp: at,
        properties: {
          $current_url: SHARE_URL,
          $pathname: SHARE,
          $referrer: SHARE_URL,
          $exception_list: [
            {
              type: "TypeError",
              value: `Cannot read properties of undefined (reading 'x') at ${SHARE}`,
              stacktrace: { frames: [{ filename: `https://www.creos-labs.com/_next/static/chunks/a.js`, abs_path: SHARE_URL, lineno: 1 }] },
            },
          ],
          $set_once: { $initial_current_url: SHARE_URL, $initial_pathname: SHARE },
        },
      },
      SHARE,
    );
    expect(out).not.toBeNull();
    expect(JSON.stringify(out)).not.toContain(TOKEN);
    const props = out!.properties!;
    expect(props.$current_url).toBe("https://www.creos-labs.com/share/signal/[token]");
    expect(props.$pathname).toBe("/share/signal/[token]");
    expect(props.$referrer).toBe("https://www.creos-labs.com/share/signal/[token]");
    const list = props.$exception_list as { value: string; stacktrace: { frames: { filename: string; abs_path: string; lineno: number }[] } }[];
    expect(list[0].value).toBe("Cannot read properties of undefined (reading 'x') at /share/signal/[token]");
    expect(list[0].stacktrace.frames[0]).toEqual({ filename: "https://www.creos-labs.com/_next/static/chunks/a.js", abs_path: "https://www.creos-labs.com/share/signal/[token]?view=production#top", lineno: 1 });
    expect((props.$set_once as Record<string, string>).$initial_current_url).toBe("https://www.creos-labs.com/share/signal/[token]?view=production#top");
    // Dates and other non-plain values pass through untouched.
    expect(out!.timestamp).toBe(at);
  });

  it("leaves an ordinary page's event as it was, without query or hash", () => {
    const out = prepareEvent({ event: "$pageview", properties: { $current_url: "https://www.creos-labs.com/signal?client=abc#x", $pathname: "/signal", plan: "pro", n: 3 } }, "/signal");
    expect(out!.properties).toEqual({ $current_url: "https://www.creos-labs.com/signal", $pathname: "/signal", plan: "pro", n: 3 });
  });

  it("scrubs a share link the visitor came from on an ordinary page", () => {
    const out = prepareEvent({ event: "$pageview", properties: { $current_url: "https://www.creos-labs.com/", $referrer: SHARE_URL } }, "/");
    expect(out!.properties!.$referrer).toBe("https://www.creos-labs.com/share/signal/[token]");
  });
});
