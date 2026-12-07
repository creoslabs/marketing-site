// The plans shown on the Signal page, kept in one place so a price or an
// allowance changes once. Prices are in AUD.
//
// Only list a feature that exists. One that is built but not yet switched on
// for customers is marked `soon`, and shows as "Coming soon" on the page.

export const PRICE_BASIS = "All prices in Australian dollars (AUD), per month, excluding GST.";

export type PlanFeature = { text: string; soon?: boolean };

export type PlanCard = {
  id: "brand" | "agency" | "agency-pro" | "enterprise";
  name: string;
  blurb: string;
  // Whole dollars; null for a custom-priced plan.
  price: number | null;
  // Shown big on the card.
  workspaces: string;
  analyses: string;
  pooled: boolean;
  features: PlanFeature[];
  cta: { label: string; href: "#access" | "sales" };
  recommended?: boolean;
};

export const SIGNAL_PLANS: PlanCard[] = [
  {
    id: "brand",
    name: "Brand",
    blurb: "For in-house marketing teams.",
    price: 79,
    workspaces: "1",
    analyses: "100",
    pooled: false,
    features: [
      { text: "Unlimited team members" },
      { text: "Static and video analysis" },
      { text: "Platform-specific assessments" },
      { text: "Timestamped recommendations" },
      { text: "Revision tracking" },
      { text: "PDF reporting" },
      { text: "Creative library and benchmarking", soon: true },
      { text: "Side-by-side creative comparison", soon: true },
    ],
    cta: { label: "Request early access", href: "#access" },
  },
  {
    id: "agency",
    name: "Agency",
    blurb: "For performance and creative agencies.",
    price: 249,
    workspaces: "5",
    analyses: "400",
    pooled: true,
    features: [
      { text: "Everything in Brand" },
      { text: "Independent client creative libraries" },
      { text: "Centralised client management" },
      { text: "Fully white-labelled PDF reporting" },
      { text: "Client-specific benchmarks", soon: true },
    ],
    cta: { label: "Request early access", href: "#access" },
    recommended: true,
  },
  {
    id: "agency-pro",
    name: "Agency Pro",
    blurb: "For agencies managing larger client portfolios.",
    price: 499,
    workspaces: "15",
    analyses: "1,000",
    pooled: true,
    features: [{ text: "Everything in Agency" }, { text: "Capacity for a larger client portfolio" }, { text: "A larger shared analysis allowance" }],
    cta: { label: "Request early access", href: "#access" },
  },
  {
    id: "enterprise",
    name: "Enterprise",
    blurb: "For large agencies and multi-brand organisations.",
    price: null,
    workspaces: "Custom",
    analyses: "Custom",
    pooled: true,
    features: [{ text: "Everything in Agency Pro" }, { text: "Workspace capacity set to your portfolio" }, { text: "Shared analysis allowance set to your volume" }, { text: "Volume-based pricing" }, { text: "Tailored onboarding" }],
    cta: { label: "Contact sales", href: "sales" },
  },
];

// What an agency pays per client at full use of Agency Pro, worked out rather
// than typed, so it can't drift from the price.
const PRO = SIGNAL_PLANS.find((p) => p.id === "agency-pro")!;
export const PRO_PER_CLIENT = Math.round((PRO.price ?? 0) / Number(PRO.workspaces));

export const WORKSPACE_POINTS = [
  { title: "Brand-specific context", body: "Each brand keeps its own assets, objectives and settings." },
  { title: "Dedicated creative libraries", body: "A client’s creative and history never mix with another’s." },
  { title: "Independent creative benchmarks", body: "Compare a brand with its own past work.", soon: true },
  { title: "Client-specific recommendations", body: "Every fix list is written for that brand’s creative." },
  { title: "Creative revision history", body: "See how each revision scored against the last." },
  { title: "Client-ready reporting", body: "Branded PDF reports for each client, from the same account." },
];
