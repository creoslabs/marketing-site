// How Signal writes dates and times (SIG-027). Pure and client-safe; the hook that tells a component the viewer's zone is in
// use-viewer-zone.ts.
//
// The server renders in UTC and the browser in the viewer's own zone. Any text that depends on the zone would differ between the HTML the
// server sends and the browser's first render, and React would throw that HTML away (hydration error #418, seen on the brand page on
// 17 Dec 2026). So:
//  1. A calendar date (the day something happened or ends: "16 Dec 2026") is written in UTC, on the server and in the browser alike, as
//     the overview, the portfolio and the brand page already do. Near midnight it is the UTC day, which can be a day off the viewer's own
//     calendar (2026-12-16T14:30Z is 17 Dec in Sydney and is written 16 Dec); it never changes between the server, the browser and a reload.
//  2. A time of day, a greeting or "today" depends on where the viewer is, which the server cannot know. It is written only after the page
//     has mounted (useViewerZone, or a store whose server snapshot is null). Until then the HTML carries a stand-in that is true anywhere:
//     the UTC time marked "UTC", or a neutral line ("Welcome back").
// Never call toLocaleDateString, toLocaleString or getHours without a time zone in text a server-rendered component writes.

const CALENDAR: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };

// "16 Dec 2026" (rule 1). `options` choose the parts; the zone is always UTC.
export function calendarDate(at: string | number | Date, options: Intl.DateTimeFormatOptions = CALENDAR, locale = "en-AU"): string {
  return new Date(at).toLocaleDateString(locale, { ...options, timeZone: "UTC" });
}

const MOMENT: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };

// A moment with its time of day (rule 2): "17 Dec, 1:30 am" in the viewer's zone once it is known; before that (the server's HTML and the
// first render in the browser) "16 Dec, 2:30 pm UTC", which is the same on both and true anywhere.
export function momentLabel(at: string | number | Date, zone: string | null): string {
  const d = new Date(at);
  return zone ? d.toLocaleString("en-AU", { ...MOMENT, timeZone: zone }) : `${d.toLocaleString("en-AU", { ...MOMENT, timeZone: "UTC" })} UTC`;
}

// The hour of a moment on the viewer's clock (rule 2), 0 to 23.
export function hourIn(at: Date, zone?: string): number {
  return Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(at)) % 24;
}

// "Good morning" by the viewer's clock; "Welcome back" while the hour is not known (the server's HTML).
export function greetingFor(hour: number | null): string {
  return hour === null ? "Welcome back" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

// "TUESDAY, 17 DECEMBER": the viewer's today (rule 2), so it is only ever written in the browser.
export function todayLabel(now: Date, zone?: string): string {
  return `${now.toLocaleDateString("en-AU", { weekday: "long", timeZone: zone })}, ${now.toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: zone })}`.toUpperCase();
}
