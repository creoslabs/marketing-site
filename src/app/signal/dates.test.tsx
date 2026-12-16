import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { calendarDate, greetingFor, hourIn, momentLabel, todayLabel } from "./dates";
import { useViewerZone } from "./use-viewer-zone";
import { Greeting, TodayLine } from "./dashboard/greeting";

// SIG-027: the server renders in UTC, the browser in the viewer's zone. 2026-12-16T14:30:00Z is 16 Dec in UTC and 1:30 am on 17 Dec in
// Sydney: the day boundary where a date written in the viewer's zone differs from the server's and hydration fails (React #418).
const AT = "2026-12-16T14:30:00Z";
const ZONES = ["UTC", "Australia/Sydney", "America/Los_Angeles"];
const ORIGINAL_TZ = process.env.TZ;
// React's act() outside a test renderer.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const setZone = (tz: string) => {
  process.env.TZ = tz;
};
// Intl may separate "am" with a narrow space; compare words.
const words = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
  vi.useRealTimers();
});

describe("calendar dates (rule 1: UTC everywhere)", () => {
  it.each(ZONES)("writes the UTC day whatever the runtime's zone (%s)", (tz) => {
    setZone(tz);
    expect(calendarDate(AT)).toBe("16 Dec 2026");
    expect(calendarDate(AT, { day: "numeric", month: "short" })).toBe("16 Dec");
    expect(calendarDate(AT, { month: "short", day: "numeric", year: "numeric" }, "en-US")).toBe("Dec 16, 2026");
  });

  it("is the day the boundary would otherwise move: the same moment is 17 Dec on a Sydney clock", () => {
    setZone("Australia/Sydney");
    expect(new Date(AT).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })).toBe("17 Dec 2026");
    expect(calendarDate(AT)).toBe("16 Dec 2026");
  });
});

describe("times of day (rule 2: the viewer's zone, after mount)", () => {
  it("writes the viewer's time once the zone is known", () => {
    expect(words(momentLabel(AT, "Australia/Sydney"))).toBe("17 Dec, 1:30 am");
    expect(words(momentLabel(AT, "UTC"))).toBe("16 Dec, 2:30 pm");
  });

  it.each(ZONES)("writes the same UTC stand-in before the zone is known, whatever the runtime's zone (%s)", (tz) => {
    setZone(tz);
    expect(words(momentLabel(AT, null))).toBe("16 Dec, 2:30 pm UTC");
  });

  it("reads the hour and the day on the viewer's clock", () => {
    const d = new Date(AT);
    expect(hourIn(d, "Australia/Sydney")).toBe(1);
    expect(hourIn(d, "UTC")).toBe(14);
    expect(hourIn(new Date("2026-12-16T13:00:00Z"), "Australia/Sydney")).toBe(0);
    expect(greetingFor(null)).toBe("Welcome back");
    expect(greetingFor(1)).toBe("Good morning");
    expect(greetingFor(14)).toBe("Good afternoon");
    expect(greetingFor(19)).toBe("Good evening");
    expect(todayLabel(d, "Australia/Sydney")).toBe("THURSDAY, 17 DECEMBER");
    expect(todayLabel(d, "UTC")).toBe("WEDNESDAY, 16 DECEMBER");
  });
});

// The server renders with TZ=UTC and the browser hydrates the same HTML with TZ=Australia/Sydney at 1:30 am on 17 Dec.
function Moment({ at }: { at: string }) {
  const zone = useViewerZone();
  return <span data-testid="moment">{momentLabel(at, zone)}</span>;
}
function Day({ at }: { at: string }) {
  return <span>{calendarDate(at)}</span>;
}
function LocalDay({ at }: { at: string }) {
  // What the five components did before SIG-027: the runtime's zone.
  return <span>{new Date(at).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}</span>;
}

async function serverThenBrowser(node: React.ReactNode) {
  setZone("UTC");
  const html = renderToString(node);
  setZone("Australia/Sydney");
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.appendChild(container);
  const errors: unknown[] = [];
  const root = await act(async () => hydrateRoot(container, node, { onRecoverableError: (e) => errors.push(e) }));
  const text = words(container.textContent);
  await act(async () => root.unmount());
  container.remove();
  return { html, text, errors };
}

describe("hydration across the UTC / Sydney day boundary", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(AT));
  });

  it("a calendar date hydrates without a mismatch", async () => {
    const { text, errors } = await serverThenBrowser(<Day at={AT} />);
    expect(errors).toEqual([]);
    expect(text).toBe("16 Dec 2026");
  });

  it("a time of day hydrates without a mismatch, then shows the viewer's time", async () => {
    const { html, text, errors } = await serverThenBrowser(<Moment at={AT} />);
    expect(errors).toEqual([]);
    expect(words(html.replace(/<[^>]+>/g, ""))).toBe("16 Dec, 2:30 pm UTC");
    expect(text).toBe("17 Dec, 1:30 am");
  });

  it("the greeting and today line hydrate without a mismatch, then follow the viewer's clock", async () => {
    const { html, text, errors } = await serverThenBrowser(
      <p>
        <TodayLine /> <Greeting firstName="Alex" />
      </p>,
    );
    expect(errors).toEqual([]);
    expect(words(html.replace(/<[^>]+>/g, "").replace(/&nbsp;| /g, " "))).toBe("Welcome back,");
    expect(text).toBe("THURSDAY, 17 DECEMBER Good morning,");
  });

  it("control: a date in the runtime's zone does not hydrate (React #418)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { errors } = await serverThenBrowser(<LocalDay at={AT} />);
    spy.mockRestore();
    expect(errors.length).toBeGreaterThan(0);
  });
});
