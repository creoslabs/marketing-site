import type { Platform } from "../data";

// The small brand tile beside a placement, as drawn in the file: a rounded square in the platform's colour with its glyph.
const BLACK = "#111111"; // sg-literal: TikTok's own tile colour
const BRAND: Record<string, { bg: string; glyph: string; ink?: string }> = {
  Meta: { bg: "#1977f3", glyph: "f" },
  TikTok: { bg: BLACK, glyph: "♪" },
  YouTube: { bg: "#e5203a", glyph: "" },
  Snapchat: { bg: "#fffc00", glyph: "S", ink: "#111111" },
  Pinterest: { bg: "#e60023", glyph: "P" },
};

function brandOf(platform: Platform) {
  if (platform.startsWith("Meta")) return BRAND.Meta;
  if (platform.startsWith("YouTube")) return BRAND.YouTube;
  return BRAND[platform] ?? { bg: "var(--sg-track)", glyph: platform.slice(0, 1) };
}

export function PlatformTile({ platform, size = 19 }: { platform: Platform; size?: number }) {
  const b = brandOf(platform);
  const glyphInk = b.ink ?? "#f3f5f7"; // sg-literal: fixed art on the platform's own brand colour, in both themes
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, flex: "none", display: "inline-grid", placeItems: "center", borderRadius: size <= 17 ? 4 : 5, background: b.bg, color: glyphInk, boxShadow: b.bg === BLACK ? "inset 0 0 0 1px var(--sg-line-control)" : undefined, fontSize: size <= 17 ? 13 : 10, fontWeight: 700, lineHeight: 1 }}
    >
      {b.glyph ? (
        b.glyph
      ) : (
        <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 10 10" fill="currentColor">
          <path d="M2 1.2v7.6L8.6 5z" />
        </svg>
      )}
    </span>
  );
}
