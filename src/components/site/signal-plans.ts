// The plans shown on the Signal page, kept in one place so a price or an
// allowance changes once. Prices are in AUD.
//
// Only list what exists. Everything under "What's included" is in the product
// today. The allowances come from the constants the app enforces, and every row of
// the comparison table that maps to an entitlement is computed from the same table
// the server uses (PLAN_ENTITLEMENTS), so this page can't promise a feature the
// backend doesn't gate on. Anything built but not yet switched on is said once,
// separately (COMING_SOON), never listed as included.
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { PLAN_ENTITLEMENTS, type FeatureKey } from "@/lib/signal/entitlements";

export const PRICE_BASIS = "All prices are in Australian dollars (AUD) per month, excluding GST.";

export type PlanFeature = { text: string };

export type PlanCard = {
  id: "brand" | "agency" | "agency-pro";
  name: string;
  // What the plan is, in two words, and what you do with it.
  tagline: string;
  headline: string;
  // Who it is for, then the one-line business case.
  audience: string;
  value: string;
  // Whole dollars.
  price: number;
  workspaces: number;
  analyses: string;
  // Allowances are pooled across the account on every plan with several workspaces.
  pooled: boolean;
  included: PlanFeature[];
  featured?: boolean;
};

const fmt = (n: number) => n.toLocaleString("en-AU");

export const SIGNAL_PLANS: PlanCard[] = [
  {
    id: "brand",
    name: "Brand",
    tagline: "Creative assurance.",
    headline: "Score, assess and improve.",
    audience: "For in-house marketing teams.",
    value: "Launch better creative with greater confidence.",
    price: 49,
    workspaces: PLAN_WORKSPACE_LIMIT.brand ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.brand),
    pooled: false,
    included: [
      { text: "Static and video creative assessments" },
      { text: "All supported advertising platforms" },
      { text: "Platform and placement-specific scoring" },
      { text: "Campaign objective-based analysis" },
      { text: "Technical and strategic quality checks" },
      { text: "Timestamped visual feedback" },
      { text: "Highest-impact creative recommendation" },
      { text: "Creative library and revision history" },
      { text: "Standard PDF assessment reports" },
      { text: "Unlimited team members" },
    ],
  },
  {
    id: "agency",
    name: "Agency",
    tagline: "Advanced creative intelligence.",
    headline: "Analyse, strategise and deliver.",
    audience: "For performance and creative agencies.",
    value: "Deliver deeper creative insights as part of your client services.",
    price: 149,
    workspaces: PLAN_WORKSPACE_LIMIT.agency ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency),
    pooled: true,
    included: [
      { text: "Everything in Brand" },
      { text: "Beat-by-beat video analysis" },
      { text: "Detailed creative revision briefs" },
      { text: "Alternative hooks and CTA recommendations" },
      { text: "Cross-placement creative comparisons" },
      { text: "Benchmarking against each brand’s own history" },
      { text: "Independent client workspaces and libraries" },
      { text: "Detailed technical PDF reports" },
      { text: "Fully white-labelled reports and custom agency branding" },
      { text: "Unlimited team members" },
    ],
    featured: true,
  },
  {
    id: "agency-pro",
    name: "Agency Pro",
    tagline: "Creative intelligence at scale.",
    headline: "Standardise, manage and scale.",
    audience: "For established agencies managing larger client portfolios.",
    value: "Standardise creative quality across your entire client portfolio.",
    price: 299,
    workspaces: PLAN_WORKSPACE_LIMIT.agency_pro ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency_pro),
    pooled: true,
    included: [
      { text: "Everything in Agency" },
      { text: "Expanded multi-client capacity" },
      { text: "Higher pooled analysis allowance" },
      { text: "Portfolio overview across all your clients" },
      { text: "Independent creative intelligence for every brand" },
      { text: "White-label reporting across all workspaces" },
      { text: "Additional workspaces on request" },
      { text: "Unlimited team members" },
    ],
  },
];

export const ENTERPRISE = {
  headline: "Intelligence at enterprise scale.",
  copy: "Managing more than 15 brands? Build a Signal subscription around your organisation’s client portfolio, creative analysis requirements and commercial needs.",
  points: [
    "Custom brand workspace capacity",
    "Custom shared analysis allowances",
    "Configurable feature entitlements",
    "Volume-based pricing",
    "Unlimited team members",
    "Tailored onboarding",
    "Flexible commercial arrangements",
  ],
};

// What every plan shares, shown under the cards.
export const PLAN_ASSURANCES = [
  "Unlimited team members on every plan",
  "No additional per-seat charges",
  "Dedicated creative histories for every brand",
  "Monthly billing in AUD",
];

// Not available yet. Side-by-side comparisons are, so they are listed as included below; the benchmarking dashboard is not.
export const COMING_SOON = ["a benchmarking dashboard"];

// The comparison. A cell is `true` (included), `false` (not included), or a
// short string (a limit or a qualifier).
export type Cell = boolean | string;
export type CompareRow = { label: string; cells: [Cell, Cell, Cell] };
export type CompareGroup = { title: string; rows: CompareRow[] };

const YES: [Cell, Cell, Cell] = [true, true, true];
const PLANS_IN_ORDER = [PLAN_ENTITLEMENTS.brand, PLAN_ENTITLEMENTS.agency, PLAN_ENTITLEMENTS.agency_pro] as const;

// A row that follows an entitlement: its cells come from the table the server
// enforces, so the page and the backend can't disagree.
const gated = (label: string, key: FeatureKey): CompareRow => ({ label, cells: [PLANS_IN_ORDER[0][key], PLANS_IN_ORDER[1][key], PLANS_IN_ORDER[2][key]] });

export const COMPARE: CompareGroup[] = [
  {
    title: "Creative assessment",
    rows: [
      { label: "Static and video assessments", cells: YES },
      { label: "All supported advertising platforms", cells: YES },
      { label: "Platform and placement-specific scoring", cells: YES },
      { label: "Technical quality checks", cells: YES },
      { label: "Strategic quality checks", cells: YES },
      { label: "Campaign objective-based scoring", cells: YES },
      { label: "Timestamped visual feedback", cells: YES },
      { label: "Highest-impact recommendation", cells: YES },
    ],
  },
  {
    title: "Advanced creative intelligence",
    rows: [
      gated("Beat-by-beat video analysis", "beatByBeat"),
      gated("Detailed creative revision briefs", "detailedBriefs"),
      gated("Alternative hooks and messaging", "messagingRecommendations"),
      gated("CTA recommendations", "messagingRecommendations"),
      gated("Cross-placement comparison matrix", "crossPlacementComparison"),
      gated("Benchmarking against each brand’s own history", "advancedBenchmarking"),
    ],
  },
  {
    title: "Creative management",
    rows: [
      { label: "Creative library and analysis history", cells: YES },
      { label: "Creative revision tracking", cells: YES },
      { label: "Side-by-side creative comparisons (same format and scoring method)", cells: YES },
    ],
  },
  {
    title: "Reporting and white-labelling",
    rows: [
      { label: "Standard PDF reports", cells: YES },
      { label: "Shareable report links with expiry and revoke", cells: YES },
      gated("Detailed technical PDF reports", "technicalPdf"),
      gated("White-label PDF reporting", "whiteLabel"),
      gated("Custom report branding", "customBranding"),
    ],
  },
  {
    title: "Client workspace management",
    rows: [
      gated("Portfolio overview across all clients", "portfolioIntelligence"),
      { label: "Dedicated brand workspaces", cells: [String(PLAN_WORKSPACE_LIMIT.brand), String(PLAN_WORKSPACE_LIMIT.agency), String(PLAN_WORKSPACE_LIMIT.agency_pro)] },
      { label: "Multi-client management", cells: [PLAN_WORKSPACE_LIMIT.brand === 1 ? false : true, true, true] },
      { label: "Additional workspaces", cells: [false, false, "On request"] },
    ],
  },
  {
    title: "Team collaboration",
    rows: [
      { label: "Team members", cells: ["Unlimited", "Unlimited", "Unlimited"] },
      { label: "Roles and permissions", cells: YES },
      { label: "Per-seat charges", cells: ["None", "None", "None"] },
    ],
  },
  {
    title: "Subscription allowances",
    rows: [
      { label: "Monthly creative analyses", cells: [fmt(PLAN_ANALYSIS_LIMIT.brand), `${fmt(PLAN_ANALYSIS_LIMIT.agency)} shared`, `${fmt(PLAN_ANALYSIS_LIMIT.agency_pro)} shared`] },
      { label: "Allowance shared across all workspaces", cells: [false, true, true] },
      { label: "Billing", cells: ["Monthly, AUD", "Monthly, AUD", "Monthly, AUD"] },
    ],
  },
];

// What an agency pays per client at full use of a plan, worked out from the
// price and the workspace count so it can't drift from either.
export const perClient = (p: PlanCard) => (p.price / p.workspaces).toFixed(2);
const AGENCY = SIGNAL_PLANS.find((p) => p.id === "agency")!;
const PRO = SIGNAL_PLANS.find((p) => p.id === "agency-pro")!;
export const PRO_PRICE = PRO.price;
export const PRO_WORKSPACES = PRO.workspaces;
export const AGENCY_WORKSPACES = AGENCY.workspaces;
export const PRO_PER_CLIENT = perClient(PRO);
export const AGENCY_PER_CLIENT = perClient(AGENCY);
// e.g. "A$20–A$30": the range across the two agency plans, rounded to whole dollars.
export const PER_CLIENT_RANGE = `A$${Math.round(Number(PRO_PER_CLIENT))}–A$${Math.round(Number(AGENCY_PER_CLIENT))}`;

export const WORKSPACE_POINTS = [
  { title: "Brand-specific context", body: "Each brand keeps its own assets, objectives and settings." },
  { title: "Dedicated creative libraries", body: "A client’s creative and history never mix with another’s." },
  { title: "Client-specific recommendations", body: "Every fix list is written for that brand’s creative." },
  { title: "Creative revision history", body: "See how each revision scored against the last." },
  { title: "Client-ready reporting", body: "Branded PDF reports for each client, from the same account." },
  { title: "One shared allowance", body: "Use your monthly analyses wherever a client needs them." },
];

export const AGENCY_VALUE = [
  { title: "Protect client investment", body: "Identify avoidable creative weaknesses before committing advertising spend." },
  { title: "Deliver more strategic value", body: "Provide professional, actionable creative recommendations without building a dedicated creative department." },
  { title: "Create new revenue opportunities", body: "Introduce creative quality assurance as an additional client service, built into existing retainers or billed separately." },
];
