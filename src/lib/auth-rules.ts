// Rules for passwords chosen on sign-up and reset. Length matters more than
// symbols, so that is what is checked; the upper bound keeps hashing cheap.
export const MIN_PASSWORD = 10;
export const MAX_PASSWORD = 128;

export function validatePassword(value: unknown): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: false, error: "Choose a password." };
  if (value.length < MIN_PASSWORD) return { ok: false, error: `Use at least ${MIN_PASSWORD} characters.` };
  if (value.length > MAX_PASSWORD) return { ok: false, error: `Use no more than ${MAX_PASSWORD} characters.` };
  if (/^\s+$|^(.)\1+$/.test(value)) return { ok: false, error: "Choose a less guessable password." };
  return { ok: true, password: value };
}
