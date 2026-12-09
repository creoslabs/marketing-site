"use client";

import { useCallback, useEffect, useState } from "react";
import type { TabId } from "./report-tab-content";

// A report has three permanent views, and everything else is reached from where it belongs.
//   overview         is it ready, and what to fix first
//   recommendations  what to change: the worklist, one item open at a time
//   analysis         why Signal reached its assessment, one mode at a time:
//                      strategy  how the creative was read: context, structure, placement fit, what to test, brand alignment
//                      checks    every check with its evidence, the technical requirements, how scoring works
//                      evidence  the sampled frames, the timeline and the findings
// Revision history and human review are panels opened from the asset header, not tabs.
//
// Internally the analysis modes are the sections "strategy", "assessment" and "timeline", so the content that renders in each is unchanged.
export type Section = "overview" | "recommendations" | "strategy" | "assessment" | "timeline";
export type Panel = "revisions" | "review";
export type Mode = "strategy" | "checks" | "evidence";

export const VISIBLE_TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "recommendations", label: "Recommendations" },
  { id: "analysis", label: "Analysis" },
];

export const MODES: { id: Mode; section: Section; label: string }[] = [
  { id: "strategy", section: "strategy", label: "Strategy" },
  { id: "checks", section: "assessment", label: "Checks" },
  { id: "evidence", section: "timeline", label: "Evidence" },
];

const MODE_OF: Record<Section, Mode | null> = { overview: null, recommendations: null, strategy: "strategy", assessment: "checks", timeline: "evidence" };
const SECTION_OF_MODE: Record<string, Section> = { strategy: "strategy", checks: "assessment", evidence: "timeline" };

export const isAnalysis = (s: Section) => MODE_OF[s] !== null;
// Which of the three visible tabs is lit for a section.
export const visibleTabOf = (s: Section): TabId => (isAnalysis(s) ? "analysis" : s);

// Every id a link has ever used, and where it lands now, so old addresses keep working.
const TARGETS: Record<string, { section: Section; panel?: Panel }> = {
  overview: { section: "overview" },
  recommendations: { section: "recommendations" },
  "action-plan": { section: "recommendations" },
  actions: { section: "recommendations" },
  strategy: { section: "strategy" },
  assessment: { section: "assessment" },
  "score-breakdown": { section: "assessment" },
  "deep-analysis": { section: "assessment" },
  score: { section: "assessment" },
  checks: { section: "assessment" },
  timeline: { section: "timeline" },
  evidence: { section: "timeline" },
  methodology: { section: "assessment" },
  scoring: { section: "assessment" },
  "scoring-and-evidence": { section: "assessment" },
  brand: { section: "strategy" },
  revisions: { section: "overview", panel: "revisions" },
  versions: { section: "overview", panel: "revisions" },
  review: { section: "overview", panel: "review" },
};

// Where a tab id (the old ones included) lands. "analysis" itself resolves to `fallback`, the mode last used.
export function resolve(id: TabId, fallback: Section = "strategy"): { section: Section; panel: Panel | null } {
  if (id === "analysis") return { section: fallback, panel: null };
  const hit = TARGETS[id] ?? { section: "overview" as Section };
  return { section: hit.section, panel: hit.panel ?? null };
}

export type View = { section: Section; panel: Panel | null };

export function parseView(params: URLSearchParams, hasReview: boolean): View {
  const raw = (params.get("tab") ?? "").toLowerCase();
  let section: Section = "overview";
  let panel: Panel | null = null;
  if (raw === "analysis") section = SECTION_OF_MODE[(params.get("mode") ?? "").toLowerCase()] ?? "strategy";
  else if (raw && TARGETS[raw]) ({ section, panel = null } = { section: TARGETS[raw].section, panel: TARGETS[raw].panel ?? null });
  const wanted = (params.get("panel") ?? "").toLowerCase();
  if (wanted === "revisions" || wanted === "review") panel = wanted;
  if (panel === "review" && !hasReview) panel = null;
  return { section, panel };
}

function write(view: View, replace = false) {
  const url = new URL(window.location.href);
  url.searchParams.delete("tab");
  url.searchParams.delete("mode");
  url.searchParams.delete("panel");
  const mode = MODE_OF[view.section];
  if (mode) {
    url.searchParams.set("tab", "analysis");
    url.searchParams.set("mode", mode);
  } else if (view.section === "recommendations") {
    url.searchParams.set("tab", "recommendations");
  }
  if (view.panel) url.searchParams.set("panel", view.panel);
  if (replace) window.history.replaceState({ reportView: view }, "", url);
  else window.history.pushState({ reportView: view }, "", url);
}

// The selected view: instant (local state), mirrored in the address so a link opens on the right view, and a real history entry so Back and
// Forward move between views. Every switch starts at the top of the new view, just under the sticky header, never part-way down.
export function useReportView(search: string, hasReview: boolean) {
  const [view, setView] = useState<View>(() => parseView(new URLSearchParams(search), hasReview));
  // The analysis mode last used, so choosing Analysis again returns to it.
  const [lastMode, setLastMode] = useState<Section>(() => {
    const s = parseView(new URLSearchParams(search), hasReview).section;
    return isAnalysis(s) ? s : "strategy";
  });

  const go = useCallback((next: View) => {
    setView(next);
    if (isAnalysis(next.section)) setLastMode(next.section);
    write(next);
    // The evidence view is a workspace: it opens with the tab row at the top so the viewer and its controls fit on screen.
    scrollToTabs(next.section === "timeline");
  }, []);

  // Any tab id, current or old. Panels open over the view the person is on; every other id changes the view and closes a panel.
  const setTab = useCallback(
    (id: TabId) => {
      const r = resolve(id, lastMode);
      if (r.panel) {
        if (r.panel === "review" && !hasReview) return;
        setView((v) => {
          const next = { section: v.section, panel: r.panel };
          write(next);
          return next;
        });
        return;
      }
      go({ section: r.section, panel: null });
    },
    [go, lastMode, hasReview]
  );

  const setPanel = useCallback((panel: Panel | null) => {
    setView((v) => {
      const next = { section: v.section, panel };
      write(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onPop = () => {
      const next = parseView(new URLSearchParams(window.location.search), hasReview);
      setView(next);
      if (isAnalysis(next.section)) setLastMode(next.section);
      scrollToTabs();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [hasReview]);

  return { section: view.section, panel: view.panel, setTab, setPanel } as const;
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
