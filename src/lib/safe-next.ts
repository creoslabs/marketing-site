// Where to send someone after signing in, taken from ?next=. Only a path on this
// site is accepted: anything that could leave it ("//evil.com", "/\evil.com",
// "https://…", a path with a newline) is ignored. Without this, a crafted login
// link could bounce a freshly signed-in person to a look-alike page.
export function safeNext(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (/[\r\n\t]/.test(value)) return null;
  return value;
}
