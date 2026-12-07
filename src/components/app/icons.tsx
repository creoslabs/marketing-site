import type { CSSProperties } from "react";

// Line icons used across the app chrome and buttons. 24px grid, 2px round
// stroke, drawn in currentColor so they follow the surrounding text.
const PATHS = {
  plus: "M12 5v14M5 12h14",
  refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5",
  upload: "M12 19V5M6 11l6-6 6 6",
  download: "M12 5v11M7 11l5 5 5-5M5 20h14",
  chevronDown: "M7 10l5 5 5-5",
  chevronLeft: "M15 6l-6 6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6L6 18",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  external: "M7 17L17 7M8 7h9v9",
  check: "M5 12l5 5 9-10",
  search: "M20 20l-4.5-4.5",
  // Status marks: a tick, a triangle, a cross, a dash and a question mark read
  // differently in shape as well as colour.
  alert: "M12 4l9 16H3zM12 10v4M12 17v.01",
  cross: "M6 6l12 12M18 6L6 18",
  dash: "M6 12h12",
  help: "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17v.01",
  // File and layout marks
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5v.01",
  video: "M4 6h11v12H4zM15 10l5-3v10l-5-3",
  file: "M7 3h7l5 5v13H7zM14 3v5h5",
  folder: "M3 6h6l2 2h10v11H3z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M8 6h12M8 12h12M8 18h12M4 6v.01M4 12v.01M4 18v.01",
  filter: "M4 5h16l-6 8v6l-4-2v-4z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 4-6 8-6s8 2 8 6",
  layers: "M12 4l9 5-9 5-9-5zM3 14l9 5 9-5",
  copy: "M8 8h11v12H8zM5 16V4h11",
  // Navigation
  home: "M4 11l8-7 8 7v9H4zM10 20v-6h4v6",
  chart: "M5 20V11M12 20V4M19 20v-6",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M7 14v6",
  card: "M3 6h18v12H3zM3 10h18M7 15h3",
  users: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 15c2 .6 3 2.2 3 5",
  logout: "M10 5H5v14h5M15 8l4 4-4 4M19 12H9",
  panel: "M4 5h16v14H4zM9 5v14",
} as const;

export type IconName = keyof typeof PATHS | "bell" | "searchGlass";

export function Icon({ name, size = 15, style, className }: { name: IconName; size?: number; style?: CSSProperties; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={{ flex: "none", ...style }}
    >
      {name === "bell" ? (
        <>
          <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </>
      ) : name === "searchGlass" ? (
        <>
          <circle cx="11" cy="11" r="6" />
          <path d={PATHS.search} />
        </>
      ) : (
        <path d={PATHS[name]} />
      )}
    </svg>
  );
}
