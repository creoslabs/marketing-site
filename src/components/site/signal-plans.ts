// The plans shown on the Signal page, kept in one place so a price or an
// allowance changes once. Prices are in AUD.
//
// Only list what exists. Everything under "What's included" is in the product
// today, and the workspace and analysis numbers come from the same constants the
// app enforces. Anything built but not yet switched on for customers is said once,
// separately (COMING_SOON), never listed as included.
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";

export const PRICE_BASIS = "All prices are in Australian dollars (AUD) per month, excluding GST.";

export type PlanFeature = { text: string };

export type PlanCard = {
  id: "brand" | "agency" | "agency-pro";
  name: string;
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
    audience: "For in-house marketing teams.",
    value: "Launch better creative with greater confidence.",
    price: 79,
    workspaces: PLAN_WORKSPACE_LIMIT.brand ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.brand),
    pooled: false,
    included: [
      { text: "Static and video creative assessments" },
      { text: "Platform and placement-specific scoring" },
      { text: "Campaign objective-based analysis" },
      { text: "Technical and strategic quality checks" },
      { text: "Beat-by-beat video analysis" },
      { text: "Timestamped visual feedback" },
      { text: "Prioritised creative revision briefs" },
      { text: "Creative library and analysis history" },
      { text: "Downloadable PDF assessment reports" },
      { text: "Unlimited team members" },
    ],
  },
  {
    id: "agency",
    name: "Agency",
    audience: "For performance and creative agencies.",
    value: "Deliver creative intelligence as part of your client services.",
    price: 249,
    workspaces: PLAN_WORKSPACE_LIMIT.agency ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency),
    pooled: true,
    included: [
      { text: "Everything in Brand" },
      { text: "Dedicated client workspaces" },
      { text: "Independent client creative histories" },
      { text: "Client-specific strategic insights" },
      { text: "Centralised client management" },
      { text: "Fully white-labelled PDF reports" },
      { text: "Custom agency report branding" },
      { text: "Shareable creative revision briefs" },
      { text: "Unlimited team members" },
    ],
    featured: true,
  },
  {
    id: "agency-pro",
    name: "Agency Pro",
    audience: "For established agencies managing larger client portfolios.",
    value: "Standardise creative quality across your client portfolio.",
    price: 499,
    workspaces: PLAN_WORKSPACE_LIMIT.agency_pro ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency_pro),
    pooled: true,
    included: [
      { text: "Everything in Agency" },
      { text: "Expanded multi-client capacity" },
      { text: "Independent creative intelligence for every brand" },
      { text: "Flexible analysis allocation across clients" },
      { text: "White-label assessments across every workspace" },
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
    "Volume-based pricing",
    "Unlimited team members",
    "White-label reporting",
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

// Built, but not yet switched on for customers.
export const COMING_SOON = ["creative comparisons", "creative benchmarking"];

// The comparison. A cell is `true` (included), `false` (not included), or a
// short string (a limit or a qualifier). Every row follows what the product
// actually enforces: shareable briefs, co-branded reports and roles are on every
// plan; white-labelling and client management are not.
export type Cell = boolean | string;
export type CompareRow = { label: string; cells: [Cell, Cell, Cell] };
export type CompareGroup = { title: string; rows: CompareRow[] };

const YES: [Cell, Cell, Cell] = [true, true, true];

export const COMPARE: CompareGroup[] = [
  {
    title: "Creative analysis",
    rows: [
      { label: "Static and video assessments", cells: YES },
      { label: "Platform and placement-specific scoring", cells: YES },
      { label: "Campaign objective-based analysis", cells: YES },
      { label: "Technical and strategic quality checks", cells: YES },
      { label: "Beat-by-beat video analysis", cells: YES },
      { label: "Timestamped visual feedback", cells: YES },
    ],
  },
  {
    title: "Strategic insights",
    rows: [
      { label: "Prioritised creative revision briefs", cells: YES },
      { label: "Shareable revision briefs", cells: YES },
      { label: "Recurring-weakness insights for each brand", cells: YES },
    ],
  },
  {
    title: "Creative library and history",
    rows: [
      { label: "Creative library and analysis history", cells: YES },
      { label: "Revision history", cells: YES },
      { label: "A separate creative history for every brand", cells: YES },
    ],
  },
  {
    title: "Reporting and white-labelling",
    rows: [
      { label: "Downloadable PDF assessment reports", cells: YES },
      { label: "Your logo, colour and contact line on reports", cells: YES },
      { label: "Fully white-labelled reports, no Signal branding", cells: [false, true, true] },
      { label: "Custom report footer", cells: [false, true, true] },
    ],
  },
  {
    title: "Workspace management",
    rows: [
      { label: "Dedicated brand workspaces", cells: [String(PLAN_WORKSPACE_LIMIT.brand), String(PLAN_WORKSPACE_LIMIT.agency), String(PLAN_WORKSPACE_LIMIT.agency_pro)] },
      { label: "Centralised client management", cells: [false, true, true] },
      { label: "Additional workspaces", cells: [false, false, "On request"] },
    ],
  },
  {
    title: "Collaboration",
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
// "A$33–A$50": the range across the two agency plans, rounded to whole dollars.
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
