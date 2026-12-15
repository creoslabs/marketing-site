// Sentence-safe text: every client-facing paragraph, summary and instruction ends where a sentence ends. Pure.
//
// The model's text is bounded so a runaway answer cannot fill a page, but never by cutting characters: a bound keeps whole sentences.
// Text stored before this (cut mid-word at a character count, for example "…support a purchase d") is repaired when it is read:
// the unfinished last sentence is dropped, and when nothing finished is left the caller supplies a fallback built from the findings.

const TERMINAL = /[.!?…]["'’”)\]]*$/;
const SPLIT = /(?<=[.!?…]["'’”)\]]*)\s+(?=["'‘“(]?[A-Z0-9])/;

export function sentencesOf(text: string): string[] {
  return text.replace(/\s+/g, " ").trim().split(SPLIT).filter(Boolean);
}

export function isFinished(text: string): boolean {
  return TERMINAL.test(text.trim());
}

// Whole sentences up to `max` characters. A first sentence longer than the bound is kept whole up to twice the bound; beyond that it is
// closed at its last clause boundary (never mid-word) and given a full stop.
export function boundText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const t = v.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const parts = sentencesOf(t);
  let out = "";
  for (const s of parts) {
    if ((out ? out.length + 1 : 0) + s.length > max) break;
    out = out ? `${out} ${s}` : s;
  }
  if (out) return out;
  const first = parts[0] ?? t;
  if (first.length <= max * 2) return first;
  const cut = first.slice(0, max);
  const clause = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf("; "), cut.lastIndexOf(" – "), cut.lastIndexOf(" — "), cut.lastIndexOf(": "));
  const base = clause > max * 0.5 ? cut.slice(0, clause) : cut.slice(0, Math.max(0, cut.lastIndexOf(" ")));
  return `${base.replace(/[\s,;:–—-]+$/, "")}.`;
}

// Text as stored, with an unfinished last sentence removed. Null when no finished sentence remains (the caller falls back).
export function finishedText(text: string | null | undefined): string | null {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (isFinished(t)) return t;
  const parts = sentencesOf(t);
  parts.pop();
  const out = parts.join(" ").trim();
  return out && isFinished(out) ? out : null;
}

// Finished text, or the fallback when the stored text has no finished sentence.
export function finishedOr(text: string | null | undefined, fallback: string): string {
  return finishedText(text) ?? fallback;
}

// Verbatim text and labels: cut at a word boundary, nothing added (a quotation is never given punctuation it did not have).
export function boundWords(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  const t = v.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.5 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:–—-]+$/, "");
}

const TRAILING_CONNECTIVE = /\s+(?:and|or|but|with|without|to|the|a|an|of|for|in|on|at|by|that|which|while|so|as|just|only|than|from|into|its|their|this|these)$/i;

// Stored text that was cut mid-sentence, made into a finished sentence without inventing words: the finished sentences when there are
// any; otherwise the fragment closed at its last clause (the possibly broken last word dropped, a dangling connective removed).
export function repairedText(text: string | null | undefined): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t || isFinished(t)) return t;
  const done = finishedText(t);
  if (done) return done;
  const words = t.split(" ");
  if (words.length > 3) words.pop();
  let base = words.join(" ");
  const clause = Math.max(base.lastIndexOf(", "), base.lastIndexOf("; "), base.lastIndexOf(" – "), base.lastIndexOf(" — "));
  if (clause > base.length * 0.5) base = base.slice(0, clause);
  for (let i = 0; i < 3 && TRAILING_CONNECTIVE.test(base); i++) base = base.replace(TRAILING_CONNECTIVE, "");
  return `${base.replace(/[\s,;:–—-]+$/, "")}.`;
}
