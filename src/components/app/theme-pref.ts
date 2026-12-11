// The cookie that remembers the Signal theme. In its own module so server code can read it (a constant exported from a client component
// is not a string on the server). Dark is the default; the cookie only ever holds "light" or "dark".
export const THEME_COOKIE = "signal-theme";
export type SignalTheme = "dark" | "light";
export const parseTheme = (value: string | undefined): SignalTheme => (value === "light" ? "light" : "dark");
