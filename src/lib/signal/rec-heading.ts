// Recommendation headings, built as complete action statements (SIG-030).
//
// A heading is not a prefix of the instruction. The instruction is read into its parts: what to change (an imperative verb and the
// element it acts on, with the complement that verb needs), what to preserve (a "keep … as it is" constraint, never the heading), why
// it matters, where and when. The heading is built from the change alone, and only when every part of it is grammatically whole: an
// object that ends on a noun or a closed quotation, a direction for a verb that needs one ("Move … up"), a content phrase for a vague
// object ("Add a caption stating …"), a result clause for a verb that needs one ("Frame the shot so …"). Nothing is cut at a word or
// character count. The model may also give a heading of its own (assess-prompt.ts); it is used when it passes the same checks and its
// action is the instruction's.
//
// headingProblems is the grammar check every heading must pass immediately before it is shown (rec-refine.ts, live-data.ts). It works
// on word classes (closed classes of English: determiners, prepositions, conjunctions, auxiliaries, and the verbs that need a
// complement), not on a list of known bad headings.

export type HeadingProblem =
  | "empty"
  | "no_action"
  | "preserve_only"
  | "dangling_end"
  | "unbalanced_quote"
  | "unbalanced_bracket"
  | "stray_quote"
  | "open_slash"
  | "correlative"
  | "relative_incomplete"
  | "needs_direction"
  | "needs_complement"
  | "stacked_direction"
  | "duplicate_word"
  | "too_long"
  | "timestamp"
  | "pronoun_object"
  | "broken_phrase"
  | "long_quote";

// ---- Word classes ---------------------------------------------------------------------------------------------------------------

const ACTION = new Set(
  ("add show move cut trim shorten replace remove delete drop place put include insert introduce state say mention name display caption subtitle " +
    "increase enlarge raise lower reduce tighten speed slow hold extend lengthen split swap open start end close lead bring use reshoot re-edit " +
    "re-record film record frame crop zoom reframe clarify explain highlight emphasise emphasize repeat restate summarise summarize support back " +
    "cite label overlay superimpose burn sync align test try make give turn flip rotate centre center darken brighten boost simplify rewrite " +
    "reword rephrase cap limit finish follow pair combine merge separate break spread space pause linger reveal demonstrate compare set change " +
    "adjust fix correct update match tie connect link anchor lose pin angle position shift reposition nudge slide lift push pull relocate keep leave " +
    "retain preserve maintain stabilise stabilize steady sharpen crop declutter clear cover underline bold enlarge thicken widen narrow fade " +
    "insert intercut cutaway open shoot animate voice dub mute lower lift trim tease preview front-load frontload lead resolve answer qualify " +
    "attribute disclose source verify name identify specify quantify contrast define list number order reorder sequence group consolidate condense " +
    "streamline vary diversify localise localize translate personalise personalize target address acknowledge invite prompt direct guide encourage " +
    "end close conclude wrap recap clarify display deliver present show-case showcase feature spotlight foreground position stage light relight " +
    "colour color grade balance mix level duck raise lower tilt pan track dolly rack focus refocus crane orbit pivot whip walk spell call point play tone export render encode upload expand shrink re-record rerecord re-shoot recut re-cut re-edit refilm retime retake hold-out caption flash slot cue time").split(/\s+/)
);
const PRESERVE = new Set(["keep", "leave", "retain", "preserve", "maintain"]);
const PRESERVE_MARK = /\b(?:as (?:it is|they are|is|shown|worded|written|stated|now)|exactly|unchanged|intact|in full|verbatim|as[- ]is|untouched|word for word|in place)\b/i;
const DETERMINER = new Set(["the", "a", "an", "this", "that", "these", "those", "its", "their", "his", "her", "our", "your", "my", "each", "every", "any", "some", "all", "both", "either", "neither", "no", "another", "other", "such", "what", "which", "whose"]);
const PREPOSITION = new Set(["in", "on", "at", "to", "into", "onto", "from", "by", "with", "without", "for", "during", "before", "after", "until", "across", "through", "throughout", "between", "within", "around", "near", "over", "under", "above", "below", "beside", "behind", "alongside", "against", "toward", "towards", "via", "per", "like", "than", "of", "about", "among", "beyond", "upon", "past", "along", "inside", "outside", "underneath", "beneath", "atop"]);
const CONJUNCTION = new Set(["and", "or", "but", "nor", "yet", "plus"]);
const SUBORDINATOR = new Set(["so", "that", "which", "who", "whom", "while", "when", "where", "because", "since", "as", "if", "unless", "whereas", "although", "though", "once", "rather", "instead", "whether"]);
const AUXILIARY = new Set(["is", "are", "was", "were", "be", "been", "being", "am", "can", "could", "will", "would", "should", "may", "might", "must", "shall", "does", "do", "did", "has", "have", "had"]);
const DEGREE = new Set(["more", "less", "most", "least", "very", "too", "quite", "rather", "fairly", "slightly", "much", "far", "even", "just", "only", "also", "still", "already"]);
const DIRECTION = new Set(["up", "down", "higher", "lower", "earlier", "later", "forward", "forwards", "back", "backward", "upward", "upwards", "downward", "downwards", "left", "right", "inward", "inside", "away", "closer", "clear", "out", "sooner", "nearer", "further", "centre", "center"]);
const DIRECTION_VERB = new Set(["move", "shift", "place", "put", "bring", "reposition", "push", "pull", "slide", "nudge", "relocate", "lift"]);
// Where something is put, as complete as a direction ("on screen", "together", "side by side", "next to the box").
const LOCATIVE = /^(?:on[- ]screen|in (?:the )?frame|in view|together|side[- ]by[- ]side|next to|beside|alongside|near|on top|at the (?:top|bottom|start|end)|in the (?:first|last|opening|closing|top|bottom|centre|center)\b)/i;
// Verbs whose object alone does not say the edit ("Frame the shot", "Align the caption"): they need what follows.
const COMPLEMENT_VERB: Record<string, RegExp> = {
  frame: /^(?:so|to|with|around|on|tighter|wider|closer)\b/,
  align: /^(?:with|to)\b/,
  tie: /^(?:to|into)\b/,
  link: /^(?:to|with)\b/,
  connect: /^(?:to|with)\b/,
  match: /^(?:to|with)\b/,
  angle: /^(?:so|to|towards|toward)\b/,
  make: /^\S/,
  turn: /^\S/,
};
// Verbs that take a whole clause as their object ("Clarify that the voiceover is a narrator", "Show how the two work together").
const CLAUSE_VERB = new Set(["clarify", "state", "explain", "show", "say", "mention", "note", "confirm", "signal", "indicate", "make", "specify", "spell", "demonstrate", "establish", "disclose", "emphasise", "emphasize", "stress", "reinforce", "make-clear", "test", "check", "make sure", "ensure"]);
// Participles that open a phrase naming content ("a caption stating …"): never the last word of a heading.
const CONTENT_PARTICIPLE = new Set(["showing", "stating", "naming", "repeating", "saying", "explaining", "clarifying", "summarising", "summarizing", "featuring", "including", "highlighting", "reading", "describing", "reinforcing", "confirming", "noting", "identifying", "referencing", "mentioning", "linking", "tying", "connecting", "directing", "pointing", "telling", "asking", "inviting", "prompting", "spelling", "giving", "making", "using", "with", "that", "which"]);
// Nouns too general to name an edit on their own ("Add a short line"): they need the content phrase that follows.
const VAGUE_HEAD = new Set(["line", "text", "caption", "captions", "note", "prompt", "cue", "label", "overlay", "element", "version", "shot", "moment", "segment", "part", "section", "bit", "thing", "sequence", "marker", "title", "card", "frame", "graphic", "statement", "sentence", "word", "words", "mention", "reference", "visual", "beat", "transition", "bridge", "summary", "recap", "identifier", "explanation", "clarification", "callout", "message", "sign-off", "wording", "exchange", "pause", "stretch", "lower-third", "super", "bug", "badge", "sticker", "end-card", "title-card", "chyron", "slide"]);
const ING_NOUN = new Set(["opening", "ending", "closing", "packaging", "branding", "messaging", "wording", "heading", "lighting", "framing", "pacing", "timing", "setting", "spacing", "listing", "landing", "recording", "beginning", "offering", "pricing", "something", "anything", "nothing", "everything", "thing", "string", "spring", "bring", "during", "evening", "morning", "feeling", "building", "clothing", "swing", "padding", "ceiling", "meaning", "rating", "booking", "sizing", "colouring", "coloring", "filming", "editing", "styling", "staging", "casting", "messaging", "sing", "king", "ring", "wing", "ping", "thing"]);

// Modifiers that need the noun after them: a heading never ends on one ("Add a brief", "Trim the repeated").
const MODIFIER_END = new Set(["brief", "clear", "short", "small", "large", "larger", "smaller", "direct", "quick", "single", "simple", "specific", "bold", "slight", "full", "new", "legible", "current", "main", "key", "extra", "additional", "early", "late", "light", "dark", "bright", "strong", "weak", "final", "same", "different", "separate", "whole", "entire", "exact", "actual", "real", "clean", "tight", "wide", "big", "little", "longer", "shorter", "on-screen", "visual", "verbal", "explicit", "concise", "subtle", "prominent", "static", "solid", "semi-opaque", "plain", "third", "other", "another", "few", "several", "many", "two", "three", "both"]);
// Past participles that may end a heading ("Keep the claim qualified" is not a change; these are adjectives in their own right).
const ED_END_OK = new Set(["red", "bed", "need", "speed", "feed", "seed", "shed", "embed", "proceed", "succeed", "exceed", "breed", "weed", "reed", "deed"]);

const GERUND_BASE: Record<string, string> = { adding: "add", showing: "show", moving: "move", making: "make", placing: "place", using: "use", cutting: "cut", putting: "put", getting: "get", stating: "state", including: "include", introducing: "introduce", replacing: "replace", removing: "remove", increasing: "increase", reducing: "reduce", holding: "hold", bringing: "bring", rephrasing: "rephrase", trimming: "trim", shortening: "shorten", tightening: "tighten", swapping: "swap", leading: "lead", opening: "open", ending: "end", testing: "test", framing: "frame", aligning: "align", clarifying: "clarify", extending: "extend", raising: "raise", lowering: "lower", splitting: "split", pairing: "pair", repeating: "repeat", naming: "name", displaying: "display", highlighting: "highlight", emphasising: "emphasise", emphasizing: "emphasize", inserting: "insert", overlaying: "overlay", labelling: "label", labeling: "label", captioning: "caption", reshooting: "reshoot", angling: "angle", turning: "turn", flipping: "flip", rotating: "rotate", centring: "centre", centering: "center", simplifying: "simplify", rewording: "reword", rewriting: "rewrite", linking: "link", tying: "tie", connecting: "connect", matching: "match", supporting: "support", citing: "cite", explaining: "explain", summarising: "summarise", summarizing: "summarize", restating: "restate", revealing: "reveal", demonstrating: "demonstrate", comparing: "compare", changing: "change", adjusting: "adjust", fixing: "fix", correcting: "correct", updating: "update", positioning: "position", shifting: "shift", repositioning: "reposition", lifting: "lift", pausing: "pause", slowing: "slow", speeding: "speed", dropping: "drop", deleting: "delete", condensing: "condense", streamlining: "streamline", varying: "vary", featuring: "feature", spotlighting: "spotlight", showcasing: "showcase", identifying: "identify", specifying: "specify", quantifying: "quantify", attributing: "attribute", disclosing: "disclose", qualifying: "qualify", answering: "answer", resolving: "resolve", teasing: "tease", previewing: "preview", front: "front" };

// The imperative of a verb written as a gerund ("adding" → "add", "re-recording" → "re-record", "trimming" → "trim"), when it is a verb
// Signal's instructions use; otherwise null.
export function baseOf(word: string): string | null {
  const w = word.toLowerCase();
  if (GERUND_BASE[w]) return GERUND_BASE[w];
  if (!w.endsWith("ing") || w.length < 6) return null;
  const stem = w.slice(0, -3);
  for (const c of [stem, `${stem}e`, stem.slice(0, -1)]) if (ACTION.has(c)) return c;
  return null;
}

// A verb Signal's instructions use, including its "re-" forms ("re-export", "rebalance").
export function isAction(word: string): boolean {
  const w = word.toLowerCase();
  if (ACTION.has(w)) return true;
  if (w.startsWith("re-") && ACTION.has(w.slice(3))) return true;
  return w.length > 6 && w.startsWith("re") && ACTION.has(w.slice(2));
}
const PARTICLE = new Set(["out", "up", "down", "off", "through", "over", "in", "back"]);

// ---- Tokens ---------------------------------------------------------------------------------------------------------------------

type Tok = { t: string; kind: "word" | "quote" | "punct" | "time" | "num"; lower: string };

// Quotations (straight and curly, single and double) are one token each, so a heading never ends inside one or splits one.
export function tokenize(text: string): Tok[] {
  const out: Tok[] = [];
  text = text.replace(/\bcalls? to action\b/gi, (m) => m.replace(/\s+/g, "-"));
  const re = /“[^”]*”|"[^"]*"|‘[^’]*’|(?<![\w])'(?:[^'\s]|'(?=[A-Za-z]))(?:[^']|'(?=[A-Za-z]))*?'(?![A-Za-z])|\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?s?|\d+(?:\.\d+)?(?:-[A-Za-z]+)+|\d+(?:\.\d+)?(?:%|s\b|x\b)?|[A-Za-z][A-Za-z'’]*(?:[-/][A-Za-z0-9][A-Za-z'’]*)*\/?|[^\sA-Za-z0-9]/g;
  for (const m of text.matchAll(re)) {
    const t = m[0];
    const kind: Tok["kind"] = /^[“"‘']/.test(t) && t.length > 1 ? "quote" : /^\d{1,2}:\d{2}/.test(t) ? "time" : /^\d/.test(t) ? "num" : /^[A-Za-z]/.test(t) ? "word" : "punct";
    out.push({ t, kind, lower: t.toLowerCase() });
  }
  return out;
}

const join = (toks: Tok[]) =>
  toks
    .map((x) => x.t)
    .join(" ")
    .replace(/\s+([,.;:!?)\]’”])/g, "$1")
    .replace(/([(\[“‘])\s+/g, "$1")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+\+(?=\s|$)/g, "+")
    .replace(/\s+/g, " ")
    .trim();

// ---- Reading an instruction ----------------------------------------------------------------------------------------------------

// Removes what never belongs in a heading: bracketed asides and examples, "for example …" and "e.g. …" phrases, internal references.
export function plainInstruction(text: string): string {
  let s = ` ${text} `;
  for (let i = 0; i < 3; i++) s = s.replace(/\s*\([^()]*\)/g, "");
  s = s.replace(/\s*\[[^\]]*\]/g, "");
  s = s.replace(/,?\s*\b(?:e\.g\.,?|eg,?|i\.e\.,?|for example,?|for instance,?|such as)\s+[^,.;]*?(?=[,.;]|$)/gi, "");
  s = s.replace(/\b(?:F|T|S)@\d+(?:#\d+)?\b/g, "");
  // Times never belong in a heading: "at 0:11", "during 0:29-0:40", "(currently at 0:34)", and a bare "0:10-0:19" before a noun.
  s = s.replace(/,?\s*\b(?:currently\s+)?(?:instead of|rather than|at|around|from|between|during|by|until|after|before|near|through|to|within)\s+(?:about\s+|roughly\s+|approximately\s+)?\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and)\s*\d{1,2}:\d{2})?s?\b(?:\s+onwards?)?/gi, "");
  s = s.replace(/\b\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?s?\s+(?=[a-z])/gi, "");
  return s.replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/([,;:])(?:\s*[,;:])+/g, "$1").replace(/^[\s,;:]+/, "").trim();
}

// Clauses that could carry the change, in order: sentences, then the parts of a sentence joined by a semicolon, a dash, or "but".
export function clausesOf(text: string): string[] {
  const plain = plainInstruction(text);
  const held: string[] = [];
  const masked = plain.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|(?<![\w])'(?:[^']|'(?=[A-Za-z])){2,}?'(?![A-Za-z])/g, (q) => `${held.push(q) - 1}`);
  const restore = (s: string) => s.replace(/(\d+)/g, (_m, i: string) => held[Number(i)]);
  return masked
    .split(/(?<=[.!?])\s+(?=[A-Z])|;\s+|\s+[—–]\s+|,?\s+but\s+(?=(?:also\s+)?[a-z]+\b)/)
    .flatMap((c) => c.split(new RegExp(String.raw`,?\s+(?:and|then|and then)\s+(?=(?:${[...ACTION].filter((v) => /^[a-z-]+$/.test(v)).join("|")})\s+(?:the|a|an|its|their|it|them|this|that|these|those|any|every|each)\b)`, "i")))
    .map((c) => restore(c).replace(/[.!?]+$/, "").replace(/^[\s,;:–—-]+/, "").trim())
    .filter(Boolean);
}

// Strips what comes before the action: a condition ("If supporting evidence is available, …"), a time or place ("At 0:08, …", "In the
// opening, …"), a hedge ("consider adding", "it may help to"), a subject ("the creator could"). Turns a gerund into the imperative.
export function leadStripped(clause: string): string {
  return stripLead(clause).text;
}
// The clause without its lead, and the subject of a lead condition ("If a timer was used, show it": "a timer"), which a pronoun object
// in the action can stand for.
export function stripLead(clause: string): { text: string; subject: string | null } {
  let s = clause.trim().replace(/^[\s,;:–—-]+/, "");
  let subject: string | null = null;
  const cond = s.match(/^(?:if|where|when|once|since|as)\s+((?:the|a|an|any|some|supporting|additional|verified)\b[^,]*?|[a-z][^,]*?)\s+(?:is|are|was|were|has|have|had|exists?|can|could|appears?)\b/i);
  if (cond) subject = cond[1].replace(/^(?:any|some)\s+/i, "a ").trim();
  for (let i = 0; i < 4; i++) {
    const before = s;
    // Leads are found on the text with its quotations masked, so a comma inside a quotation never ends one.
    const mask = (t: string) => t.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|(?<![\w])'(?:[^']|'(?=[A-Za-z]))+?'(?![A-Za-z])/g, (q) => "\uE300".repeat(q.length));
    for (const lead of [
      /^(?:if|where|when|once|since|as|while|wherever|whenever|unless)\b[^,]{1,140},\s*/i,
      /^(?:at|around|from|between|during|in|across|throughout|for|before|after|near|by|on|within|early|late|later|earlier|then|also|additionally|finally|separately|optionally|ideally|alternatively|instead|otherwise|to (?:fix|address|resolve|improve) (?:this|it))\b[^,]{0,90},\s*/i,
      /^(?:consider|try|you could|you might|we suggest|we recommend|it (?:may|might|would|could) (?:help|be (?:worth|better)) to|it is worth|aim to|look to|think about|the (?:creator|editor|brand|team|advertiser) (?:could|should|might|can)|could|should)\s+/i,
    ]) {
      const m = mask(s).match(lead);
      if (m) s = s.slice(m[0].length);
    }
    // Any lead that ends at a comma and is followed by the action ("Shortly after the reveal, add …", "alongside 'the line,' add …").
    const masked = s.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|(?<![\w])'(?:[^']|'(?=[A-Za-z]))+?'(?![A-Za-z])/g, (q) => "\uE300".repeat(q.length));
    // A lead that ends at a closing quotation rather than a comma ("alongside 'the line' add …").
    const afterQuote = masked.match(/^(?:alongside|after|before|during|with|at|in|from|between|over|under|following|next to|beside)\b[^\uE300]*\uE300+\s+(?=([a-z-]+)\b)/i);
    if (afterQuote && (ACTION.has(afterQuote[1].toLowerCase()) || baseOf(afterQuote[1]) || /^(?:consider|try)$/i.test(afterQuote[1]))) {
      s = s.slice(afterQuote[0].length);
      continue;
    }
    const comma = masked.indexOf(",");
    const leadWord = s.split(/\s+/)[0]?.toLowerCase() ?? "";
    if (comma > 0 && comma < 160 && !ACTION.has(leadWord) && !baseOf(leadWord)) {
      const rest = s.slice(comma + 1).trim();
      const w = rest.split(/\s+/)[0]?.toLowerCase() ?? "";
      if (ACTION.has(w) || baseOf(w) || /^(?:consider|try|briefly|quickly|simply|also)$/.test(w)) s = rest;
    }
    // An adverb before the action ("briefly show", "simply add").
    s = s.replace(/^(?:briefly|quickly|simply|also|then|just|clearly|visibly|explicitly)\s+(?=[a-z])/i, "");
    if (s === before) break;
  }
  const words = s.split(/\s+/);
  const b0 = baseOf(words[0] ?? "");
  if (b0) words[0] = b0;
  // A verb pair ("re-recording or trimming"): both become imperatives.
  if ((words[1] === "or" || words[1] === "and") && words[2]) {
    const b2 = baseOf(words[2]);
    if (b2) words[2] = b2;
  }
  s = words.join(" ");
  return { text: s.charAt(0).toUpperCase() + s.slice(1), subject };
}

function isPreserveClause(clause: string): boolean {
  const first = clause.split(/\s+/)[0]?.toLowerCase() ?? "";
  if (PRESERVE.has(first) && PRESERVE_MARK.test(clause)) return true;
  return /^(?:do not|don't|never|avoid)\s+(?:change|alter|remove|shorten|cut|edit|touch|reword|move)\b/i.test(clause);
}

// The change clauses of an instruction, with what it says to keep set aside.
export function partsOf(text: string): { change: string[]; preserve: string[] } {
  const change: string[] = [];
  const preserve: string[] = [];
  const plain = plainInstruction(text).toLowerCase();
  for (const raw of clausesOf(text)) {
    const c = leadStripped(raw);
    if (!c) continue;
    // "Keep X, but change Y": a keep clause that a "but" turns from is what stays, marked or not.
    const keptBeforeBut = PRESERVE.has(c.split(/\s+/)[0]?.toLowerCase() ?? "") && plain.includes(`${raw.toLowerCase().replace(/[.!?]+$/, "")}, but `);
    if (isPreserveClause(c) || keptBeforeBut) preserve.push(c);
    else change.push(c);
  }
  return { change, preserve };
}

// ---- Building the heading ------------------------------------------------------------------------------------------------------

const isWordTok = (x: Tok | undefined) => !!x && (x.kind === "word" || x.kind === "num");
const endsObject = (x: Tok | undefined) => !!x && (x.kind === "quote" || x.kind === "num" || (x.kind === "word" && !MODIFIER_END.has(x.lower) && !DETERMINER.has(x.lower) && !PREPOSITION.has(x.lower) && !CONJUNCTION.has(x.lower) && !SUBORDINATOR.has(x.lower) && !AUXILIARY.has(x.lower) && !DEGREE.has(x.lower) && !x.t.endsWith("/") && !x.lower.endsWith("'s") && !x.lower.endsWith("’s")));
const isVerbLike = (x: Tok | undefined) => !!x && x.kind === "word" && (ACTION.has(x.lower) || AUXILIARY.has(x.lower));

// The noun phrase from position i: determiners, modifiers and nouns, quotations and compounds, one "of" phrase, and a second phrase
// joined by "and"/"or" when it is itself a noun phrase ("the disclosure and the closing CTA"). Ends before anything that opens a clause.
function nounPhrase(toks: Tok[], i: number): number {
  let j = i;
  let sawHead = false;
  let usedOf = false;
  while (j < toks.length) {
    const x = toks[j];
    if (x.kind === "punct" && x.t === "/" && sawHead && isWordTok(toks[j + 1])) {
      j++;
      continue;
    }
    if (x.kind === "punct") break;
    if (x.kind === "time") break;
    if (x.lower === "being" && sawHead && toks[j + 1]?.kind === "word" && /(?:ed|en|wn)$/.test(toks[j + 1].lower)) {
      j += 2;
      continue;
    }
    // A long quotation after a noun that already names it ("the spoken line '…'") is detail: the phrase ends before it. Quotations
    // are never cut or dropped from inside a sentence.
    if (x.kind === "quote" && sawHead && x.t.split(/\s+/).length > 7) break;
    if (x.kind === "quote" || x.kind === "num") {
      j++;
      sawHead = true;
      continue;
    }
    const w = x.lower;
    if (w === "of" && sawHead && !usedOf && isWordTok(toks[j + 1]) && !SUBORDINATOR.has(toks[j + 1].lower)) {
      usedOf = true;
      j++;
      continue;
    }
    if (CONJUNCTION.has(w) && sawHead) {
      const nx = toks[j + 1];
      if (nx && (nx.kind === "quote" || (nx.kind === "word" && (DETERMINER.has(nx.lower) || (!isVerbLike(nx) && !PREPOSITION.has(nx.lower) && !SUBORDINATOR.has(nx.lower) && !DIRECTION.has(nx.lower)))))) {
        j++;
        continue;
      }
      break;
    }
    // "the can", "a will": after a determiner an auxiliary's spelling is a noun.
    if (PREPOSITION.has(w) || SUBORDINATOR.has(w) || CONJUNCTION.has(w) || (AUXILIARY.has(w) && !(j > i && DETERMINER.has(toks[j - 1].lower)))) break;
    if (sawHead && DIRECTION.has(w)) break;
    if (sawHead && x.kind === "word" && /ing$/.test(w) && !ING_NOUN.has(w) && w.length > 4 && (CONTENT_PARTICIPLE.has(w) || DETERMINER.has(toks[j + 1]?.lower ?? "") || toks[j + 1]?.kind === "quote")) break;
    if (sawHead && /^(?:held|shown|placed|positioned|sitting|appearing|visible|stacked|upside|located|seen|printed|displayed|overlaid|sat)$/.test(w)) break;
    sawHead = sawHead || (!DETERMINER.has(w) && !DEGREE.has(w));
    j++;
  }
  // Never end the phrase on a word that needs one after it.
  while (j > i && !endsObject(toks[j - 1]) && !(AUXILIARY.has(toks[j - 1].lower) && j - 2 >= i && DETERMINER.has(toks[j - 2].lower))) j--;
  return j;
}

// The direction a placement verb needs ("up", "higher in the frame", "inside the safe zone", "above the bottom interface", "earlier").
const COMPLETE_DIRECTION = new Set(["up", "down", "higher", "lower", "earlier", "later", "forward", "forwards", "back", "sooner", "upward", "upwards", "downward", "downwards", "left", "right", "inward", "nearer"]);
function direction(toks: Tok[], i: number): number {
  const x = toks[i];
  if (!x || x.kind !== "word") return i;
  if (COMPLETE_DIRECTION.has(x.lower) && !["of", "from"].includes(toks[i + 1]?.lower ?? "")) {
    // Complete alone ("up", "earlier"); with its destination when one follows ("forward to within the first 15 seconds").
    const j = i + 1;
    if (["to", "into", "in", "inside", "within", "above", "below"].includes(toks[j]?.lower ?? "")) {
      let k = j + 1;
      if (toks[k]?.lower === "within") k++;
      const e = nounPhrase(toks, k);
      if (e > k) return e;
    }
    return j;
  }
  if (DIRECTION.has(x.lower) || ["above", "below", "into", "onto", "inside", "within", "out", "away", "clear", "closer", "toward", "towards", "to", "forward", "nearer"].includes(x.lower)) {
    let j = i + 1;
    // "up", "earlier": complete alone; "clear of the margin", "inside the safe zone", "above the interface", "to the top": with their phrase.
    if (toks[j]?.lower === "of" || toks[j]?.lower === "from" || toks[j]?.lower === "to") j++;
    if (["above", "below", "into", "onto", "inside", "within", "toward", "towards", "to"].includes(x.lower) || toks[i + 1]?.lower === "of" || toks[i + 1]?.lower === "from" || toks[i + 1]?.lower === "to") {
      const end = nounPhrase(toks, j);
      return end > j ? end : i;
    }
    if (["in", "on", "at"].includes(toks[j]?.lower ?? "") && toks[j + 1]?.lower === "the") {
      const end = nounPhrase(toks, j + 1);
      if (end > j + 1) return end;
    }
    return j;
  }
  return i;
}

// A content phrase after a vague object ("stating the benefit", "that states how the two work together", "with the brand name").
function contentPhrase(toks: Tok[], i: number): number {
  const x = toks[i];
  if (!x || x.kind !== "word") return i;
  if (/^(?:that|which)$/.test(x.lower)) {
    const v = toks[i + 1];
    if (!v || v.kind !== "word") return i;
    let j = i + 2;
    while (toks[j]?.kind === "word" && /ly$/.test(toks[j].lower) && !["only", "early", "family"].includes(toks[j].lower)) j++; // "states plainly"
    if (["how", "what", "why", "when", "where", "which", "that"].includes(toks[j]?.lower ?? "")) return clauseEnd(toks, j);
    const end = nounPhrase(toks, j);
    return end > j ? end : i;
  }
  if (x.lower === "where" || x.lower === "in" && toks[i + 1]?.lower === "which") return clauseEnd(toks, x.lower === "in" ? i + 1 : i);
  if (CONTENT_PARTICIPLE.has(x.lower) || x.lower === "with" || x.lower === "about" || x.lower === "for" || x.lower === "of" || x.lower === "without") {
    const j = i + 1;
    if (["how", "what", "why", "that", "where", "when", "which"].includes(toks[j]?.lower ?? "")) return clauseEnd(toks, j);
    const end = nounPhrase(toks, j);
    return end > j ? end : i;
  }
  return i;
}

// A clause that runs to the next comma, sentence end or clause opener, ending on a word that can end it.
function clauseEnd(toks: Tok[], i: number, maxWords = 12): number {
  let j = i + 1;
  const stop = (x: Tok) => (x.kind === "punct" && /[,.;:!?()—–]/.test(x.t)) || (x.kind === "word" && ["so", "because", "while", "rather", "instead", "without", "which", "if", "unless", "once", "whenever"].includes(x.lower));
  while (j < toks.length && j - i < maxWords && !stop(toks[j])) j++;
  while (j > i && !endsObject(toks[j - 1]) && !(toks[j - 1].kind === "word" && /(?:ly|ed|er)$/.test(toks[j - 1].lower))) j--;
  // An unfinished comparison ("legible as soon", "as clear as"): the clause ends before it.
  while (j - 2 > i && toks[j - 2]?.lower === "as") j -= 2;
  return j;
}

// One candidate heading from one change clause, or null when no complete action can be built from it.
export function headingFromClause(clause: string, subject: string | null = null): string | null {
  // A possessive pronoun opening the object ("adjust its placement") reads as "the"; an object pronoun ("show it") stands for the
  // subject of the lead condition when there is one, and otherwise leaves the clause without a usable heading.
  clause = clause.replace(/^(\S+(?:\s+(?:or|and)\s+\S+)?)\s+(?:its|their)\s+/i, "$1 the ");
  // A singular "it" stands for one thing: the first of "the full wording and timing".
  const pronounObject = !!subject && /^(\S+(?:\s+(?:or|and)\s+\S+)?)\s+(?:it|them)\b/i.test(clause);
  if (subject) clause = clause.replace(/^(\S+(?:\s+(?:or|and)\s+\S+)?)\s+(it|them)\b/i, (_m, v: string, p: string) => `${v} ${p.toLowerCase() === "it" && !/[“"‘']/.test(subject) ? subject.split(/\s+and\s+/)[0] : subject}`);
  const toks = tokenize(clause);
  if (toks.length === 0 || toks[0].kind !== "word") return null;
  let verbEnd = 1;
  const verb = toks[0].lower;
  // "Make sure …", "Test a version …", "Angle or hold the can …": a verb pair joined by "or"/"and" stays together.
  if ((toks[1]?.lower === "or" || toks[1]?.lower === "and") && toks[2] && isAction(toks[2].lower)) verbEnd = 3;
  if (!isAction(verb) || PRESERVE.has(verb)) return null;
  // A phrasal verb's particle ("Spell out the name", "Walk through the checkout", "Speed up the pan") belongs to the verb.
  if (verbEnd === 1 && PARTICLE.has(toks[1]?.lower ?? "") && !DIRECTION_VERB.has(verb) && toks[2] && toks[2].kind !== "punct" && (DETERMINER.has(toks[2].lower) || toks[2].kind === "quote")) verbEnd = 2;
  // A particle right after the verb ("Bring forward a cue", "Move up the line").
  if (DIRECTION.has(toks[verbEnd]?.lower ?? "") && toks[verbEnd + 1] && toks[verbEnd + 1].kind !== "punct" && DIRECTION_VERB.has(verb)) {
    const e2 = nounPhrase(toks, verbEnd + 1);
    if (e2 > verbEnd + 1) return finish(join(toks.slice(0, e2)));
  }
  // A clause as the object ("Clarify that the voiceover is a narrator", "Show how the two technologies work together").
  if (CLAUSE_VERB.has(verb) && toks[verbEnd]?.kind === "word" && ["that", "how", "what", "why", "where", "when", "which"].includes(toks[verbEnd].lower)) {
    const ce = clauseEnd(toks, verbEnd, 14);
    if (ce > verbEnd + 2) return finish(join(toks.slice(0, ce)));
  }
  const end = nounPhrase(toks, verbEnd);
  // "Show a second person's before/after": a possessive's thing is part of the object.
  if (end === verbEnd) {
    // An object-less imperative is a heading only for verbs that stand alone ("Pause", rarely): otherwise nothing to build.
    return null;
  }
  const objHead = toks[end - 1];
  let next = end;
  if (DIRECTION_VERB.has(verb)) {
    // The direction may sit later in the clause ("Move the boxes at 0:45 up so …"): look past a time.
    let k = end;
    while (toks[k] && (toks[k].kind === "time" || ["at", "around", "from"].includes(toks[k].lower)) && k - end < 3) k++;
    // The direction may follow a phrase that describes the object ("Bring the line about the cracks forward").
    if (direction(toks, k) === k) {
      for (let m = k; m < Math.min(toks.length, k + 14) && toks[m].kind !== "punct"; m++) {
        if (["forward", "earlier", "up", "higher", "sooner"].includes(toks[m].lower)) {
          const dd = direction(toks, m);
          const tail = toks[dd]?.lower === "to" && toks[dd + 1]?.lower === "within" ? nounPhrase(toks, dd + 2) : dd;
          return finish(`${join(toks.slice(0, end))} ${join(toks.slice(m, tail > dd + 2 ? tail : dd))}${tail > dd + 2 ? "" : ""}`.replace(/\s+to\s*$/, ""));
        }
      }
    }
    // A place is as complete as a direction ("Put the two balances on screen together").
    const rest = join(toks.slice(k));
    const loc = rest.match(LOCATIVE);
    if (loc) {
      let e = k;
      const want = tokenize(loc[0]).length;
      e = k + want;
      if (["next", "beside", "alongside", "near"].includes(toks[k].lower)) {
        const np = nounPhrase(toks, toks[k].lower === "next" ? k + 2 : k + 1);
        e = Math.max(e, np);
      }
      if (toks[e]?.lower === "together") e++;
      return finish(`${join(toks.slice(0, end))} ${join(toks.slice(k, e))}`);
    }
    const d = direction(toks, k);
    if (d > k) {
      const head = join(toks.slice(0, end));
      const dir = join(toks.slice(k, d));
      return finish(`${head} ${dir}`);
    }
    if (verb === "bring" && /^(?:forward|in|back|up)$/.test(toks[end]?.lower ?? "")) next = end + 1;
    else return null;
  }
  const needs = COMPLEMENT_VERB[verb];
  const vagueHead = objHead.kind === "word" && VAGUE_HEAD.has(objHead.lower.replace(/s$/, "")) ;
  if (needs && toks[next] && needs.test(toks[next].lower)) {
    next = toks[next].lower === "so" ? clauseEnd(toks, next) : verb === "make" || verb === "turn" ? Math.max(next + 1, nounPhrase(toks, next)) : contentPhrase(toks, next) > next ? contentPhrase(toks, next) : nounPhrase(toks, next + 1);
    if (next <= end) return null;
  } else if (needs) {
    return null;
  } else if (vagueHead || end - verbEnd <= 2 || objHead.kind === "word" && /^(?:it|them|this|that)$/.test(objHead.lower)) {
    const c = contentPhrase(toks, next);
    if (c > next) next = c;
    else if (vagueHead && toks[next]?.lower === "so") next = clauseEnd(toks, next);
  }
  let stop = Math.max(next, end);
  // When the object was a pronoun for something the instruction keeps, the change is what follows it ("Keep the wording, but present it
  // with higher contrast"): the heading keeps that phrase, or it would only name the thing being kept.
  if (pronounObject && stop === end) {
    const c = contentPhrase(toks, end);
    if (c > end) stop = c;
  }
  // A verb's natural complement ("Group the captions into short phrases", "Replace the line with a direct offer").
  const OPTIONAL: Record<string, string[]> = { raise: ["above", "to", "into", "over"], lower: ["under", "below", "beneath", "to"], group: ["into"], split: ["into"], combine: ["into", "with"], convert: ["into", "to"], change: ["to", "into"], swap: ["for", "with"], replace: ["with"], turn: ["into"], pair: ["with"], merge: ["into", "with"], break: ["into", "up"], condense: ["into", "to"], shorten: ["to"], trim: ["to"], reduce: ["to"], cut: ["to"] };
  if (OPTIONAL[verb]?.includes(toks[stop]?.lower ?? "")) {
    const pe = nounPhrase(toks, stop + 1);
    if (pe > stop + 1) stop = pe;
  } else if (stop - verbEnd <= 2 && ["between", "of", "on", "in", "around", "after", "before", "during", "from", "across"].includes(toks[stop]?.lower ?? "")) {
    // A short heading keeps one phrase saying which one ("Tighten the pause between the two lines").
    const pe = nounPhrase(toks, stop + 1);
    if (pe > stop + 1) stop = pe;
  }
  // A short heading keeps its purpose when that is what makes it specific ("Adjust the placement to feel native to Shorts").
  if (stop - 0 <= 4 && toks[stop]?.lower === "to" && toks[stop + 1]?.kind === "word" && !DETERMINER.has(toks[stop + 1].lower)) {
    const pe = clauseEnd(toks, stop, 12);
    if (pe > stop + 1) stop = pe;
  }
  // An adjective that needs its preposition ("the tin next [to the mug]", "larger relative [to the lines]") keeps it and its object.
  if (toks[stop - 1]?.kind === "word" && NEEDS_PREP_ADJ.has(toks[stop - 1].lower) && toks[stop] && PREPOSITION.has(toks[stop].lower)) {
    const pe = nounPhrase(toks, stop + 1);
    if (pe > stop + 1) stop = pe;
  }
  return finish(join(toks.slice(0, stop)));
}

function finish(h: string): string {
  let s = h.replace(/\s+/g, " ").replace(/[,;:\s]+$/, "").replace(/\b(a)\s+(?=[aeiou])/gi, (m, a: string) => (a === "A" ? "An " : "an ")).trim();
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s;
}

// ---- Checking a heading --------------------------------------------------------------------------------------------------------

export function headingProblems(heading: string): HeadingProblem[] {
  const h = (heading ?? "").trim();
  if (!h) return ["empty"];
  const out = new Set<HeadingProblem>();
  const toks = tokenize(h);
  const words = toks.filter((x) => x.kind === "word");
  const first = words[0]?.lower ?? "";
  if (!isAction(first) && !GERUND_BASE[first]) out.add("no_action");
  // "Keep … exactly as shown" asks for nothing; "Keep a continuous shot of …", "Keep the disclosure fully legible" ask for a state.
  if (PRESERVE.has(first) && PRESERVE_MARK.test(h)) out.add("preserve_only");
  const last = toks[toks.length - 1];
  if (last && last.kind === "word") {
    const w = last.lower;
    const afterDet = DETERMINER.has(toks[toks.length - 2]?.lower ?? "");
    if (DETERMINER.has(w) || PREPOSITION.has(w) && !["up", "in", "out", "on"].includes(w) || CONJUNCTION.has(w) || (SUBORDINATOR.has(w) && w !== "instead") || (AUXILIARY.has(w) && !afterDet) || DEGREE.has(w) || CONTENT_PARTICIPLE.has(w) || /['’]s$/.test(w)) out.add("dangling_end");
    if (/\/$/.test(last.t)) out.add("open_slash");
  }
  if (last && last.kind === "punct" && /[(\[“‘"'-]/.test(last.t)) out.add("stray_quote");
  const quotes = (h.match(/"/g) ?? []).length;
  if (quotes % 2 === 1 || (h.match(/“/g) ?? []).length !== (h.match(/”/g) ?? []).length) out.add("unbalanced_quote");
  if (/[A-Za-z0-9]'(?:\s|$)/.test(h.replace(/\b\w+s'(?=\s)/g, "")) && !/(?<![\w])'[^']+'/.test(h)) out.add("stray_quote");
  if ((h.match(/\(/g) ?? []).length !== (h.match(/\)/g) ?? []).length) out.add("unbalanced_bracket");
  const lw = words.map((x) => x.lower);
  if (lw.includes("both") && DETERMINER.has(lw[lw.indexOf("both") + 1] ?? "") && !lw.slice(lw.indexOf("both") + 1).includes("and")) out.add("correlative");
  if (lw.includes("between") && !lw.slice(lw.indexOf("between") + 1).includes("and")) out.add("correlative");
  if (lw.includes("either") && !lw.slice(lw.indexOf("either") + 1).includes("or")) out.add("correlative");
  // A relative clause with its verb and nothing after it ("… that states plainly").
  const rel = lw.findIndex((w) => w === "that" || w === "which");
  if (rel > 0 && rel >= lw.length - 3 && lw.slice(rel + 1).every((w) => /(?:s|ly)$/.test(w))) out.add("relative_incomplete");
  if (DIRECTION_VERB.has(first) && !lw.slice(1).some((w) => DIRECTION.has(w) || ["above", "below", "into", "onto", "inside", "within", "to", "earlier", "later", "forward", "together", "beside", "alongside", "near", "next"].includes(w)) && !/\b(?:on[- ]screen|in (?:the )?frame|in view|side[- ]by[- ]side|on top)\b/i.test(h)) out.add("needs_direction");
  if (COMPLEMENT_VERB[first] && first !== "make" && first !== "turn" && first !== "angle" && !lw.slice(1).some((w) => COMPLEMENT_VERB[first].test(w))) out.add("needs_complement");
  for (let i = 1; i < lw.length; i++) {
    if (lw[i] === lw[i - 1] && !["had", "that"].includes(lw[i])) out.add("duplicate_word");
    if (DIRECTION.has(lw[i]) && (lw[i - 1] === "down" || lw[i - 1] === "up") && lw[i] !== lw[i - 1] && i === lw.length - 1) out.add("stacked_direction");
  }
  if (/\bupside down\s+(?:up|down|higher|lower)\b/i.test(h)) out.add("stacked_direction");
  if (/\bas\s+[a-z]+$/i.test(h) && !/\bas (?:shown|needed|planned|before|well|written|is)$/i.test(h)) out.add("dangling_end");
  // An adverb that needs its reference point ("…of the core benefit immediately", "…shortly"): the "before what" was cut.
  if (/\b(?:immediately|shortly|directly|right|just|soon|straight)$/i.test(h) && !/^(?:act|start|begin|cut|stop)\b/i.test(h)) out.add("dangling_end");
  // "… 34 seconds or less" ends on a degree word that completes it.
  if (/\b(?:or|and) (?:less|more|fewer|shorter|longer|under|over)$/i.test(h)) out.delete("dangling_end");
  if (toks.some((x) => x.kind === "time")) out.add("timestamp");
  const prev = words[words.length - 2]?.lower ?? "";
  const resultative = ["hold", "keep", "make", "leave", "get", "turn", "set", "render"].includes(first);
  if (last && last.kind === "word" && !/^(?:being|is|are|was|were)$/.test(prev) && ((MODIFIER_END.has(last.lower) && !resultative) || (/[a-z]{3,}ed$/.test(last.lower) && !ED_END_OK.has(last.lower) && !resultative && !/^(?:be|been|being|is|are|was|were|get|gets|got)$/.test(prev)))) out.add("dangling_end");
  if (last && last.kind === "word" && /[a-z]{3,}ing$/.test(last.lower) && !ING_NOUN.has(last.lower) && !/^(?:being|is|are)$/.test(prev)) out.add("dangling_end");
  // The object is a bare pronoun ("Show it", "Increase its size"): the heading does not say what to change.
  const second = words[1]?.lower ?? "";
  if ((/^(?:it|them|this|that|these|those|its|their|they)$/.test(second) && !(CLAUSE_VERB.has(first) && /^(?:that|how|what|why)$/.test(second))) || (words[1] && /^(?:or|and)$/.test(second) && /^(?:it|them|its|their)$/.test(words[3]?.lower ?? ""))) out.add("pronoun_object");
  // A possessive with no noun after it ("a second person's alongside the demo"): the thing possessed was removed.
  for (let i = 0; i + 1 < toks.length; i++) {
    const a = toks[i], b = toks[i + 1];
    if (a.kind === "word" && /['’]s$/.test(a.lower) && b.kind === "word" && (PREPOSITION.has(b.lower) || CONJUNCTION.has(b.lower) || SUBORDINATOR.has(b.lower) || DETERMINER.has(b.lower) || AUXILIARY.has(b.lower))) out.add("broken_phrase");
  }
  // A phrase left without its parts ("between and", "from to", "at that"): what joined them was removed.
  if (/\b(?:between|from)\s+(?:and|to)\b|\b(?:at|in|on|around)\s+(?:that|and|or|so)\b|\b(?:and|or)\s+(?:and|or|so)\b/i.test(h)) out.add("broken_phrase");

  if (words.length > 22) out.add("too_long");
  return [...out];
}

// A heading that names only the scored check ("Improve credibility and persuasion"): complete, but not an action anyone can take.
export function isCategoryHeading(heading: string, criteria: string[] = []): boolean {
  const h = heading.trim().toLowerCase();
  if (/^(?:improve|refine|revise|strengthen|enhance|optimi[sz]e|work on|address|fix)\s+(?:the\s+)?(?:this part of the creative|hook effectiveness|message clarity|value proposition|credibility and persuasion|cta and objective alignment|product and brand presence|narrative structure|sound-on and sound-off experience|pacing and duration suitability|placement framing and safe zones|text presentation and legibility|platform-native execution|opening window and timing|audience relevance|platform suitability)$/.test(h)) return true;
  return criteria.some((c) => h === `improve ${c.toLowerCase()}`);
}

// ---- Choosing ---------------------------------------------------------------------------------------------------------------------

export type HeadingSource = "model" | "constructed" | "clause" | "fallback";

// The heading for an instruction: the model's own when it is complete and is the instruction's action; otherwise one built from the
// first change clause that yields a complete action; otherwise that clause itself, whole, when it is short enough to read as a
// heading. Null when none of these is complete: the caller then uses its structured fallback.
export function buildHeading(args: { instruction: string; modelHeading?: string | null }): { heading: string; source: HeadingSource } | null {
  const { change } = partsOf(args.instruction);
  const verbs = new Set(change.map((c) => tokenize(c)[0]?.lower).filter(Boolean));
  if (args.modelHeading) {
    const m = finish(args.modelHeading.replace(/[.!?]+$/, ""));
    const mv = tokenize(m)[0]?.lower ?? "";
    if (headingProblems(m).length === 0 && !isCategoryHeading(m) && (verbs.size === 0 || verbs.has(mv) || sharesContent(m, args.instruction))) return { heading: m, source: "model" };
  }
  const subjects = clausesOf(args.instruction).map((c) => stripLead(c).subject).filter((x): x is string => !!x);
  // A pronoun object ("raise it", "move it") stands for the object of the clause before it ("Keep the legal line exactly as written,
  // but raise it …"), or for the subject of a lead condition.
  const all = clausesOf(args.instruction).map((c) => stripLead(c).text);
  const objectOf = (c: string): string | null => {
    const t = tokenize(c.replace(/^(?:do not|don't|never|avoid)\s+/i, ""));
    if (!t[0] || !isAction(t[0].lower)) return null;
    const start = PARTICLE.has(t[1]?.lower ?? "") ? 2 : 1;
    const e = nounPhrase(t, start);
    return e > start ? join(t.slice(start, e)) : null;
  };
  for (const c of change) {
    const i = all.indexOf(c);
    const antecedent = (i > 0 ? objectOf(all[i - 1]) : null) ?? subjects[0] ?? null;
    const h = headingFromClause(c, antecedent);
    if (h && headingProblems(h).length === 0) return { heading: h, source: "constructed" };
  }
  for (const c of change) {
    const whole = finish(join(tokenize(c).filter((x) => x.kind !== "time")).replace(/\s+(?:at|around|from|between|by)$/i, ""));
    const words = whole.split(/\s+/).length;
    if (words >= 3 && words <= 18 && headingProblems(whole).length === 0) return { heading: whole, source: "clause" };
  }
  return null;
}

// Whether a heading's content words come from the instruction (never invented specificity).
export function sharesContent(heading: string, instruction: string, threshold = 0.6): boolean {
  const content = (s: string) => new Set(s.toLowerCase().match(/[a-z][a-z'-]{3,}/g)?.filter((w) => !DETERMINER.has(w) && !PREPOSITION.has(w) && !CONJUNCTION.has(w)) ?? []);
  const h = [...content(heading)];
  const ins = content(instruction);
  if (h.length === 0) return false;
  return h.filter((w) => ins.has(w) || ins.has(w.replace(/s$/, "")) || ins.has(`${w}s`)).length / h.length >= threshold;
}

// How specific a heading is: the words that name things, not the words that hold a sentence together.
function specificity(h: string): number {
  return tokenize(h).filter((x) => x.kind === "quote" || x.kind === "num" || (x.kind === "word" && !DETERMINER.has(x.lower) && !PREPOSITION.has(x.lower) && !CONJUNCTION.has(x.lower) && !SUBORDINATOR.has(x.lower) && !AUXILIARY.has(x.lower) && !DEGREE.has(x.lower))).length;
}

// ---- A heading against the instruction it came from -------------------------------------------------------------------------
//
// headingProblems sees only the heading, so it cannot tell that a quotation was taken out of the middle ("Add a caption showing so
// muted viewers know how to act") or that the heading stops inside a clause ("…clarifying that brushing is to remove"). Both read as
// grammar. These checks compare a heading with its source (production, 17 Dec: every broken heading in the audit passed the grammar
// check). They work on the instruction's own words and on word classes, never on a list of known headings.

export type ExcerptProblem = "deleted_content" | "cut_clause" | "cut_phrase";
// Words a heading may leave out of the instruction without changing what it says.
const SKIPPABLE = new Set(["briefly", "also", "then", "just", "clearly", "visibly", "explicitly", "slightly", "simply", "quickly", "perhaps", "ideally", "either", "consider", "try", "possibly", "maybe"]);
// Words that open a clause of their own: a heading that contains one ends where the instruction's clause ends.
const OPENS_CLAUSE = new Set(["so", "that", "which", "who", "where", "when", "while", "because", "whether", "if", "until", "unless", "how", "why", "what", "since", "once"]);
// Adjectives that need a preposition after them to say anything ("relative to", "similar to", "consistent with").
const NEEDS_PREP_ADJ = new Set(["relative", "relevant", "similar", "close", "next", "due", "prior", "related", "proportional", "comparable", "parallel", "compared", "according", "consistent", "compatible", "equal", "identical", "adjacent", "contrary", "opposite", "subject", "tied", "linked", "connected", "attached", "aligned", "matched"]);
// Nouns that name a relation and need what they relate to ("the source of …", "the basis for …").
const RELATIONAL = new Set(["source", "basis", "reason", "explanation", "context", "evidence", "proof", "citation", "reference", "credit", "origin", "rest", "remainder", "kind", "type", "amount", "number"]);
// Adjectives that describe a state and, after a noun, need what says where or how ("a brand mark visible [on the box]").
const PREDICATIVE = new Set(["visible", "legible", "readable", "prominent", "noticeable", "present", "available", "apparent", "obvious", "audible", "displayed", "shown"]);
// Verbs whose object is followed by its resulting state ("Make the logo visible", "Keep the claim legible").
const RESULT_VERB = new Set(["make", "keep", "leave", "hold", "get", "render", "have", "frame", "angle", "set", "place", "position", "turn", "stay"]);
// Prepositions that carry the destination an -ing verb needs ("a caption directing viewers [to the link]").
const DESTINATION = new Set(["to", "toward", "towards", "into", "onto"]);
const quoteKey = (t: string) => t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase();
const sameTok = (h: Tok, x: Tok) =>
  h.kind === "quote" || x.kind === "quote"
    ? h.kind === x.kind && quoteKey(h.t) === quoteKey(x.t)
    : h.lower === x.lower || (h.lower === "the" && /^(?:its|their|this|that)$/.test(x.lower)) || (x.kind === "word" && baseOf(x.lower) === h.lower);
const containsRun = (s: Tok[], run: Tok[]) => run.length > 0 && s.some((_, j) => run.every((r, q) => !!s[j + q] && sameTok(r, s[j + q])));
const isVerbOf = (h: Tok, x: Tok) => x.kind === "word" && (x.lower === h.lower || baseOf(x.lower) === h.lower);

// Where the heading sits in the instruction: the index after its last word, or words taken out from between its words that leave a
// word without what it needs. A heading that only shares its verb with the instruction is a paraphrase, not judged here (null).
type Alignment = { end: number } | { deleted: true } | null;
function alignFrom(h: Tok[], s: Tok[], i: number, k: number, gaps: number): Alignment {
  while (i < h.length) {
    const x = s[k];
    if (!x) return null;
    if (sameTok(h[i], x)) {
      i++;
      k++;
      continue;
    }
    if (x.kind === "time" || (x.kind === "word" && SKIPPABLE.has(x.lower)) || (x.kind === "punct" && x.t === "," && h[i].t !== ",")) {
      k++;
      continue;
    }
    // A pronoun the heading names ("…but present it with higher contrast" as "Present the full wording with higher contrast"): the
    // heading's words in its place must be a phrase the instruction itself uses.
    if (x.kind === "word" && /^(?:it|them)$/.test(x.lower)) {
      const after = s[k + 1];
      const m = after ? h.findIndex((y, q) => q > i && sameTok(y, after)) : -1;
      if (m > i && containsRun(s, h.slice(i, m))) {
        i = m;
        k++;
        continue;
      }
      if (m === -1 && containsRun(s, h.slice(i))) return { end: k + 1 };
    }
    // Words of the instruction left out between two of the heading's words. Harmless when they only described a word that is
    // complete without them ("a caption [repeating the line …] so viewers …", "a [short] call to action"); damage when the word before
    // them needed them ("showing [the line] so", "the [colour-wheel] section", "a brief [side-by-side] or").
    if (gaps > 0) return null;
    for (let k2 = k + 1; k2 < Math.min(s.length, k + 30); k2++) {
      if (!sameTok(h[i], s[k2])) continue;
      const rest = alignFrom(h, s, i, k2, gaps + 1);
      if (!rest || "deleted" in rest) continue;
      const gap = s.slice(k, k2);
      const before = h[i - 1];
      const onlyModifiers = gap.every((g) => g.kind === "word" && (MODIFIER_END.has(g.lower) || /^[a-z]{4,}ly$/.test(g.lower)));
      // A verb only where a verb stands: the heading's own, or one after "to", "or", "and" ("caption" is a noun after "an on-screen").
      const asVerb = isAction(before.lower) && (i - 1 === 0 || ["to", "or", "and"].includes(h[i - 2]?.lower ?? ""));
      const needs = before.kind === "word" && (DETERMINER.has(before.lower) || PREPOSITION.has(before.lower) || MODIFIER_END.has(before.lower) || isParticiple(before.lower) || asVerb || before.lower === "of");
      return needs && !onlyModifiers ? { deleted: true } : rest;
    }
    return null;
  }
  return { end: k };
}
function alignExcerpt(h: Tok[], s: Tok[]): Alignment {
  let found: Alignment = null;
  for (let j = 0; j < s.length; j++) {
    if (!isVerbOf(h[0], s[j])) continue;
    const a = alignFrom(h, s, 1, j + 1, 0);
    if (a && "end" in a) return a;
    if (a) found = a;
  }
  return found;
}

function isParticiple(w: string): boolean {
  return w.length >= 5 && w.endsWith("ing") && !ING_NOUN.has(w);
}
// Past participles that end a reduced clause ("the offer [shown at 0:50]").
const IRREGULAR_PARTICIPLE = new Set(["shown", "seen", "given", "written", "drawn", "taken", "spoken", "known", "held", "said", "told", "made", "set", "put", "kept", "left", "built", "sent", "found", "worn", "read", "heard", "used"]);
// "first", "last" and "next" are left out: before a noun they are adjectives ("a direct, actionable [next step]").
const isAdverbLike = (w: string) => /^[a-z]{4,}ly$/.test(w) || ["instead", "too", "again", "together", "late", "early", "soon", "once", "twice", "here", "there", "now", "alone"].includes(w);
// Adverbs that lead into the phrase after them.
const PP_ADVERB = new Set(["partway", "halfway", "right", "just", "straight", "shortly", "immediately", "directly", "well", "all", "midway"]);
// A verb after "to" makes an infinitive ("to appear", "to clarify"); a noun makes a destination ("to Shorts", "to camera").
const isVerbWord = (w: string) => isAction(w) || BARE_VERB.has(w);
function boundaryProblem(h: Tok[], s: Tok[], end: number): ExcerptProblem | null {
  const next = s[end];
  const last = h[h.length - 1];
  // A bare infinitive at the end ("…a visual cue to appear", "…a transition to clarify"): what it was for was left behind.
  if (h.length >= 3 && h[h.length - 2].lower === "to" && last.kind === "word" && isVerbWord(last.lower) && next) return "cut_clause";
  // An adverb that leads into a phrase ("partway [through the section]", "right [before the reveal]").
  if (last.kind === "word" && PP_ADVERB.has(last.lower) && next && next.kind === "word" && PREPOSITION.has(next.lower)) return "cut_phrase";
  if (!next || (next.kind === "punct" && !["/", "'", "+", "&", "-"].includes(next.t))) return null;
  const words = h.filter((x) => x.kind === "word").map((x) => x.lower);
  const lastWord = last.kind === "word" ? last.lower : "";
  const n = next.lower;
  const inClause = words.slice(1).some((w) => OPENS_CLAUSE.has(w)) || h.some((x, q) => q > 1 && x.lower === "to" && h[q + 1]?.kind === "word" && isVerbWord(h[q + 1].lower));
  // "from 'X' [to Y]": a range is one phrase.
  if (next.kind === "word" && n === "to" && h.slice(-5).some((x) => x.lower === "from")) return "cut_phrase";
  // A verb's own complement ("Replace the line [with …]", "Turn the box [into …]") belongs to the heading.
  const needsPrep = COMPLEMENT_PREP[words[0] ?? ""];
  if (next.kind === "word" && needsPrep?.includes(n) && !words.slice(1).some((w) => needsPrep.includes(w))) return "cut_phrase";
  const after = s[end + 1];
  // "a brief side-by-side [or split-screen of …]": an "or"/"and" joining two words of one phrase; one joining two whole phrases or
  // clauses ("Show the box [or the brand name]", "[and keep …]") may be left out.
  if (next.kind === "word" && (n === "or" || n === "and")) {
    const a = after?.lower ?? "";
    return after && after.kind === "word" && !DETERMINER.has(a) && !isAction(a) && !baseOf(a) && !isParticiple(a) && !SUBORDINATOR.has(a) && !PREPOSITION.has(a) && a !== "then" ? "cut_phrase" : null;
  }
  if (next.kind === "word" && (CONJUNCTION.has(n) || SUBORDINATOR.has(n))) return null;
  // A time phrase led by an adverb ("…the can being used [immediately before the residue appears]") can be left out, as a time can.
  if (next.kind === "word" && PP_ADVERB.has(n) && after?.kind === "word" && (PREPOSITION.has(after.lower) || SUBORDINATOR.has(after.lower))) return null;
  // A word that says where or when, after a complete heading ("…mention of 'X' [earlier]"); inside a clause it is part of the clause
  // ("…the strip staining the teeth [temporarily]").
  // Inside a clause it may be left out after a verb that is whole without it ("how the two ingredients work [more clearly]"), not
  // after one that needs it ("frames look [more different]", "is spoken [cleanly]").
  if (next.kind === "word" && (DIRECTION.has(n) || isAdverbLike(n) || DEGREE.has(n))) return inClause && (isVerbEnd(h) || LINKING_VERB.has(lastWord.replace(/s$/, ""))) ? "cut_clause" : null;
  // A clause in the heading without its verb ("Tighten the exchange so the move [from … happens]").
  if (inClause && !clauseHasVerb(h)) return "cut_clause";
  if (inClause) {
    // A clause ends where the instruction's clause ends, or before a preposition after a word that is not its verb ("…signals the
    // shift [from …]", "…are clearly visible together [in …]"); never on a verb whose complement follows ("…benefit happens [with …]").
    if (next.kind === "word" && PREPOSITION.has(n) && n !== "of" && last.kind === "word" && !isVerbEnd(h)) return null;
    if (next.kind === "quote" && last.kind === "word" && !isVerbEnd(h) && !isParticiple(lastWord) && !DETERMINER.has(lastWord) && !PREPOSITION.has(lastWord) && !MODIFIER_END.has(lastWord)) return null;
    return "cut_clause";
  }
  if (next.kind === "word" && n === "of") return "cut_phrase";
  if (next.kind === "word" && PREPOSITION.has(n)) {
    // A past participle whose phrase follows ("the result already shown [in the headline]").
    if ((/ed$/.test(lastWord) || IRREGULAR_PARTICIPLE.has(lastWord)) && h.length > 3 && !RESULT_VERB.has(words[0] ?? "")) return "cut_phrase";
    // A participle in the heading with no preposition after it still needs its destination ("…a line linking the formula [to …]").
    const p = h.map((x, q) => (q > 0 && x.kind === "word" && isParticiple(x.lower) ? q : -1)).filter((q) => q >= 0).pop();
    if (DESTINATION.has(n) && p !== undefined && !h.slice(p + 1).some((x) => x.kind === "word" && PREPOSITION.has(x.lower))) return "cut_phrase";
    if (RELATIONAL.has(lastWord.replace(/s$/, ""))) return "cut_phrase";
    // An adjective that is incomplete without its preposition ("…larger relative [to the other lines]").
    if (NEEDS_PREP_ADJ.has(lastWord)) return "cut_phrase";
    if (PREDICATIVE.has(lastWord) && !RESULT_VERB.has(words[0] ?? "")) return "cut_phrase";
    return null;
  }
  // A quotation naming the noun the heading ends on ("the spoken line ['…']") may be left out; one a verb or participle needs may not.
  if (next.kind === "quote") return last.kind === "word" && !isParticiple(lastWord) && !isAction(lastWord) && !DETERMINER.has(lastWord) && !PREPOSITION.has(lastWord) && !MODIFIER_END.has(lastWord) ? null : "cut_phrase";
  // A participle phrase that describes a complete noun ("a note [clarifying that …]"), when it is one: the participle takes its own
  // object next. Otherwise the word is part of the noun ("brand [marking] visible").
  if (next.kind === "word" && isParticiple(n) && after && (after.kind === "quote" || after.kind === "num" || (after.kind === "word" && (DETERMINER.has(after.lower) || PREPOSITION.has(after.lower) || OPENS_CLAUSE.has(after.lower))))) return null;
  if (next.kind === "word" && (/ed$/.test(n) || IRREGULAR_PARTICIPLE.has(n)) && (!after || after.kind === "punct" || (after.kind === "word" && PREPOSITION.has(after.lower)))) return null;
  return "cut_phrase";
}
// Verbs and the preposition that introduces their own complement: "replace X with Y", "turn X into Y", "change X to Y".
const COMPLEMENT_PREP: Record<string, string[]> = { replace: ["with"], swap: ["for", "with"], change: ["to", "into"], turn: ["into"], convert: ["into", "to"], split: ["into"], group: ["into"], merge: ["into", "with"], combine: ["with", "into"], pair: ["with"], condense: ["into", "to"], break: ["into"] };

// Verbs that link a subject to the state that follows them.
const LINKING_VERB = new Set(["look", "seem", "appear", "become", "remain", "stay", "sound", "feel", "read", "get", "turn", "grow"]);
// Whether the heading's last clause (after its opener) has a verb of its own.
const BARE_VERB = new Set(["know", "see", "get", "hear", "read", "follow", "understand", "feel", "look", "land", "stay", "come", "go", "work", "sit", "appear", "remain", "become", "match", "seem", "sound", "connect", "notice", "recognise", "recognize", "find", "need", "want"]);
function clauseHasVerb(h: Tok[]): boolean {
  const at = h.map((x, q) => (q > 0 && x.kind === "word" && (OPENS_CLAUSE.has(x.lower) || (x.lower === "to" && h[q + 1]?.kind === "word" && isVerbWord(h[q + 1].lower))) ? q : -1)).filter((q) => q >= 0).pop();
  if (at === undefined) return true;
  const clause = h.slice(at + 1);
  if (h[at].lower === "to") return clause.length > 0;
  return clause.some((x, q) => {
    if (x.kind !== "word") return false;
    const prev = clause[q - 1];
    const afterDet = !!prev && prev.kind === "word" && (DETERMINER.has(prev.lower) || MODIFIER_END.has(prev.lower));
    return AUXILIARY.has(x.lower) || (!afterDet && (BARE_VERB.has(x.lower) || isAction(x.lower) || /[^s']s$/.test(x.lower) || /ed$/.test(x.lower))) || (q === 0 && ["how", "what", "why"].includes(h[at].lower));
  });
}

// Whether a clause in the heading ends on its verb: a verb Signal's instructions use, an auxiliary, "to" + verb, or a present-tense
// verb after its subject ("the benefit happens").
function isVerbEnd(h: Tok[]): boolean {
  const last = h[h.length - 1];
  const prev = h[h.length - 2];
  if (!last || last.kind !== "word") return false;
  const w = last.lower;
  if (AUXILIARY.has(w) || prev?.lower === "to" || (prev && AUXILIARY.has(prev.lower))) return true;
  if (prev && prev.kind === "word" && (DETERMINER.has(prev.lower) || MODIFIER_END.has(prev.lower) || PREPOSITION.has(prev.lower) || prev.lower.endsWith("'s"))) return false;
  return isAction(w) || (/[^s]s$/.test(w) && !!prev && prev.kind !== "punct" && !AUXILIARY.has(prev.lower) && !CONJUNCTION.has(prev.lower));
}

// What is wrong with a heading taken from an instruction: words taken out from between its words, or an end inside a phrase or
// clause. A heading not taken from the instruction (the model's own, or Signal's) is not judged here.
export function excerptProblems(heading: string, instruction: string): ExcerptProblem[] {
  // "peroxide / maximum" and "peroxide/maximum" are the same words: spacing around a slash never decides whether a heading is an excerpt.
  const slash = (t: string) => t.replace(/\s*\/\s*/g, "/");
  const h = tokenize(slash(heading));
  if (h.length < 2 || h[0].kind !== "word") return [];
  const s = tokenize(slash(plainInstruction(instruction)));
  const at = alignExcerpt(h, s);
  if (!at) return [];
  if ("deleted" in at) return at.deleted ? ["deleted_content"] : [];
  const b = boundaryProblem(h, s, at.end);
  return b ? [b] : [];
}

// Headings taken whole from the instruction: each change clause up to every place it can stop (a clause boundary, never inside a
// phrase), shortest first. Every one is a complete excerpt by construction, so there is always a faithful heading to fall back on.
export function faithfulHeadings(instruction: string): string[] {
  const out: string[] = [];
  for (const clause of partsOf(instruction).change) {
    const t = tokenize(clause);
    if (!t[0] || !isAction(t[0].lower)) continue;
    for (let e = 2; e <= Math.min(t.length, 26); e++) {
      // A heading is one clause: it never runs past a comma that opens another ("…, so viewers …", "…, making it …").
      if (t[e - 2]?.t === "," && t[e - 1].kind === "word" && (OPENS_CLAUSE.has(t[e - 1].lower) || SUBORDINATOR.has(t[e - 1].lower) || isParticiple(t[e - 1].lower))) break;
      if (t[e - 1].kind === "punct") continue;
      const h = finish(join(t.slice(0, e)));
      if (out.includes(h)) continue;
      if (headingProblems(h).length === 0 && excerptProblems(h, instruction).length === 0) out.push(h);
    }
  }
  return out;
}

// Whether a heading is about what the recommendation is about: one of its content words (after the verb) is in the instruction or
// the problem. A heading that names only general words cannot be judged and passes. Quotations in the source are left out, so a
// spoken line cannot vouch for a heading (production, 17 Dec: "Caption the key spoken lines" on an edit about a silent gap).
const GENERAL = new Set(["brief", "clear", "short", "small", "large", "larger", "smaller", "more", "less", "better", "key", "main", "visible", "screen", "on-screen", "text", "version", "part", "moment", "section", "creative", "video", "viewer", "viewers", "earlier", "later", "explicit", "plainly", "clearly", "directly", "easier", "intended", "specific", "whole", "single", "full"]);
const stemOf = (w: string) => w.toLowerCase().replace(/['’]s$/, "").replace(/(?:ies)$/, "y").replace(/(?<=[a-z]{3})(?:es|s)$/, "");
const contentWords = (t: string): string[] =>
  (t.replace(/\bCTAs?\b/g, "call to action").toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []).flatMap((w) => (w.includes("-") ? [w, ...w.split("-").filter((x) => x.length >= 3)] : [w])).filter((w) => !DETERMINER.has(w) && !PREPOSITION.has(w) && !CONJUNCTION.has(w) && !SUBORDINATOR.has(w) && !AUXILIARY.has(w) && !DEGREE.has(w) && !GENERAL.has(w));
// Kinds of edit, so a heading written apart from its instruction can be checked to ask for the same kind ("Tighten the stretch" on
// an edit that says "Vary the visual" asks for something else). A verb outside every kind is not judged.
const ACTION_FAMILY: Record<string, string[]> = {
  add: ["add", "include", "insert", "introduce", "show", "display", "put", "overlay", "caption", "subtitle", "feature", "present", "state", "say", "mention", "name", "label", "write", "spell", "bring", "restate", "repeat", "recap", "summarise", "summarize", "fill", "reveal", "flash"],
  reduce: ["remove", "delete", "drop", "cut", "trim", "shorten", "tighten", "condense", "compress", "close", "reduce", "lose", "speed", "declutter", "simplify"],
  move: ["move", "bring", "shift", "place", "reposition", "raise", "lower", "lift", "push", "pull", "relocate", "front-load", "frontload", "lead", "open", "start", "position", "nudge", "slide"],
  change: ["replace", "rewrite", "reword", "rephrase", "change", "swap", "adjust", "vary", "alter", "update", "fix", "correct", "revise", "make", "turn", "clarify", "distinguish", "align", "match", "tie", "link", "connect"],
  emphasise: ["increase", "enlarge", "emphasise", "emphasize", "highlight", "boost", "brighten", "sharpen", "strengthen", "reinforce", "make", "bold", "thicken", "underline"],
  extend: ["hold", "extend", "lengthen", "slow", "linger", "keep", "pause", "give"],
  film: ["reshoot", "re-shoot", "film", "shoot", "record", "re-record", "rerecord", "frame", "angle", "crop", "zoom", "reframe", "re-edit", "recut"],
  support: ["support", "cite", "source", "attribute", "substantiate", "back", "prove", "qualify", "display", "show", "add"],
};
function familiesOf(verb: string): Set<string> {
  const v = verb.toLowerCase();
  return new Set(Object.entries(ACTION_FAMILY).filter(([, vs]) => vs.includes(v)).map(([f]) => f));
}
// Whether a heading asks for the same kind of edit as the instruction (any of its change clauses). Unknown verbs are not judged.
// Kinds that can describe the same edit: adding a caption reinforces a message; showing something earlier moves it.
const COMPATIBLE: string[][] = [["add", "emphasise", "support"], ["add", "move"], ["change", "emphasise"], ["film", "add"], ["extend", "move"]];
export function sameKindOfEdit(heading: string, instruction: string): boolean {
  // A heading that says what to keep ("Keep the disclosure fully legible") is the safeguard on an edit, not a kind of edit.
  if (PRESERVE.has(tokenize(heading)[0]?.lower ?? "")) return true;
  const hv = familiesOf(tokenize(heading)[0]?.lower ?? "");
  if (hv.size === 0) return true;
  const iv = new Set(partsOf(instruction).change.flatMap((c) => [...familiesOf(tokenize(c)[0]?.lower ?? "")]));
  if (iv.size === 0) return true;
  return [...hv].some((f) => iv.has(f) || COMPATIBLE.some((g) => g.includes(f) && g.some((x) => iv.has(x))));
}
export function headingConsistent(heading: string, source: string): boolean {
  const words = contentWords(heading.replace(/^\S+\s+(?:or\s+\S+\s+)?/, "")).filter((w) => !GENERAL.has(w));
  if (words.length === 0) return true;
  const plain = source.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|(?<![\w])'(?:[^']|'(?=[A-Za-z]))+?'(?![A-Za-z])/g, " ");
  const have = new Set(contentWords(plain).map(stemOf));
  const prefixes = new Set([...have].filter((w) => w.length >= 5).map((w) => w.slice(0, 5)));
  return words.some((w) => have.has(stemOf(w)) || (stemOf(w).length >= 5 && prefixes.has(stemOf(w).slice(0, 5))));
}

export type HeadingCandidate = { text: string; source: HeadingSource | "existing" };

// The heading shown, chosen from every candidate (the model's, the earlier method's, the one built from the instruction's parts): the
// complete ones only; among those, the most specific within a readable length. A category heading is used only when no complete
// action exists, and the choice says so (fallback: true).
// The model's heading with what it should not carry removed rather than refused: a time ("earlier than 0:58" → "earlier", "around
// 0:03-0:08" → nothing). Signal states times beside the heading, not in it.
export function normaliseModelHeading(h: string): string {
  return finish(
    h
      .replace(/\s+(earlier|later|sooner)\s+than\s+(?:the\s+)?\d{1,2}:\d{2}\b/gi, " $1")
      .replace(/\s*\(?\b(?:around|at|from|between|by|before|after|until|during|in|near)\s+(?:the\s+)?\d{1,2}:\d{2}(?:\s*(?:[-–]|to|and)\s*\d{1,2}:\d{2})?s?\)?/gi, "")
      .replace(/[.!?]+$/, "")
  );
}
// A model heading may open on any plain verb (it was asked for an imperative); the closed classes still cannot open one.
export function modelProblems(h: string): HeadingProblem[] {
  const first = tokenize(h).find((x) => x.kind === "word")?.lower ?? "";
  const plausibleVerb = /^[a-z][a-z-]{2,}$/.test(first) && !DETERMINER.has(first) && !PREPOSITION.has(first) && !CONJUNCTION.has(first) && !SUBORDINATOR.has(first) && !AUXILIARY.has(first) && !/(?:ing|ed|ly)$/.test(first);
  return headingProblems(h).filter((p) => !(p === "no_action" && plausibleVerb));
}

export function chooseHeading(candidates: HeadingCandidate[], instruction: string, criteria: string[] = [], support = ""): { heading: string; source: HeadingCandidate["source"]; fallback: boolean } | null {
  const scored = candidates
    .filter((c) => c.text && c.text.trim())
    .map((c) => {
      const text = c.source === "model" ? normaliseModelHeading(c.text) : finish(c.text.replace(/[.!?]+$/, ""));
      const problems = c.source === "model" ? modelProblems(text) : headingProblems(text);
      const category = isCategoryHeading(text, criteria);
      const words = text.split(/\s+/).length;
      const toks = tokenize(text);
      const headTok = toks.filter((x) => x.kind === "word" || x.kind === "quote").pop();
      const vague = !!headTok && headTok.kind === "word" && VAGUE_HEAD.has(headTok.lower.replace(/s$/, "")) && (words <= 4 || PREPOSITION.has(toks[toks.length - 2]?.lower ?? ""));
      // The model's heading may draw on the finding's problem as well as its edit; its words must come from one of them.
      // The model wrote its heading to stand alone, so it is judged on whether it is about this edit, not on sharing its words; a
      // heading taken from the instruction must be whole: nothing taken out from between its words, no end inside a phrase or clause.
      const supported = c.source === "model" ? headingConsistent(text, `${instruction} ${support}`) && sameKindOfEdit(text, instruction) : excerptProblems(text, instruction).length === 0;
      let score = Math.min(specificity(text), 8) * 3;
      // A heading names what to change: one that ends on a general noun ("Add a brief on-screen note") loses to one that says which.
      // Vague only when nothing before it says which ("a brief on-screen note", not "the colour-wheel/PAP+ section").
      const lastIdx = toks.lastIndexOf(headTok!);
      let q = lastIdx - 1;
      while (q >= 0 && toks[q].kind === "word" && (MODIFIER_END.has(toks[q].lower) || GENERAL.has(toks[q].lower) || ["burned-in", "reminder", "summary", "text", "bridging", "connecting", "recap"].includes(toks[q].lower))) q--;
      const endsVague = !!headTok && headTok.kind === "word" && VAGUE_HEAD.has(headTok.lower.replace(/s$/, "")) && (q < 0 || (toks[q].kind === "word" && (DETERMINER.has(toks[q].lower) || isAction(toks[q].lower))));
      if (words < 4) score -= 8;
      if (words > 14) score -= (words - 14) * 3;
      if (vague || endsVague) score -= 15;
      if (toks.some((x) => x.kind === "quote" && x.t.split(/\s+/).length > 7)) score -= 3;
      // Readable at a glance: a heading over about 80 characters loses to a complete shorter one.
      if (text.length > 80) score -= 6 + Math.floor((text.length - 80) / 6) * 2;
      // The model wrote its heading to stand alone (assess prompt 5): when it is whole and about this edit, it comes first.
      if (c.source === "model") score += 12;
      if (c.source === "existing") score += 6;
      return { text, source: c.source, ok: problems.length === 0 && !category && supported, category, score };
    });
  const ok = scored.filter((c) => c.ok).sort((a, b) => b.score - a.score);
  if (ok.length) return { heading: ok[0].text, source: ok[0].source, fallback: false };
  const category = scored.find((c) => c.category && headingProblems(c.text).length === 0);
  return category ? { heading: category.text, source: category.source, fallback: true } : null;
}
