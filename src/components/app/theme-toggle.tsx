"use client";

import { useSyncExternalStore } from "react";
import styles from "./app.module.css";
import { THEME_COOKIE, type SignalTheme } from "./theme-pref";

// The header's sun / moon control (Figma: Overview header, "Appearance"). The theme lives on the nearest `.ws-signal` root as
// data-theme, which the server sets from the cookie, so every token flips at once and there is no flash on load. This control reads and
// writes that one attribute; nothing else holds the theme.
const root = () => (typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".ws-signal"));
const read = (): SignalTheme => (root()?.dataset.theme === "light" ? "light" : "dark");
function subscribe(onChange: () => void) {
  const el = root();
  if (!el) return () => {};
  const mo = new MutationObserver(onChange);
  mo.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, read, () => "dark" as SignalTheme);

  function choose(next: SignalTheme) {
    const el = root();
    if (el) el.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <div className={styles.themeToggle} role="group" aria-label="Appearance">
      {(["light", "dark"] as const).map((t) => (
        <button key={t} type="button" className={styles.themeBtn} aria-pressed={theme === t} aria-label={t === "light" ? "Light theme" : "Dark theme"} onClick={() => choose(t)}>
          {t === "light" ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          )}
        </button>
      ))}
    </div>
  );
}
