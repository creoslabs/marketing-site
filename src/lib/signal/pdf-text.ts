import { extractText, getDocumentProxy } from "unpdf";

// Reading a brand-guidelines PDF. Text is taken from the file's own text layer. There is no OCR: a PDF made of page images has no
// text to read, and that is reported plainly instead of pretending, so nothing is stored that was not actually read.

export const MAX_PDF_BYTES = 8 * 1024 * 1024;
const MAX_PAGES = 80;
const MAX_CHARS = 40_000;

export type PdfRead =
  | { status: "ok"; text: string; pages: number; truncated: boolean; note: string }
  // Some pages had no text layer: what was readable is returned, with how much was not.
  | { status: "partial"; text: string; pages: number; truncated: boolean; note: string }
  | { status: "image_only" | "unreadable" | "too_large" | "not_pdf"; note: string };

export async function readPdf(bytes: Uint8Array): Promise<PdfRead> {
  if (bytes.byteLength > MAX_PDF_BYTES) return { status: "too_large", note: `That PDF is over ${MAX_PDF_BYTES / 1024 / 1024} MB. Paste the relevant text instead, or upload a smaller export.` };
  // A PDF starts with %PDF-. Anything else is refused whatever its name says.
  if (!(bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d)) return { status: "not_pdf", note: "That file isn't a PDF." };
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const total = pdf.numPages;
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = (Array.isArray(text) ? text : [text]).slice(0, MAX_PAGES).map((t) => t.replace(/\s+/g, " ").trim());
    const withText = pages.filter((t) => t.length >= 40).length;
    const joined = pages.filter(Boolean).join("\n\n");
    const truncated = joined.length > MAX_CHARS || total > MAX_PAGES;
    const out = joined.slice(0, MAX_CHARS);
    if (withText === 0 || out.replace(/\s/g, "").length < 100) {
      return { status: "image_only", note: "This PDF has no readable text: it appears to be made of images (scans or exported pages). Signal doesn't read text from images, so nothing was taken from it. Paste the key rules as text, or export the guidelines with selectable text." };
    }
    const missing = pages.length - withText;
    const base = `Read ${withText} of ${total} page${total === 1 ? "" : "s"}${truncated ? " (long files are cut at 40,000 characters)" : ""}.`;
    if (missing > Math.max(1, pages.length * 0.25)) return { status: "partial", text: out, pages: total, truncated, note: `${base} ${missing} page${missing === 1 ? " has" : "s have"} no text layer (probably images), so those were not read.` };
    return { status: "ok", text: out, pages: total, truncated, note: base };
  } catch {
    return { status: "unreadable", note: "That PDF couldn't be read. It may be damaged or password-protected. Paste the relevant text instead." };
  }
}
