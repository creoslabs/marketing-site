// The plans shown on the Signal page, kept in one place so a price or an
// allowance changes once. Prices are in AUD.
//
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";

// Only list what exists. A feature that is built but not yet switched on for
// customers is marked `soon` and shows as "Coming soon".

export const PRICE_BASIS = "All prices are in Australian dollars (AUD) per month, excluding GST.";

export type PlanFeature = { text: string; soon?: boolean };

export type PlanCard = {
  id: "brand" | "agency" | "agency-pro";
  name: string;
  blurb: string;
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
    blurb: "For in-house marketing teams.",
    price: 79,
    workspaces: PLAN_WORKSPACE_LIMIT.brand ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.brand),
    pooled: false,
    included: [
      { text: "Static and video creative analysis" },
      { text: "Platform-specific scoring" },
      { text: "Campaign objective scoring" },
      { text: "Timestamped creative feedback" },
      { text: "Actionable revision briefs" },
      { text: "Creative library and analysis history" },
      { text: "Creative comparisons", soon: true },
      { text: "PDF report exports" },
      { text: "Unlimited team members" },
    ],
  },
  {
    id: "agency",
    name: "Agency",
    blurb: "For performance and creative agencies.",
    price: 249,
    workspaces: PLAN_WORKSPACE_LIMIT.agency ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency),
    pooled: true,
    included: [
      { text: "Everything in Brand" },
      { text: "Dedicated client workspaces" },
      { text: "Independent client creative libraries" },
      { text: "Client-specific analysis history" },
      { text: "Centralised client management" },
      { text: "Fully white-labelled PDF reporting" },
      { text: "Custom report branding" },
      { text: "Unlimited team members" },
    ],
    featured: true,
  },
  {
    id: "agency-pro",
    name: "Agency Pro",
    blurb: "For agencies managing larger client portfolios.",
    price: 499,
    workspaces: PLAN_WORKSPACE_LIMIT.agency_pro ?? 0,
    analyses: fmt(PLAN_ANALYSIS_LIMIT.agency_pro),
    pooled: true,
    included: [
      { text: "Everything in Agency" },
      { text: `Expanded capacity for ${PLAN_WORKSPACE_LIMIT.agency_pro} client brands` },
      { text: `${fmt(PLAN_ANALYSIS_LIMIT.agency_pro)} shared monthly analyses` },
      { text: "Additional workspaces on request" },
      { text: "Fully white-labelled PDF reporting" },
      { text: "Unlimited team members" },
    ],
  },
];

export const ENTERPRISE = {
  name: "Enterprise",
  blurb: "For large agencies and multi-brand organisations.",
  points: ["Workspace capacity to match your portfolio", "A shared analysis allowance set to your volume", "Volume-based pricing", "Tailored commercial arrangements"],
};

// Functionality every plan includes. Built but not yet switched on is `soon`.
export const EVERY_PLAN: PlanFeature[] = [
  { text: "Static and video analysis, scored per placement" },
  { text: "Timestamped recommendations" },
  { text: "Revision history" },
  { text: "PDF exports" },
  { text: "Unlimited team members, no per-seat fees" },
  { text: "Creative benchmarking", soon: true },
  { text: "Side-by-side creative comparison", soon: true },
];

// What an agency pays per client at full use of Agency Pro. Worked out from the
// price and the workspace count so it can't drift from either.
const PRO = SIGNAL_PLANS.find((p) => p.id === "agency-pro")!;
export const PRO_PRICE = PRO.price;
export const PRO_WORKSPACES = PRO.workspaces;
export const PRO_PER_CLIENT = (PRO.price / PRO.workspaces).toFixed(2);

export const WORKSPACE_POINTS = [
  { title: "Brand-specific context", body: "Each brand keeps its own assets, objectives and settings." },
  { title: "Dedicated creative libraries", body: "A client’s creative and history never mix with another’s." },
  { title: "Independent creative benchmarks", body: "Compare a brand with its own past work.", soon: true },
  { title: "Client-specific recommendations", body: "Every fix list is written for that brand’s creative." },
  { title: "Creative revision history", body: "See how each revision scored against the last." },
  { title: "Client-ready reporting", body: "Branded PDF reports for each client, from the same account." },
];

export const AGENCY_VALUE = [
  { title: "Protect client advertising investment", body: "Check creative against each placement’s requirements before it goes live." },
  { title: "Deliver reports under your agency brand", body: "White-label PDF reports with your name, colours and contact line." },
  { title: "Introduce additional billable services", body: "Offer creative assessment as its own line, or fold it into a retainer." },
  { title: "Scale creative intelligence across your portfolio", body: "One account, a separate workspace for every client." },
];

// The full comparison. A cell is `true` (included), `false` (not included), a
// short string (a limit or a qualifier), or { soon: true } for built-but-not-yet-on.
// Each row follows what the product actually enforces.
export type Cell = boolean | string | { soon: true };
export type CompareRow = { label: string; cells: [Cell, Cell, Cell] };
export type CompareGroup = { title: string; rows: CompareRow[] };

const YES: [Cell, Cell, Cell] = [true, true, true];
const SOON: [Cell, Cell, Cell] = [{ soon: true }, { soon: true }, { soon: true }];

export const COMPARE: CompareGroup[] = [
  {
    title: "Capacity",
    rows: [
      { label: "Brand workspaces", cells: [String(PLAN_WORKSPACE_LIMIT.brand), String(PLAN_WORKSPACE_LIMIT.agency), String(PLAN_WORKSPACE_LIMIT.agency_pro)] },
      { label: "Monthly analyses", cells: [fmt(PLAN_ANALYSIS_LIMIT.brand), `${fmt(PLAN_ANALYSIS_LIMIT.agency)} shared`, `${fmt(PLAN_ANALYSIS_LIMIT.agency_pro)} shared`] },
      { label: "Team members", cells: ["Unlimited", "Unlimited", "Unlimited"] },
      { label: "Additional workspaces", cells: [false, false, "On request"] },
    ],
  },
  {
    title: "Analysis",
    rows: [
      { label: "Static and video analysis", cells: YES },
      { label: "Platform-specific scoring", cells: YES },
      { label: "Campaign objective scoring", cells: YES },
      { label: "Timestamped creative feedback", cells: YES },
      { label: "Actionable revision briefs", cells: YES },
    ],
  },
  {
    title: "Library and history",
    rows: [
      { label: "Creative library and analysis history", cells: YES },
      { label: "Revision history", cells: YES },
      { label: "Dedicated client workspaces", cells: [false, true, true] },
      { label: "Independent client creative libraries", cells: [false, true, true] },
      { label: "Client-specific analysis history", cells: [false, true, true] },
      { label: "Centralised client management", cells: [false, true, true] },
      { label: "Creative comparisons", cells: SOON },
      { label: "Creative benchmarking", cells: SOON },
    ],
  },
  {
    title: "Reporting",
    rows: [
      { label: "PDF report exports", cells: YES },
      { label: "Co-branded reports (your logo and colour)", cells: YES },
      { label: "Fully white-labelled reports", cells: [false, true, true] },
      { label: "Custom footer and contact line", cells: [false, true, true] },
    ],
  },
];
