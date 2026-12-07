// The plans shown on the Signal page, kept in one place so a price or an
// allowance changes once. Prices are in AUD.
//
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
  features: PlanFeature[];
  featured?: boolean;
};

export const SIGNAL_PLANS: PlanCard[] = [
  {
    id: "brand",
    name: "Brand",
    blurb: "For in-house marketing teams.",
    price: 79,
    workspaces: 1,
    analyses: "100",
    pooled: false,
    features: [{ text: "Unlimited team members" }],
  },
  {
    id: "agency",
    name: "Agency",
    blurb: "For performance and creative agencies.",
    price: 249,
    workspaces: 5,
    analyses: "400",
    pooled: true,
    features: [
      { text: "Everything in Brand" },
      { text: "Independent client libraries" },
      { text: "Client benchmarks", soon: true },
      { text: "White-label reporting" },
      { text: "Unlimited team members" },
    ],
    featured: true,
  },
  {
    id: "agency-pro",
    name: "Agency Pro",
    blurb: "For agencies managing larger client portfolios.",
    price: 499,
    workspaces: 15,
    analyses: "1,000",
    pooled: true,
    features: [
      { text: "Everything in Agency" },
      { text: "Room for a larger client portfolio" },
      { text: "Additional workspaces on request" },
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
