import type { Platform } from "../data";

// The small brand tile beside a placement: the platform's own logo (public/brand/signal/platforms) on a black rounded square, the same
// in both themes. Snapchat and Pinterest, kept only for older records, have no logo file and keep their brand colour and letter.
const LOGO_DIR = "/brand/signal/platforms";
// Width over height of each logo's viewBox: the files stretch to their box, so each is sized at its own ratio.
const LOGO_RATIO = { meta: 17.5 / 11.6895, tiktok: 13.2414 / 15, youtube: 16 / 11.3333 } as const;
const LEGACY: Record<string, { bg: string; glyph: string; ink: string }> = {
  Snapchat: { bg: "#fffc00", glyph: "S", ink: "#111111" }, // sg-literal: Snapchat's own brand colours
  Pinterest: { bg: "#e60023", glyph: "P", ink: "#f3f5f7" }, // sg-literal: Pinterest's own brand colours
};

function logoOf(platform: Platform): keyof typeof LOGO_RATIO | null {
  if (platform.startsWith("Meta") || platform.startsWith("Facebook") || platform.startsWith("Instagram")) return "meta";
  if (platform.startsWith("YouTube")) return "youtube";
  if (platform === "TikTok") return "tiktok";
  return null;
}

export function PlatformTile({ platform, size = 19 }: { platform: Platform; size?: number }) {
  const logo = logoOf(platform);
  const box = size * 0.66;
  const ratio = logo ? LOGO_RATIO[logo] : 1;
  const legacy = logo ? null : (LEGACY[platform] ?? { bg: "var(--sg-track)", glyph: platform.slice(0, 1), ink: "var(--ws-ink)" });
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flex: "none",
        display: "inline-grid",
        placeItems: "center",
        borderRadius: size <= 17 ? 4 : 5,
        background: legacy ? legacy.bg : "var(--sg-surface-inverse)",
        color: legacy?.ink,
        boxShadow: legacy ? undefined : "inset 0 0 0 1px var(--sg-line-control)",
        fontSize: size <= 17 ? 13 : 10,
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small static SVG; next/image adds nothing here
        <img src={`${LOGO_DIR}/${logo}.svg`} alt="" style={{ width: ratio >= 1 ? box : box * ratio, height: ratio >= 1 ? box / ratio : box, display: "block" }} />
      ) : (
        legacy?.glyph
      )}
    </span>
  );
}
