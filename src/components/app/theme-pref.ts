// The cookie that remembers the Signal theme. In its own module so server code can read it (a constant exported from a client component
// is not a string on the server). Dark is the default; the cookie only ever holds "light" or "dark".
export const THEME_COOKIE = "signal-theme";
export type SignalTheme = "dark" | "light";
// Remembers the choice for a year, so the server renders the right theme on the next load.
export function rememberTheme(theme: SignalTheme) {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}
export const parseTheme = (value: string | undefined): SignalTheme => (value === "light" ? "light" : "dark");
// The saved choice, or undefined when the person never made one (so a public page can follow their system instead of defaulting to dark).
export const savedTheme = (value: string | undefined): SignalTheme | undefined => (value === "light" || value === "dark" ? value : undefined);
