import type { CSSProperties } from "react";

// Where to put a sidebar menu so it is never clipped by the sidebar's scroll area: beside the trigger when the sidebar is the
// narrow rail, below it when the sidebar is full width. Worked out from the trigger's position at the moment it opens.
export function menuPosition(trigger: HTMLElement | null, direction: "down" | "up" = "down"): CSSProperties {
  if (!trigger) return {};
  const r = trigger.getBoundingClientRect();
  const rail = r.width < 120;
  const margin = 8;
  // Anchored to the bottom of the screen (the profile row), the menu opens upwards.
  if (direction === "up") return rail ? { left: r.right + margin, bottom: Math.max(margin, window.innerHeight - r.bottom), width: 260 } : { left: r.left, bottom: window.innerHeight - r.top + 6, width: Math.max(r.width, 220) };
  const top = rail ? Math.max(margin, Math.min(r.top, window.innerHeight - 320)) : r.bottom + 6;
  return rail ? { left: r.right + margin, top, width: 260 } : { left: r.left, top, width: Math.max(r.width, 220) };
}
