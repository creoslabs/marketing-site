"use client";

import { useCallback, useEffect, useState } from "react";
import type { TabId } from "./report-tab-content";

// The report's five destinations, each with one job. Internal ids are kept as
// they were, so every existing ?tab= link keeps working; only the labels changed.
//   overview         the result and the one thing to do next
//   recommendations  what production should change (the action plan)
//   assessment       why each placement scored as it did (the score breakdown)
//   timeline         the evidence, frame by frame
//   review           people: reviewer, approval, notes, revisions
// "methodology" is not a tab: it is reached from "Scoring & evidence".
export const PRIMARY_TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "recommendations", label: "Action plan" },
  { id: "assessment", label: "Score breakdown" },
  { id: "timeline", label: "Timeline" },
  { id: "review", label: "Review" },
];

// Friendly deep links as well as the original ids.
const ALIASES: Record<string, TabId> = {
  overview: "overview",
  recommendations: "recommendations",
  "action-plan": "recommendations",
  actions: "recommendations",
  assessment: "assessment",
  "score-breakdown": "assessment",
  score: "assessment",
  timeline: "timeline",
  evidence: "timeline",
  methodology: "methodology",
  scoring: "methodology",
  "scoring-and-evidence": "methodology",
  review: "review",
  brand: "brand",
};

export function parseTab(raw: string | null | undefined, allowed: TabId[]): TabId {
  const id = raw ? ALIASES[raw.toLowerCase()] : undefined;
  return id && allowed.includes(id) ? id : "overview";
}

const SEGMENT = (id: TabId) => (id === "overview" ? null : id);

// The selected tab: instant (local state), mirrored in the address so a link
// opens on the right tab, and a real history entry so Back and Forward move
// between tabs. Every switch starts at the top of the new tab, just under the
// sticky header, never part-way down where the previous one was scrolled.
export function useReportTab(initial: string | null, allowed: TabId[]) {
  const [tab, setTabState] = useState<TabId>(() => parseTab(initial, allowed));

  const setTab = useCallback(
    (next: TabId) => {
      setTabState(next);
      const url = new URL(window.location.href);
      const seg = SEGMENT(next);
      if (seg) url.searchParams.set("tab", seg);
      else url.searchParams.delete("tab");
      window.history.pushState({ reportTab: next }, "", url);
      // The timeline is a workspace: it opens with the tab row at the top so the viewer and its controls fit on screen.
      scrollToTabs(next === "timeline");
    },
    []
  );

  useEffect(() => {
    const onPop = () => {
      setTabState(parseTab(new URL(window.location.href).searchParams.get("tab"), allowed));
      scrollToTabs();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [allowed]);

  return [tab, setTab] as const;
}

// Brings the top of the tab content into view under the sticky bars, only if the
// page has been scrolled past it. Instant, so there is no animation to fight.
export function scrollToTabs(force = false) {
  requestAnimationFrame(() => {
    const el = document.getElementById("report-tabs");
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    // The sticky tab row sits 56px down; only scroll when it has been left behind.
    if (top < 56 || (force && Math.abs(top - 56) > 1)) window.scrollTo({ top: window.scrollY + top - 56, behavior: "auto" });
  });
}
