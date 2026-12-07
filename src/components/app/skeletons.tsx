import type { CSSProperties, ReactNode } from "react";
import { AppMain } from "./ui";

// Building blocks for route-level loading screens. Each page's loading.tsx
// composes these into the rough shape of the page it stands in for, so the
// layout doesn't jump when the real content arrives.

export function Skeleton({ style }: { style?: CSSProperties }) {
  return <div className="ws-skeleton" style={{ borderRadius: "var(--ws-radius-sm)", ...style }} aria-hidden="true" />;
}

// The eyebrow + big title + subtitle that every page opens with.
export function PageHeadSkeleton({ subWidth = 360 }: { subWidth?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <Skeleton style={{ width: 120, height: 14 }} />
      <Skeleton style={{ width: 460, maxWidth: "100%", height: 52 }} />
      <Skeleton style={{ width: subWidth, maxWidth: "100%", height: 16 }} />
    </div>
  );
}

export function StatsRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} style={{ flex: "1 1 160px", height: 88, borderRadius: "var(--ws-radius)" }} />
      ))}
    </div>
  );
}

// A toolbar strip of filter/sort controls.
export function ToolbarSkeleton() {
  return <Skeleton style={{ height: 52, borderRadius: "var(--ws-radius)" }} />;
}

export function CardGridSkeleton({ count = 8, height = 300, minWidth = 240 }: { count?: number; height?: number; minWidth?: number }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}px, 1fr))`, gap: 18 }}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} style={{ height, borderRadius: "var(--ws-radius)" }} />
      ))}
    </div>
  );
}

export function RowListSkeleton({ rows = 6, height = 64, gap = 10 }: { rows?: number; height?: number; gap?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} style={{ height, borderRadius: "var(--ws-radius)" }} />
      ))}
    </div>
  );
}

// Label/value rows grouped into sections, as on the settings-style pages.
export function SettingsSkeleton({ sections = 3, rows = 3 }: { sections?: number; rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      {Array.from({ length: sections }, (_, s) => (
        <div key={s} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Skeleton style={{ width: 120, height: 14 }} />
          <Skeleton style={{ width: 320, maxWidth: "100%", height: 14 }} />
          <Skeleton style={{ height: rows * 52, borderRadius: "var(--ws-radius)" }} />
        </div>
      ))}
    </div>
  );
}

// Standard wrapper so each loading.tsx is only the part that differs.
export function LoadingPage({ children, subWidth }: { children?: ReactNode; subWidth?: number }) {
  return (
    <AppMain>
      <PageHeadSkeleton subWidth={subWidth} />
      {children}
    </AppMain>
  );
}
