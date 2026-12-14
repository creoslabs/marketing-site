import { isOrgPlan, PLAN_LABEL, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "./plans";

// What an account may do, in one place. A plan sets the defaults; an account can
// be given overrides on top (a founding partner, a development account, an
// Enterprise customer), so a special arrangement never needs a separate version
// of the app. Everything that restricts anything reads from here, on the server.
//
// Plans differ in how deep the creative intelligence goes, never in how it is
// scored: the same methodology, platform requirements, objective weightings and
// evidence standards apply to every account. Deeper outputs are stored for every
// analysis, so raising an account's entitlements unlocks them on the work it has
// already done, with no re-analysis.

// The yes/no capabilities. `customCriteria` is reserved for future Agency Pro work:
// it exists so the entitlement model can carry it, and no plan grants it yet.
export const FEATURE_KEYS = [
  "beatByBeat",
  "detailedBriefs",
  "messagingRecommendations",
  "advancedBenchmarking",
  "crossPlacementComparison",
  "technicalPdf",
  "whiteLabel",
  "customBranding",
  "additionalWorkspaces",
  "creativeComparison",
  "portfolioIntelligence",
  "customCriteria",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

// Reserved: not built yet, and never advertised as included.
export const FUTURE_FEATURES: FeatureKey[] = ["customCriteria"];

export const FEATURE_LABEL: Record<FeatureKey, string> = {
  beatByBeat: "Beat-by-beat video analysis",
  detailedBriefs: "Detailed creative revision briefs",
  messagingRecommendations: "Alternative hooks and CTA recommendations",
  advancedBenchmarking: "Advanced creative benchmarking",
  crossPlacementComparison: "Cross-placement comparison matrix",
  technicalPdf: "Detailed technical PDF reports",
  whiteLabel: "White-label PDF reporting",
  customBranding: "Custom report branding",
  additionalWorkspaces: "Additional workspaces on request",
  creativeComparison: "Creative comparisons",
  portfolioIntelligence: "Portfolio overview across all clients",
  customCriteria: "Custom assessment criteria",
};

// Limits: a number, or null for unlimited.
export type Entitlements = { workspaces: number | null; monthlyAnalyses: number | null } & Record<FeatureKey, boolean>;
export type EntitlementOverrides = Partial<Entitlements>;

const BASE: Record<FeatureKey, boolean> = {
  beatByBeat: false,
  detailedBriefs: false,
  messagingRecommendations: false,
  advancedBenchmarking: false,
  crossPlacementComparison: false,
  technicalPdf: false,
  whiteLabel: false,
  customBranding: false,
  additionalWorkspaces: false,
  creativeComparison: true,
  portfolioIntelligence: false,
  customCriteria: false,
};

const ADVANCED: Record<FeatureKey, boolean> = {
  ...BASE,
  beatByBeat: true,
  detailedBriefs: true,
  messagingRecommendations: true,
  advancedBenchmarking: true,
  crossPlacementComparison: true,
  technicalPdf: true,
  whiteLabel: true,
  customBranding: true,
};

const limits = (plan: OrgPlan) => ({ workspaces: PLAN_WORKSPACE_LIMIT[plan], monthlyAnalyses: PLAN_ANALYSIS_LIMIT[plan] });

// The defaults for each plan. Brand is a complete professional product: every
// platform, the full technical and strategic assessment, objective scoring,
// timestamped feedback and the highest-impact recommendation. Agency adds the
// deeper strategic layer and the client-facing deliverables.
export const PLAN_ENTITLEMENTS: Record<OrgPlan, Entitlements> = {
  trial: { ...limits("trial"), ...BASE },
  brand: { ...limits("brand"), ...BASE },
  agency: { ...limits("agency"), ...ADVANCED },
  agency_pro: { ...limits("agency_pro"), ...ADVANCED, additionalWorkspaces: true, portfolioIntelligence: true },
  enterprise: { ...limits("enterprise"), ...ADVANCED, additionalWorkspaces: true, portfolioIntelligence: true },
};

// No account (the database predates workspaces): behave as one person with
// everything, as before.
export const FULL_ACCESS: Entitlements = { workspaces: null, monthlyAnalyses: null, ...ADVANCED, additionalWorkspaces: true, portfolioIntelligence: true };

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
const KEYS = new Set<string>(["workspaces", "monthlyAnalyses", ...FEATURE_KEYS]);

// Reads stored overrides leniently: anything unrecognised or of the wrong type is
// ignored, so a bad value can never lock an account out or break a page.
export function sanitiseOverrides(raw: unknown): EntitlementOverrides {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: EntitlementOverrides = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (key === "workspaces" || key === "monthlyAnalyses") {
      if (value === null || isCount(value)) out[key] = value;
    } else if ((FEATURE_KEYS as readonly string[]).includes(key) && typeof value === "boolean") {
      out[key as FeatureKey] = value;
    }
  }
  return out;
}

// Reads overrides strictly, for the operator who is setting them: every problem
// is reported rather than quietly dropped.
export function validateOverrides(raw: unknown): { ok: true; value: EntitlementOverrides } | { ok: false; error: string } {
  if (raw === null) return { ok: true, value: {} };
  if (typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Overrides must be an object." };
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!KEYS.has(key)) return { ok: false, error: `Unknown entitlement “${key}”.` };
    if (key === "workspaces" || key === "monthlyAnalyses") {
      if (value !== null && !isCount(value)) return { ok: false, error: `“${key}” must be a whole number, or null for unlimited.` };
    } else if (typeof value !== "boolean") {
      return { ok: false, error: `“${key}” must be true or false.` };
    }
  }
  return { ok: true, value: sanitiseOverrides(raw) };
}

// Layers an account's settings over its plan's defaults, lowest priority first:
//   1. the plan,
//   2. the older per-account number columns (monthly_analysis_limit, max_workspaces),
//   3. the account's entitlement overrides (a key set to null means unlimited).
export function resolveEntitlements(args: {
  plan: unknown;
  monthlyLimitColumn?: number | null;
  workspaceCapColumn?: number | null;
  overrides?: unknown;
}): Entitlements {
  const plan: OrgPlan = isOrgPlan(args.plan) ? args.plan : "brand";
  const e: Entitlements = { ...PLAN_ENTITLEMENTS[plan] };
  if (isCount(args.monthlyLimitColumn)) e.monthlyAnalyses = args.monthlyLimitColumn;
  if (isCount(args.workspaceCapColumn)) e.workspaces = args.workspaceCapColumn;
  return { ...e, ...sanitiseOverrides(args.overrides) };
}

// Ready-made override sets for the operator. "Unlimited, at cost" is the
// arrangement for a partner who runs at the real cost of analysis with no caps.
export const OVERRIDE_PRESETS: { id: string; label: string; overrides: EntitlementOverrides }[] = [
  {
    id: "unlimited-at-cost",
    label: "Unlimited, at cost",
    overrides: { workspaces: null, monthlyAnalyses: null, ...ADVANCED, additionalWorkspaces: true, portfolioIntelligence: true },
  },
  { id: "founding-partner", label: "Founding partner (all current features)", overrides: { ...ADVANCED, additionalWorkspaces: true, portfolioIntelligence: true } },
  { id: "clear", label: "Clear overrides (plan defaults)", overrides: {} },
];

// What the browser needs to know: which things to show, never the limits or the
// overrides. The server has already withheld the data behind anything that is off.
export type AccessFlags = Record<FeatureKey, boolean> & { planName: string; upgradeTo: string | null };

// The next plan up that unlocks a feature, for the upgrade prompt.
export function upgradeTarget(plan: unknown): string | null {
  const p: OrgPlan = isOrgPlan(plan) ? plan : "brand";
  if (p === "trial" || p === "brand") return "Agency";
  if (p === "agency") return "Agency Pro";
  return null;
}

export function accessFlags(e: Entitlements, plan?: unknown): AccessFlags {
  const flags = {} as Record<FeatureKey, boolean>;
  for (const k of FEATURE_KEYS) flags[k] = e[k];
  const p: OrgPlan = isOrgPlan(plan) ? plan : "agency_pro";
  return { ...flags, planName: PLAN_LABEL[p], upgradeTo: e.beatByBeat && e.detailedBriefs ? null : upgradeTarget(p) };
}

// The loosest shape the gate needs from a loaded report.
type FixPlanLike = { changes: unknown[]; hookLines: string[]; ctaLines: string[] };
export type Gateable = { beats: unknown[]; momentum: unknown[]; fixPlan: FixPlanLike | null; recommendations: unknown[]; v3?: { assessment: { findings: unknown[] } } | null };

// Withholds, on the server and before anything reaches a page, a PDF or a share
// link, the deeper outputs an account isn't entitled to. They stay in the
// database, so an upgrade shows them on existing analyses straight away.
//
//   beat-by-beat      beats and the momentum curve
//   detailed briefs   the concrete edits in the fix plan, and every recommendation after the first
//   messaging         the alternative hook and CTA lines
//
// Views built from data the account can already see (the cross-placement matrix,
// the revision-brief list, benchmarking against peers) are gated where they are
// built, from the same flags.
export function gateAssetDetail<T extends Gateable>(detail: T, e: Entitlements, plan?: unknown): T & { access: AccessFlags } {
  const fixPlan = detail.fixPlan
    ? {
        ...detail.fixPlan,
        changes: e.detailedBriefs ? detail.fixPlan.changes : [],
        hookLines: e.messagingRecommendations ? detail.fixPlan.hookLines : [],
        ctaLines: e.messagingRecommendations ? detail.fixPlan.ctaLines : [],
      }
    : null;
  return {
    ...detail,
    beats: e.beatByBeat ? detail.beats : [],
    momentum: e.beatByBeat ? detail.momentum : [],
    fixPlan,
    // The revision brief is built whole from everything the analysis found, and only then limited:
    // an account without detailed briefs gets the highest-impact recommendation, complete with every
    // action that belongs to it. It never gets a partial recommendation, and what an upgrade adds is
    // further recommendations, never a change to the meaning of the one already shown.
    recommendations: e.detailedBriefs ? detail.recommendations : detail.recommendations.slice(0, 1),
    // Methodology 3.0.0 carries its findings in the canonical assessment too: limited by exactly the same rule.
    ...(detail.v3 ? { v3: { ...detail.v3, assessment: { ...detail.v3.assessment, findings: e.detailedBriefs ? detail.v3.assessment.findings : detail.v3.assessment.findings.slice(0, 1) } } } : {}),
    access: accessFlags(e, plan),
  };
}

// Which report treatments an account may export, from its entitlements.
export function allowedReportModes(e: Pick<Entitlements, "customBranding" | "whiteLabel">): ("signal" | "co_branded" | "white_label")[] {
  const modes: ("signal" | "co_branded" | "white_label")[] = ["signal"];
  if (e.customBranding) modes.push("co_branded");
  if (e.whiteLabel) modes.push("white_label");
  return modes;
}
