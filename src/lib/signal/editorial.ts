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
    // Straight quotations too ("…" and '…', an apostrophe inside one included): a quoted disclaimer split at its own full stop lost its
    // first half to a claim filter and left "T&Cs apply only at hismileteeth.com' so it is…" (SIG-031, 17 Dec).
    .replace(/“[^”]{0,600}”|"[^"]{1,600}"|(?<![\w])'(?:[^']|'(?=[A-Za-z])){1,600}?'(?![A-Za-z])/g, (q) => q.replace(/[.!?]/g, (c) => QUOTE_HOLD[c]));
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
  // A clause boundary inside brackets or a quotation is not one: cutting there left "(F@35, F@41" open (SIG-031, 17 Dec).
  const masked = maskedSpans(cut);
  const clause = Math.max(masked.lastIndexOf(", "), masked.lastIndexOf("; "), masked.lastIndexOf(" – "), masked.lastIndexOf(" — "), masked.lastIndexOf(": "));
  const base = clause > max * 0.5 ? cut.slice(0, clause) : cut.slice(0, Math.max(0, masked.lastIndexOf(" ")));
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
    // "xylitol at 0:43 at 0:54": two moments named one after the other are a list.
    .replace(/\bat (\d{1,2}:\d{2}) at (\d{1,2}:\d{2})\b/g, (_m, a: string, b: string) => (a === b ? `at ${a}` : `at ${a} and ${b}`))
    // "0:19.3" is "0:19": moments are given to the second the sampling supports.
    .replace(/\b(\d{1,2}:\d{2})\.\d+\b/g, "$1")
    // "0:13-18s" and "0:25-28s" (a range whose end lost its minutes) are "0:13–0:18": both ends are written as moments.
    .replace(/\b(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2})s\b/g, (m, mm: string, a: string, b: string) => (Number(b) > Number(a) && Number(b) < 60 ? `${mm}:${a}–${mm}:${b}` : m))
    // A moment Signal measured, written in seconds ("said at 36.0s (transcript)"), is written as a moment ("first said at 0:36").
    .replace(/\bsaid at (\d{1,4})(?:\.\d+)?s \(transcript\)/g, (_m, sec: string) => `first said at ${Math.floor(Number(sec) / 60)}:${String(Number(sec) % 60).padStart(2, "0")} (transcript)`)
    // "Meta Stories's window is 3s." (Signal's own template) is "the Meta Stories opening window is 3 seconds."
    .replace(/;\s*([A-Z][\w&]*(?: [A-Z][\w&]*){0,3})'s window is (\d+)s\./g, "; the $1 opening window is $2 seconds.")
    // A full stop inside brackets before a lower-case word ("(colour correction. oxidation)") is a list, not two sentences.
    .replace(/\(([^()]*?)\b([a-z]{3,})\. (?=[a-z])([^()]*)\)/g, (m, before: string, word: string, after: string) => (/^(?:etc|approx|incl|vs)$/i.test(word) ? m : `(${before}${word}, ${after})`))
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
  return sampledAbsence(withoutDanglingEnds(s.trim()));
}

// ---------------------------------------------------------------------
// Editorial validation (SIG-005). One detector for every piece of analytical text a customer reads, and the deterministic repairs Signal
// may make to its own writing. Quotations are never changed: a customer's or creative's words are checked only for being closed.
// ---------------------------------------------------------------------

// Words that cannot end a sentence in Signal's writing: they introduce something that is missing ("…against the background, per.",
// "…such as.", "…than."). Closed word classes, not a list of known bad sentences. A stranded preposition that English allows at the
// end ("what it is made of.", "the line it opens with.") is not here.
const DANGLING_END = /(?:,\s*|\s+)(?:per|via|see|cf\.?|e\.g\.?|i\.e\.?|such as|including|namely|versus|vs\.?|than|the|a|an|and|or|but|plus|whereas|whose|its|their|our|your|every|each)(?=[.!?]["'’”)\]]*(?:\s|$))/gi;
// Quoted spans are set aside while Signal's own words are repaired, then put back exactly as they were.
function outsideQuotes(text: string, fn: (t: string) => string): string {
  const held: string[] = [];
  const masked = text.replace(/“[^”]*”|"[^"]*"|(?<![\w])'[^']{2,}?'(?![\w])/g, (q) => `\uE100${held.push(q) - 1}\uE101`);
  return fn(masked).replace(/\uE100(\d+)\uE101/g, (_m, i: string) => held[Number(i)]);
}
export function withoutDanglingEnds(text: string): string {
  return outsideQuotes(text, (t) => {
    let out = t;
    for (let i = 0; i < 3; i++) out = out.replace(DANGLING_END, "");
    return out;
  });
}

export type EditorialProblem =
  | "unfinished"
  | "dangling_end"
  | "empty_quote"
  | "unbalanced_quote"
  | "unbalanced_bracket"
  | "duplicate_word"
  | "placeholder"
  | "internal_id"
  | "broken_time"
  | "stray_period"
  | "cut_word";

// Doubled words that English uses on purpose ("had had", "that that") are not errors.
const LEGIT_DOUBLE = new Set(["had", "that", "is", "do", "very", "so", "no", "bye", "ha", "go", "knock", "really", "far", "more", "again"]);
// A sentence that stops on an infinitive's "to" ("making the difference easier to.", "so viewers are able to."): the verb is missing.
// A preposition English allows at the end ("the line it points to.") follows a noun or verb, not an adjective or a verb that takes an
// infinitive.
const UNFINISHED_TO = /\b(?:[a-z]+(?:er|ble)|easy|hard|clear|ready|likely|enough|need|needs|want|wants|try|tries|aim|aims|how|what|where|order|so as|have|has|had|going|able|unable|meant|designed|used)\s+to(?:\s*\([^)]*\))?\s*[.!?]["'’”)]*(?:\s|$)/i;
export function sentenceProblems(text: string, opts: { sentence?: boolean } = { sentence: true }): EditorialProblem[] {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  const out = new Set<EditorialProblem>();
  if (UNFINISHED_TO.test(t)) out.add("unfinished");
  const plain = t.replace(/“[^”]*”|"[^"]*"/g, "“q”");
  if (opts.sentence !== false && !isFinished(t)) out.add("unfinished");
  if (withoutDanglingEnds(t) !== t) out.add("dangling_end");
  if (/“\s*”|""|''|‘\s*’|\(\s*\)|\[\s*\]/.test(t)) out.add("empty_quote");
  if ((t.match(/“/g) ?? []).length !== (t.match(/”/g) ?? []).length || (t.match(/"/g) ?? []).length % 2 === 1) out.add("unbalanced_quote");
  if ((t.match(/\(/g) ?? []).length !== (t.match(/\)/g) ?? []).length || (t.match(/\[/g) ?? []).length !== (t.match(/\]/g) ?? []).length) out.add("unbalanced_bracket");
  for (const m of plain.toLowerCase().matchAll(/\b([a-z]+)\s+\1\b/g)) if (!LEGIT_DOUBLE.has(m[1])) out.add("duplicate_word");
  if (/\{\{|\}\}|\$\{|<%|%>|\bundefined\b|\bNaN\b|\[object Object\]|\bnull\b(?![- ]?(?:hypothes|result))|\bTODO\b|\bXX+\b|\[(?:placeholder|insert[^\]]*|brand|product|name)\]/i.test(plain)) out.add("placeholder");
  if (/(?<![\w@#])(?:F@\d+|T@\d+#\d+|M:[A-Za-z]+|X:[a-z]+)(?![\w@#])|\bv3-(?:m-)?[a-z_]+|\b[a-z]+_[a-z_]+\b(?=[^“”]*$)/.test(plain)) out.add("internal_id");
  if (/\b\d{1,2}:\d(?!\d)|\b\d{1,2}:[6-9]\d\b|\b\d{1,2}:\d{2}\.\d|\b\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}s\b|\b\d+\.\ds \(transcript\)|(?:^|\s)(?:at|from|until|(?<!\bin )between)\s*(?=[,.;)]|$)/.test(plain)) out.add("broken_time");
  if (/\([^()]*\b(?!(?:etc|approx|incl|vs)\.)[a-z]{3,}\. [a-z][^()]*\)/.test(plain)) out.add("stray_period");
  if (/\b[a-z]{2,}-(?=[.,;]|$)/.test(plain)) out.add("cut_word");
  return [...out];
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

// The last line of defence for Signal's own sentences (SIG-031): a sentence that still reads unfinished after every repair loses only
// its last clause (after the last comma outside a quotation), and only when what remains is itself a whole sentence. Quotations are
// never altered. Returns whether anything was repaired, so it can be counted.
export function withoutDamagedClauses(text: string): { text: string; repaired: boolean } {
  if (!text) return { text, repaired: false };
  let repaired = false;
  const out = sentencesOf(text).map((s) => {
    const problems = sentenceProblems(s);
    if (!problems.some((p) => p === "unfinished" || p === "dangling_end" || p === "cut_word")) return s;
    const masked = s.replace(/“[^”]*”|"[^"]*"|(?<![\w])'(?:[^']|'(?=[A-Za-z]))+?'(?![A-Za-z])/g, (q) => "\uE300".repeat(q.length));
    const k = masked.lastIndexOf(", ");
    if (k <= 0) return s;
    const kept = `${s.slice(0, k).replace(/[,;:\s]+$/, "")}.`;
    if (sentenceProblems(kept).length > 0 || kept.split(/\s+/).length < 4) return s;
    repaired = true;
    return kept;
  });
  return { text: out.join(" "), repaired };
}

// The text with bracketed asides and quotations (including one left open at the end) replaced by placeholders of the same length, so a
// search for a clause boundary never lands inside one.
export function maskedSpans(t: string): string {
  let out = t.replace(/“[^”]*(?:”|$)|"[^"]*(?:"|$)|(?<![\w])'(?:[^']|'(?=[A-Za-z]))*?(?:'(?![A-Za-z])|$)/g, (q) => "\uE300".repeat(q.length));
  for (let i = 0; i < 3; i++) out = out.replace(/\([^()]*(?:\)|$)/g, (q) => "\uE300".repeat(q.length));
  return out;
}

// Reference lists Signal wrote and an earlier cut left open ("(at 0:35, 0:41, 0:45." or "(at 0:00, 0:26 (at 0:38, 0:44."): the missing
// bracket is added and two touching lists become one. Words are never changed; only a list of moments is closed.
export function withClosedReferences(text: string): { text: string; repaired: boolean } {
  if (!text || !/\(at \d/.test(text)) return { text, repaired: false };
  const LIST = String.raw`\(at \d{1,2}:\d{2}(?:[–-]\d{1,2}:\d{2})?(?:, \d{1,2}:\d{2}(?:[–-]\d{1,2}:\d{2})?)*`;
  let out = text.replace(new RegExp(`(${LIST})(?!\\)|, \\d|[–-]\\d|\\d)`, "g"), "$1)");
  out = out.replace(/\(at ([^()]+)\) \(at ([^()]+)\)/g, "(at $1, $2)");
  return { text: out, repaired: out !== text };
}

// Moment lists an earlier reference rewrite broke ("(at 0:49),)", "(at 0:01, 0:02) and 0:03,)", "(at 0:47) 'strength')"), and a
// quotation whose opening an earlier cut removed ("T&Cs apply only at example.com') is listed …"). Words are never changed: brackets
// and quotation marks go back where the text shows they belong. Production, 17 Dec (stored text, present before the sprint).
const CLOCK = String.raw`\d{1,2}:\d{2}(?:[–-]\d{1,2}:\d{2})?`;
const QUOTED = String.raw`(?:'[^']*'|‘[^’]*’|“[^”]*”|"[^"]*")`;
export function withRepairedMoments(text: string): { text: string; repaired: boolean } {
  if (!text || !/\)/.test(text)) return { text, repaired: false };
  let out = text
    // A separator and a close left after the list had closed: "(at 0:49),)".
    .replace(/\(at ([^()]+?)\)\s*[,;]\s*\)/g, "(at $1)")
    // The list closed before its last moment: "(at 0:01, 0:02) and 0:03,)".
    .replace(new RegExp(String.raw`\(at ([^()]+?)\),?\s+and\s+(${CLOCK})\s*[,;]?\s*\)`, "g"), "(at $1 and $2)")
    // The list closed before the text it names: "(at 0:47) 'strength')".
    .replace(new RegExp(String.raw`\(at ([^()]+?)\)\s*[:,]?\s*(${QUOTED})\s*\)`, "g"), "(at $1, $2)")
    // A separator before the close: "(at 0:10, 0:12,)".
    .replace(/\(at ([^()]+?)\s*[,;]\s*\)/g, "(at $1)");
  // A quotation's tail at the very start, its opening lost: the quotation is closed again and named as text.
  const tail = out.match(/^([A-Z0-9][^'‘’“”"()]{2,200}?)['’]\)\s+(?=[a-z])/);
  if (tail) out = `The text '${tail[1]}' ${out.slice(tail[0].length)}`;
  return { text: out, repaired: out !== text };
}

// A full stop left in the middle of a sentence by an earlier removal ("…in one line. summarizing that the strips are $2.50 each"): a
// sentence Signal writes never starts in lower case, so the stop becomes a comma. Abbreviations ("e.g. a", "vs. the") and quotations
// are left alone. Production, 17 Dec (two edits, present before the sprint).
const ABBREV_BEFORE = /\b(?:e\.g|i\.e|vs|etc|approx|incl|cf|al|Dr|Mr|Mrs|Ms|St|No|Fig)$/i;
export function withJoinedFragments(text: string): { text: string; repaired: boolean } {
  if (!text || !/[a-z0-9)”’'"]\. [a-z]/.test(text)) return { text, repaired: false };
  const masked = maskedSpans(text);
  let out = "";
  let last = 0;
  for (const m of masked.matchAll(/([a-z0-9)”’'"\uE300])\. (?=[a-z])/g)) {
    const at = m.index! + 1;
    const before = text.slice(0, at);
    if (ABBREV_BEFORE.test(before)) continue;
    out += text.slice(last, at) + ",";
    last = at + 1;
  }
  out += text.slice(last);
  return { text: out, repaired: out !== text };
}
