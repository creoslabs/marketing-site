// Display formatting for measurements. Pure and client-safe.

// A length of time as m:ss (or h:mm:ss past an hour). The old code printed
// "0:" followed by the whole number of seconds, so a 61-second video read as
// "0:61". Rounding happens once, before the split, so 59.6s becomes 1:00.
export function formatClock(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return "0:00";
  const whole = Math.round(totalSeconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export type Orientation = "portrait" | "landscape" | "square";

export function orientationOf(width: number, height: number): Orientation {
  const ratio = width / height;
  if (Math.abs(ratio - 1) < 0.02) return "square";
  return ratio < 1 ? "portrait" : "landscape";
}

// The common ratios, written width:height, so a portrait frame is "9:16" and
// its landscape counterpart "16:9". The two are never swapped for each other.
const NAMED_RATIOS: { w: number; h: number }[] = [
  { w: 9, h: 16 },
  { w: 4, h: 5 },
  { w: 2, h: 3 },
  { w: 3, h: 4 },
  { w: 1, h: 1 },
  { w: 5, h: 4 },
  { w: 4, h: 3 },
  { w: 3, h: 2 },
  { w: 16, h: 9 },
  { w: 191, h: 100 },
  { w: 21, h: 9 },
];

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function ratioLabel(width: number, height: number): string {
  if (!width || !height) return "unknown";
  const ratio = width / height;
  // 1.91:1 is the one landscape ratio people write in decimal.
  for (const r of NAMED_RATIOS) {
    if (Math.abs(ratio - r.w / r.h) / (r.w / r.h) < 0.015) return r.w === 191 ? "1.91:1" : `${r.w}:${r.h}`;
  }
  const g = gcd(width, height);
  const w = width / g;
  const h = height / g;
  // Reduced form is only readable when it's small; otherwise use a decimal.
  return w <= 30 && h <= 30 ? `${w}:${h}` : ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}

// "1080×1920 · 9:16 portrait"
export function dimensionsLabel(width: number, height: number): string {
  return `${width}×${height} · ${ratioLabel(width, height)} ${orientationOf(width, height)}`;
}
