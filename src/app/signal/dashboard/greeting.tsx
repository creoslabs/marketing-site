"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const hourNow = () => new Date().getHours();
const noHour = () => null;

// "Good morning, Alex", by the viewer's own clock. The server cannot know their time zone, so it renders the neutral line and the
// browser swaps in the time of day once it has the hour.
export function Greeting({ firstName }: { firstName?: string | null }) {
  const hour = useSyncExternalStore(subscribe, hourNow, noHour);
  const lead = hour === null ? "Welcome back" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return <>{firstName ? `${lead}, ${firstName}` : lead}</>;
}

const today = () => {
  const d = new Date();
  return `${d.toLocaleDateString("en-AU", { weekday: "long" })}, ${d.toLocaleDateString("en-AU", { day: "numeric", month: "long" })}`.toUpperCase();
};
const noDate = () => null;

// "MONDAY, 9 DECEMBER", by the viewer's own date. Blank on the server, which cannot know their time zone.
export function TodayLine() {
  const label = useSyncExternalStore(subscribe, today, noDate);
  return <>{label ?? "\u00a0"}</>;
}
