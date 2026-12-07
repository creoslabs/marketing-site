// How a report is branded, and who is allowed to use which treatment.
// Pure, so the export dialog (client) and the PDF route (server) agree.
//
//   signal       Signal's own branding. Available to everyone.
//   co_branded   The agency's logo (and optionally colour), with "Powered by
//                Signal" kept visible.
//   white_label  The agency's logo, name, colour and own footer, with no
//                Signal or Creos Labs branding anywhere in the file.

export type ReportMode = "signal" | "co_branded" | "white_label";
export type OrgPlan = "trial" | "brand" | "agency" | "agency_pro" | "enterprise";
export const ORG_PLANS: OrgPlan[] = ["trial", "brand", "agency", "agency_pro", "enterprise"];

export const REPORT_MODES: { id: ReportMode; label: string; blurb: string }[] = [
  { id: "signal", label: "Signal", blurb: "Signal branding." },
  { id: "co_branded", label: "Co-branded", blurb: "Your logo, with “Powered by Signal”." },
  { id: "white_label", label: "White-label", blurb: "Your logo, name, colour and footer. No Signal branding." },
];

export const PLAN_LABEL: Record<OrgPlan, string> = { trial: "Trial", brand: "Brand", agency: "Agency", agency_pro: "Agency Pro", enterprise: "Enterprise" };

// Which treatments a plan includes. Full white-labelling is for agency
// customers; a workspace on a trial exports Signal-branded reports.
export function allowedModes(plan: OrgPlan): ReportMode[] {
  // Full white-labelling is for the agency plans; Brand gets co-branded reports.
  if (plan === "agency" || plan === "agency_pro" || plan === "enterprise") return ["signal", "co_branded", "white_label"];
  if (plan === "brand") return ["signal", "co_branded"];
  return ["signal"];
}

export function isReportMode(value: unknown): value is ReportMode {
  return value === "signal" || value === "co_branded" || value === "white_label";
}

export function isOrgPlan(value: unknown): value is OrgPlan {
  return typeof value === "string" && (ORG_PLANS as string[]).includes(value);
}

// A request for a mode the plan doesn't include falls back to the best one it
// does, so the entitlement is enforced where the file is produced, not just
// in the dialog.
export function clampMode(requested: ReportMode, plan: OrgPlan): ReportMode {
  const allowed = allowedModes(plan);
  if (allowed.includes(requested)) return requested;
  return allowed.includes("co_branded") ? "co_branded" : "signal";
}

export type ReportPrefs = {
  mode: ReportMode;
  // #rrggbb, used for the brand accents in a co-branded or white-labelled report.
  accent: string | null;
  // Custom footer line for a white-labelled report.
  footer: string | null;
  // Optional contact line (an email, a website) shown in the footer.
  contact: string | null;
};

export const DEFAULT_PREFS: ReportPrefs = { mode: "signal", accent: null, footer: null, contact: null };
export const SIGNAL_ACCENT = "#ffd60a";
export const MAX_FOOTER = 140;
export const MAX_CONTACT = 120;

export function isHexColour(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function cleanLine(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  // Control characters out, whitespace collapsed: this ends up in a PDF footer.
   
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return cleaned.length > 0 ? cleaned : null;
}

// Anything stored or submitted is untrusted: validate field by field and fall
// back to defaults rather than failing.
export function parsePrefs(raw: unknown): ReportPrefs {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS };
  const r = raw as Record<string, unknown>;
  return {
    mode: isReportMode(r.mode) ? r.mode : "signal",
    accent: isHexColour(r.accent) ? r.accent.toLowerCase() : null,
    footer: cleanLine(r.footer, MAX_FOOTER),
    contact: cleanLine(r.contact, MAX_CONTACT),
  };
}

// What the PDF is branded with, once the plan and the preferences are applied.
export type ResolvedBrand = {
  mode: ReportMode;
  // The name in the header. In Signal mode: "Signal".
  displayName: string;
  // data: URL of the logo to show (agency's, or null for Signal's own text mark).
  logoDataUrl: string | null;
  clientName: string | null;
  clientLogoDataUrl: string | null;
  accent: string;
  // The footer line. Never mentions Signal or Creos Labs in white-label mode.
  footer: string;
  contact: string | null;
  // Whether "Signal" appears on the report at all.
  showSignal: boolean;
  poweredBy: boolean;
};

// Result text is written as "Signal's guideline ...". In a white-labelled
// report that wording is rewritten so the product name never appears.
export function unbrand(text: string): string {
  return text
    .replace(/(^|[.!?]\s+)Signal's (guideline|guidance)/g, "$1The $2")
    .replace(/Signal's (guideline|guidance)/g, "the $1")
    .replace(/Signal guideline/g, "Guideline");
}

export const SIGNAL_FOOTER = "Scored with Signal by Creos Labs";
export const POWERED_BY_FOOTER = "Powered by Signal";
