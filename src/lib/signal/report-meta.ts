// Client-facing names for a report: the browser title, the heading, the PDF
// filename and the link-preview text. Pure, so it is testable and the same
// rules apply on the page, in the PDF route and in link previews.
//
// Rules:
//  - The title names the client (the brand workspace), then the report type.
//  - The creative's original filename is internal metadata: it is never the
//    primary title. Only an explicit display name may stand in for the client.
//  - A white-labelled report never carries Signal or Creos Labs wording.
//  - Link previews reveal nothing about the client or creative unless the
//    workspace has chosen "named" previews, and never show a thumbnail.

export type LinkPreview = "private" | "named";
export const LINK_PREVIEWS: LinkPreview[] = ["private", "named"];
export const isLinkPreview = (v: unknown): v is LinkPreview => v === "private" || v === "named";

export type ReportKind = "client" | "technical";
export const REPORT_TYPE_LABEL: Record<ReportKind, string> = { client: "Creative assessment", technical: "Technical creative assessment" };
export const GENERIC_TITLE = "Creative assessment";

export type ReportNames = {
  clientName: string | null;
  // A name someone typed for the creative. Not the filename.
  creativeName: string | null;
  // The agency that prepared it. Null when the workspace is unnamed.
  agencyName: string | null;
  // Whether Signal may be named (false = white-label).
  showSignal: boolean;
  kind?: ReportKind;
};

const clean = (v: string | null | undefined): string | null => {
  const t = (v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return t.length ? t : null;
};

// "[Client] — [Report type]". With no client: the creative's display name,
// then the agency, then the bare report type.
export function documentTitle(n: ReportNames): string {
  const type = REPORT_TYPE_LABEL[n.kind ?? "client"];
  const subject = clean(n.clientName) ?? clean(n.creativeName) ?? clean(n.agencyName);
  return subject ? `${subject} — ${type}` : type;
}

// The heading is the same string, so the tab and the page agree.
export const reportHeading = documentTitle;

// Subtitle: the creative's own name, when it has one worth showing.
export function reportSubtitle(n: ReportNames, fallbackFromFilename: string | null): string | null {
  return clean(n.creativeName) ?? clean(fallbackFromFilename);
}

export function preparedFor(clientName: string | null): string | null {
  const c = clean(clientName);
  return c ? c : null;
}

// The agency named in "Prepared by". Signal-branded reports with an unnamed
// workspace say "Signal"; a white-label report with no name says nothing.
export function preparedBy(n: Pick<ReportNames, "agencyName" | "showSignal">): string | null {
  const a = clean(n.agencyName);
  if (a) return a;
  return n.showSignal ? "Signal" : null;
}

export function slug(text: string | null | undefined, max = 48): string {
  return (clean(text) ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, max).replace(/-+$/, "");
}

// client-creative-creative-report-2026-12-08.pdf. The original filename is only
// a last-resort for the creative part, and "signal" appears only when allowed.
export function pdfFilename(n: ReportNames & { filename: string; date?: Date }): string {
  const day = (n.date ?? new Date()).toISOString().slice(0, 10);
  const parts = [slug(n.clientName ?? n.agencyName), slug(n.creativeName) || slug(n.filename) || "creative", n.showSignal ? "signal" : "", (n.kind ?? "client") === "technical" ? "technical-report" : "report", day].filter(Boolean);
  return `${parts.join("-")}.pdf`;
}

export type PreviewMeta = { title: string; description: string; image: "none" | "logo" };

// What a crawler, chat app or social network may read from the link. Private:
// nothing identifying. Named: the same title as the tab, plus the logo, but
// never a thumbnail of the creative or any finding.
export function previewMeta(n: ReportNames, mode: LinkPreview, hasLogo: boolean): PreviewMeta {
  if (mode === "private") {
    return { title: GENERIC_TITLE, description: "A private report. Open the link to view it.", image: "none" };
  }
  const prepared = preparedBy(n);
  return {
    title: documentTitle(n),
    description: prepared ? `Prepared by ${prepared}.` : "A creative report.",
    image: hasLogo ? "logo" : "none",
  };
}

// The signed-in report's browser title: "[Creative] | [Workspace] | Signal". Absent parts are omitted.
export function reportTabTitle(n: { creative: string | null; workspace: string | null }): string {
  return [clean(n.creative), clean(n.workspace), "Signal"].filter(Boolean).join(" | ");
}
