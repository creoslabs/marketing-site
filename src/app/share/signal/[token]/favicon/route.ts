import { createAdminClient } from "@/lib/supabase/admin";
import { chosenLogoPath, peekShareContext } from "@/lib/signal/share-context";
import { slug } from "@/lib/signal/report-meta";

// The tab icon and (where permitted) preview image for a shared report: the
// client's or agency's own logo. Token-gated like the report itself, never
// cached, and never Creos Labs' icon for a white-labelled report.
export const dynamic = "force-dynamic";

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml" };
const MAX_BYTES = 1_500_000;

// An uploaded SVG is untrusted. The sandbox policy stops any script in it
// running if someone opens the URL directly rather than as an image.
const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "X-Robots-Tag": "noindex",
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

// A plain monogram, for a white-labelled report with no logo: the agency's or
// client's initial on a neutral tile.
function monogram(name: string | null): string {
  const letter = (slug(name, 4)[0] ?? "r").toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1a1a1a"/><text x="32" y="44" font-family="Helvetica,Arial,sans-serif" font-size="34" font-weight="700" text-anchor="middle" fill="#f5f5f0">${esc(letter)}</text></svg>`;
}

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const share = await peekShareContext(token);
  if (!share) return new Response(null, { status: 404, headers: HEADERS });

  const path = chosenLogoPath(share);
  if (path) {
    try {
      const { data, error } = await createAdminClient().storage.from("signal-assets").download(path);
      if (!error && data && data.size <= MAX_BYTES) {
        const type = MIME[path.split(".").pop()?.toLowerCase() ?? ""];
        if (type) return new Response(Buffer.from(await data.arrayBuffer()), { headers: { ...HEADERS, "Content-Type": type } });
      }
    } catch {
      // fall through to the fallback
    }
  }
  // Signal-branded with no logo: the site's own icon.
  if (share.mode !== "white_label") return new Response(null, { status: 307, headers: { ...HEADERS, Location: "/icon.svg" } });
  return new Response(monogram(share.names.clientName ?? share.names.agencyName), { headers: { ...HEADERS, "Content-Type": "image/svg+xml" } });
}
