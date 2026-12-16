"use client";

import { useSyncExternalStore } from "react";
import { greetingFor, hourIn, todayLabel } from "../dates";

const subscribe = () => () => {};
const hourNow = () => hourIn(new Date());
const noHour = () => null;

// "Good morning, Alex", by the viewer's own clock (dates.ts, rule 2). The server cannot know their time zone, so it renders the neutral
// line and the browser swaps in the time of day once it has the hour, after hydration.
export function Greeting({ firstName }: { firstName?: string | null }) {
  const lead = greetingFor(useSyncExternalStore(subscribe, hourNow, noHour));
  return <>{firstName ? `${lead},` : lead}</>;
}

const today = () => todayLabel(new Date());
const noDate = () => null;

// "MONDAY, 9 DECEMBER", by the viewer's own date (dates.ts, rule 2). Blank on the server, which cannot know their time zone.
export function TodayLine() {
  const label = useSyncExternalStore(subscribe, today, noDate);
  return <>{label ?? " "}</>;
}
