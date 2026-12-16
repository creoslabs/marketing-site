// Sentence-safe text: every client-facing paragraph, summary and instruction ends where a sentence ends. Pure.
//
// The model's text is bounded so a runaway answer cannot fill a page, but never by cutting characters: a bound keeps whole sentences.
// Text stored before this (cut mid-word at a character count, for example "…support a purchase d") is repaired when it is read:
// the unfinished last sentence is dropped, and when nothing finished is left the caller supplies a fallback built from the findings.

const TERMINAL = /[.!?…]["'’”)\]]*$/;
const SPLIT = /(?<=[.!?…]["'’”)\]]*)\s+(?=["'‘“(]?[A-Z0-9])/;

// A full stop inside an abbreviation ("e.g. 'Results may vary'", "Dr. Smith") does not end a sentence.
const ABBREVIATION = /\b(e\.g|i\.e|etc|vs|approx|incl|cf|Dr|Mr|Mrs|Ms|St|No|Fig|Inc|Ltd|Co)\./g;
const HELD = "\u2024";
// Punctuation inside a quotation (“*Based on a 2025 survey. Results may vary.”) never ends the sentence around it: a quoted disclaimer
// split there left "The disclaimer “*Based on … Implants." with its quotation unclosed (PDF priority step, audit 2026-12-16).
const QUOTE_HOLD: Record<string, string> = { ".": "\uE001", "!": "\uE002", "?": "\uE003" };
const QUOTE_RESTORE: Record<string, string> = { "\uE001": ".", "\uE002": "!", "\uE003": "?" };
export function sentencesOf(text: string): string[] {
  const held = text
    .replace(/\s+/g, " ")
    .trim()
    .replace(ABBREVIATION, (m) => m.replace(/\./g, HELD))
    .replace(/“[^”]{0,600}”/g, (q) => q.replace(/[.!?]/g, (c) => QUOTE_HOLD[c]));
  return held
    .split(SPLIT)
    .filter(Boolean)
    .map((p) => p.replace(new RegExp(HELD, "g"), ".").replace(/[\uE001-\uE003]/g, (c) => QUOTE_RESTORE[c]));
}

// A sentence never ends on "e.g." or "Dr." (an abbreviation's full stop), nor inside an open bracket.
const ENDS_ON_ABBREVIATION = /\b(?:e\.g|i\.e|vs|approx|incl|cf|Dr|Mr|Mrs|Ms|St|No|Fig)\.["'’”)\]]*$/;
const unclosed = (t: string) => (t.match(/\(/g) ?? []).length > (t.match(/\)/g) ?? []).length;
export function isFinished(text: string): boolean {
  const t = text.trim();
  return TERMINAL.test(t) && !ENDS_ON_ABBREVIATION.test(t) && !unclosed(t);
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
// Moment references left behind in stored text by earlier versions: "( (at 0:57), (at 1:00))", "(- (at 0:23))", "at S5", "S2/S3",
// "0:60". Each is rewritten as a plain moment, or removed when it named only an internal segment id.
export function tidyRefs(text: string): string {
  let s = text;
  // "(at 0:57)" inside another bracket loses its own brackets.
  for (let i = 0; i < 6; i++) {
    let depth = 0;
    let out = "";
    let changed = false;
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (c === "(" && depth >= 1 && /^\(at \d{1,2}:\d{2}\)/.test(s.slice(j))) {
        const end = s.indexOf(")", j);
        out += s.slice(j + 1, end);
        j = end;
        changed = true;
        continue;
      }
      if (c === "(") depth++;
      if (c === ")") depth = Math.max(0, depth - 1);
      out += c;
    }
    s = out;
    if (!changed) break;
  }
  s = s
    .replace(/\(at (\d{1,2}:\d{2})\)\s*[-–]\s*\(at (\d{1,2}:\d{2})\)/g, "$1 to $2")
    .replace(/\b(at|from|by|until|around)\s+\(at (\d{1,2}:\d{2})\)/gi, "$1 $2")
    .replace(/\bat\s+at\b/gi, "at")
    // "at 0:13 (at 0:17) (at 0:20)": one list of moments.
    .replace(/(\d{1,2}:\d{2})\)?\s*\(at (\d{1,2}:\d{2})\)/g, "$1, $2")
    .replace(/(\d{1,2}:\d{2})\)?\s*\(at (\d{1,2}:\d{2})\)/g, "$1, $2")
    .replace(/\(\s*[-–,]?\s*(?=at \d)/g, "(")
    .replace(/\(at (\d{1,2}:\d{2})\s*[-–]\s*(?:at )?(\d{1,2}:\d{2})\)/g, "($1 to $2)")
    .replace(/\bat (\d{1,2}:\d{2})((?:,\s*at \d{1,2}:\d{2})+)/g, (_m, first: string, rest: string) => {
      const times = [...new Set([first, ...(rest.match(/\d{1,2}:\d{2}/g) ?? [])])];
      return `at ${times.length === 1 ? times[0] : `${times.slice(0, -1).join(", ")} and ${times[times.length - 1]}`}`;
    })
    // Transcript segment ids ("S5", "S13-S17") are resolved to moments where the transcript is known (rec-refine.ts
    // resolveSegmentRefs), not deleted here: this repair runs before the transcript is at hand.
    // A moment whose id was removed leaves "at" with nothing after it ("the closing comment at arrives sooner").
    .replace(/\s+(?:at|from)\s+(?=(?:arrives?|appears?|lands?|is|are|was|comes?|plays?|starts?|ends?)\b)/gi, " ")
    // "0:19.3" is "0:19": moments are given to the second the sampling supports.
    .replace(/\b(\d{1,2}:\d{2})\.\d+\b/g, "$1")
    // A moment named twice in a row ("until 0:06 at 0:06", "at 0:23 (at 0:23)") is named once.
    .replace(/\b(\d{1,2}:\d{2})(\s+at\s+|\s*\((?:at\s+)?)\1\)?/g, "$1")
    // "0:60" is "1:00".
    .replace(/\b(\d{1,2}):([6-9]\d)\b/g, (_m, mm: string, ss: string) => `${Number(mm) + 1}:${String(Number(ss) - 60).padStart(2, "0")}`)
    .replace(/\(\s*\)/g, "")
    // Generation artefacts: markdown emphasis or code marks, a heading mark, doubled punctuation (never an intended ellipsis).
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_m, a?: string, b?: string) => a ?? b ?? "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/, "")
    .replace(/([,;:])\s*(?=[.!?])/g, "")
    .replace(/([,;:!?])\1+/g, "$1")
    .replace(/(?<!\.)\.\.(?!\.)/g, ".")
    .replace(/\s+([,.;:)])/g, "$1")
    .replace(/\s{2,}/g, " ");
  return sampledAbsence(s.trim());
}

// Sampled frames and a transcript can show that something was not seen; they cannot show it is never there. "Appears anywhere in the
// creative" and "never appears" are said as what the evidence covers.
export function sampledAbsence(text: string): string {
  return text
    .replace(/\b(appears?|is shown|is visible|is present|is mentioned|is said|is heard)\s+anywhere in the (?:creative|video|ad|advert|asset)\b/gi, "was found in the sampled frames or transcript")
    .replace(/\b(?:are|were) (?:present|shown|visible|used)\s+anywhere in the (?:creative|video|ad|advert|asset)\b/gi, "were found in the sampled frames or transcript")
    .replace(/\bnever (?:appears|is shown|is visible|is mentioned|shows up)\b/gi, "was not found in the sampled frames or transcript")
    .replace(/\bat no point (?:in the (?:creative|video|ad) )?(?:does|is) /gi, "in none of the sampled frames or transcript does ");
}

// The lengths stored text was once cut at (v3/judgements.ts and evidence.ts before sentence-safe bounds). Text this long that does not
// finish was cut; shorter text that only lacks its full stop is complete and is given one.
const CUT_LENGTHS = [160, 200, 240, 300, 400, 500];
// A quotation as a reader sees it: whole when it fits, otherwise shortened at a word boundary with an ellipsis, never cut mid-word.
// The one place a quoted on-screen line, disclaimer or caption is shortened (v3/evidence.ts, v3/view.ts, the PDF).
export function quoteText(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = Math.max(cut.lastIndexOf(" "), cut.lastIndexOf(","), cut.lastIndexOf(";"));
  const head = (at > max * 0.5 ? cut.slice(0, at) : cut.slice(0, max)).replace(/[\s,;:–—-]+$/, "").replace(/\s+(?:and|or|of|the|a|an|to|by|for|with|in|on|at)$/i, "");
  return `${head}…`;
}

// Quotations cut short when they were recorded ("“*Based on a 2025 survey of 2,000 America”") are completed from the full text the
// analysis recorded for the same line, never guessed: a quotation is completed only when exactly one recorded text begins with it.
// One that matches nothing recorded is left as it is.
export function completeQuotes(text: string, sources: string[]): string {
  if (!text || !sources.length) return text;
  const norm = (x: string) => x.replace(/\s+/g, " ").trim();
  const recorded = [...new Set(sources.map(norm).filter((x) => x.length > 0))];
  return text.replace(/“([^”]{6,})”/g, (whole, inner: string) => {
    const q = norm(inner);
    if (recorded.includes(q)) return whole;
    const longer = [...new Set(recorded.filter((r) => r.length > q.length && r.toLowerCase().startsWith(q.toLowerCase())))];
    return longer.length === 1 ? `“${quoteText(longer[0])}”` : whole;
  });
}

// The summary without an opening sentence that only repeats the heading above it ("Minor improvements recommended." under "Minor
// improvements recommended"). Compared ignoring case and punctuation; anything more than the heading is kept.
export function withoutLeadingSentence(text: string, heading: string | null | undefined): string {
  if (!text || !heading) return text;
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const [first, ...rest] = sentencesOf(text);
  return first && norm(first) === norm(heading) && rest.length > 0 ? rest.join(" ") : text;
}

export function repairedText(text: string | null | undefined): string {
  const t = tidyRefs((text ?? "").replace(/\s+/g, " ").trim());
  if (!t || isFinished(t)) return t;
  // Stored text cut inside a bracketed example ("...the disclaimer line (e.g.") loses the open bracket and what followed it.
  if (unclosed(t) || ENDS_ON_ABBREVIATION.test(t)) {
    const open = t.lastIndexOf("(");
    let head = (open > 0 ? t.slice(0, open) : t.replace(/\s*\b(?:e\.g|i\.e)\.?\s*$/i, "")).replace(/[\s,;:–—-]+$/, "");
    for (let i = 0; i < 3 && TRAILING_CONNECTIVE.test(head); i++) head = head.replace(TRAILING_CONNECTIVE, "").replace(/[\s,;:–—-]+$/, "");
    return head ? `${head.replace(/[.]+$/, "")}.` : "";
  }
  const wasCut = CUT_LENGTHS.some((c) => t.length >= c - 3 && t.length <= c);
  if (!wasCut && !TRAILING_CONNECTIVE.test(t)) return `${t.replace(/[\s,;:–—-]+$/, "")}.`;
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
