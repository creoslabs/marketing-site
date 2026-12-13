import { describe, expect, it } from "vitest";
import { COMING_SOON, COMPARE, SIGNAL_PLANS, perClient } from "./signal-plans";
import { ADVERTISED_PLATFORMS, NOT_ADVERTISED, PLATFORM_NAMES, placementSummary } from "./SignalPlatforms";
import { FEATURE_KEYS, FUTURE_FEATURES, PLAN_ENTITLEMENTS, type FeatureKey } from "@/lib/signal/entitlements";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { PLATFORMS } from "@/app/signal/data";

// The public site must not promise a feature, a limit or a placement the product does not enforce. The plan cards and the comparison are
// read against the same tables the server uses (entitlements, plan limits, the placement list), so a change to one that is not made in
// the other fails here, not in front of a customer.

const PLAN_OF = { brand: "brand", agency: "agency", "agency-pro": "agency_pro" } as const;

// The words a plan card uses for each capability. A card may only use a phrase for a plan that has the capability, and a plan's
// capability must be named on its card (or on the card it says it includes).
const SAYS: [RegExp, FeatureKey][] = [
  [/beat-by-beat/i, "beatByBeat"],
  [/revision briefs/i, "detailedBriefs"],
  [/hooks and cta/i, "messagingRecommendations"],
  [/cross-placement/i, "crossPlacementComparison"],
  [/benchmarking/i, "advancedBenchmarking"],
  [/technical pdf/i, "technicalPdf"],
  [/white-label/i, "whiteLabel"],
  [/custom agency branding/i, "customBranding"],
  [/portfolio overview/i, "portfolioIntelligence"],
  [/additional workspaces/i, "additionalWorkspaces"],
];

describe("the plan cards", () => {
  it("name only what their plan includes", () => {
    for (const card of SIGNAL_PLANS) {
      const plan = PLAN_ENTITLEMENTS[PLAN_OF[card.id]];
      for (const f of card.included) {
        for (const [re, key] of SAYS) if (re.test(f.text)) expect(plan[key], `${card.name} says "${f.text}" but ${key} is off for it`).toBe(true);
      }
    }
  });

  it("name every capability their plan has, on its own card or the one below it", () => {
    let said = new Set<FeatureKey>();
    for (const card of SIGNAL_PLANS) {
      for (const f of card.included) for (const [re, key] of SAYS) if (re.test(f.text)) said.add(key);
      const plan = PLAN_ENTITLEMENTS[PLAN_OF[card.id]];
      for (const [, key] of SAYS) if (plan[key]) expect(said.has(key), `${card.name} has ${key} but no card says so`).toBe(true);
      said = new Set(said);
    }
  });

  it("never advertise what is not built", () => {
    const everything = SIGNAL_PLANS.flatMap((c) => c.included.map((f) => f.text)).join(" ").toLowerCase();
    for (const k of FUTURE_FEATURES) for (const plan of Object.values(PLAN_ENTITLEMENTS)) expect(plan[k]).toBe(false);
    expect(everything).not.toContain("custom criteria");
    for (const soon of COMING_SOON) expect(everything).not.toContain(soon.replace(/^an? /, "").toLowerCase());
  });

  it("state the workspace and analysis allowances the app enforces", () => {
    for (const card of SIGNAL_PLANS) {
      const key = PLAN_OF[card.id];
      expect(card.workspaces).toBe(PLAN_WORKSPACE_LIMIT[key]);
      expect(card.analyses).toBe(PLAN_ANALYSIS_LIMIT[key].toLocaleString("en-AU"));
    }
  });

  it("are priced in whole dollars, rising with the plan", () => {
    const prices = SIGNAL_PLANS.map((c) => c.price);
    expect(prices).toEqual([49, 149, 299]);
    for (const p of prices) expect(Number.isInteger(p) && p > 0).toBe(true);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
  });

  it("work out the per-client price from the price and the workspace count", () => {
    expect(perClient(SIGNAL_PLANS[1])).toBe((149 / 5).toFixed(2));
    expect(perClient(SIGNAL_PLANS[2])).toBe((299 / 15).toFixed(2));
  });
});

describe("the comparison table", () => {
  it("reads each gated row from the entitlements the server uses", () => {
    const rows = COMPARE.flatMap((g) => g.rows);
    const beat = rows.find((r) => r.label === "Beat-by-beat video analysis")!;
    expect(beat.cells).toEqual([PLAN_ENTITLEMENTS.brand.beatByBeat, PLAN_ENTITLEMENTS.agency.beatByBeat, PLAN_ENTITLEMENTS.agency_pro.beatByBeat]);
    const white = rows.find((r) => r.label === "White-label PDF reporting")!;
    expect(white.cells).toEqual([false, true, true]);
  });

  it("has a row for every feature the plans differ on, matching the entitlements", () => {
    const rows = COMPARE.flatMap((g) => g.rows);
    const ROW_FOR: [string, FeatureKey][] = [
      ["Beat-by-beat video analysis", "beatByBeat"],
      ["Detailed creative revision briefs", "detailedBriefs"],
      ["Alternative hooks and messaging", "messagingRecommendations"],
      ["CTA recommendations", "messagingRecommendations"],
      ["Cross-placement comparison matrix", "crossPlacementComparison"],
      ["Benchmarking against each brand\u2019s own history", "advancedBenchmarking"],
      ["Detailed technical PDF reports", "technicalPdf"],
      ["White-label PDF reporting", "whiteLabel"],
      ["Custom report branding", "customBranding"],
      ["Portfolio overview across all clients", "portfolioIntelligence"],
    ];
    for (const [label, key] of ROW_FOR) {
      const row = rows.find((r) => r.label === label);
      expect(row, `no comparison row "${label}"`).toBeTruthy();
      expect(row!.cells, label).toEqual([PLAN_ENTITLEMENTS.brand[key], PLAN_ENTITLEMENTS.agency[key], PLAN_ENTITLEMENTS.agency_pro[key]]);
    }
    // Every feature that differs between plans (other than the ones shown as a limit or a request) is one of those rows.
    const differing = FEATURE_KEYS.filter((k) => !FUTURE_FEATURES.includes(k) && k !== "additionalWorkspaces" && new Set([PLAN_ENTITLEMENTS.brand[k], PLAN_ENTITLEMENTS.agency[k], PLAN_ENTITLEMENTS.agency_pro[k]]).size > 1);
    for (const k of differing) expect(ROW_FOR.some(([, key]) => key === k), `${k} differs between plans but the comparison has no row for it`).toBe(true);
  });
});

describe("the placements the site names", () => {
  it("are only platforms the product assesses, and every one the product assesses is either shown or deliberately left out", () => {
    expect(new Set([...ADVERTISED_PLATFORMS, ...NOT_ADVERTISED])).toEqual(new Set(PLATFORMS));
    for (const p of ADVERTISED_PLATFORMS) expect(NOT_ADVERTISED).not.toContain(p);
  });

  it("advertise only the placements a new analysis offers: not Snapchat, Pinterest, Demand Gen or Meta's earlier values", () => {
    expect(NOT_ADVERTISED.sort()).toEqual([
      "Facebook Feed", "Facebook Reels", "Facebook Stories", "Instagram Feed", "Instagram Reels", "Instagram Stories",
      "Meta", "Meta Feed", "Meta Stories", "Pinterest", "Snapchat", "YouTube Demand Gen",
    ]);
    expect(PLATFORM_NAMES).toEqual(["Meta", "TikTok", "YouTube"]);
    expect(placementSummary()).toBe("Meta (Feed, Reels, Stories), TikTok (In-feed), YouTube (Shorts, In-feed, In-stream)");
    expect(placementSummary()).not.toMatch(/snapchat|pinterest/i);
  });

  it("name every advertised platform's group", () => {
    const expected = new Set(ADVERTISED_PLATFORMS.map((p) => (p.startsWith("Meta") || p.startsWith("Facebook") || p.startsWith("Instagram") ? "Meta" : p.startsWith("YouTube") ? "YouTube" : p)));
    expect(new Set(PLATFORM_NAMES)).toEqual(expected);
  });
});
