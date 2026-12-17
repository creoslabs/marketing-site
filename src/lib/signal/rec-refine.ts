// The last step before a revision brief is shown: safeguards, reconciliation, consolidation and ordering.
//
// Runs on every report read (the signed-in report, the share link, the PDF), for 2.x and 3.0.0 analyses alike, on the recommendations
// already built from the stored analysis. Deterministic and pure: no model call, no query, nothing stored is changed. Because it runs
// at read time, analyses made before it existed are shown with the same safeguards as new ones.
//
// In order:
//   1. Text      internal evidence ids ([S27], [F@60], [T@0#1], X:file) become readable moments; unresolved template text is removed.
//   2. Disclosures and claims
//                A recommendation may never make a disclaimer, qualifying statement or commercial-relationship disclosure smaller,
//                shorter, less visible or reworded away. Such an instruction is replaced by one that keeps the disclosure and improves its
//                position or contrast. An instruction that introduces a claim (clinical, scientific, lab, expert, certification,
//                statistic, guarantee) Signal did not observe in the creative is made conditional on verified substantiation. Advice to
//                make a claim more absolute is replaced. Signal never presents this as legal approval.
//   3. Objective A call to action that asks for a response on an awareness or engagement campaign becomes conditional and optional.
//   4. Duplicates
//                Two recommendations for the same element, the same kind of change and overlapping moments are one editing task. They are
//                merged, keeping every placement and any placement-specific wording.
//   5. Contradictions
//                Opposing changes to the same element at overlapping moments (bigger and smaller, add and remove, shorter and longer,
//                earlier and later) are never both shown. Different placements needing different treatment become one recommendation
//                with placement-specific guidance; otherwise the better-supported one is kept and the other is recorded on it.
//   6. Priority  Each recommendation is placed in one of five tiers (technical blocker, material weakness, placement improvement,
//                refinement, optional) and ordered by tier, priority and the strength of its evidence. Anything that does not address a
//                scored weakness is marked optional, so it never reads as a route to a higher score.
//   7. Titles    A short editorial title (under 70 characters) that never ends mid-phrase and never carries a placement list.

import { buildHeading, chooseHeading, excerptProblems, faithfulHeadings, headingConsistent, headingProblems, isCategoryHeading, modelProblems, normaliseModelHeading, sameKindOfEdit, type HeadingCandidate } from "./rec-heading";
import { isPlacementCriterion, PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { formatClock } from "@/app/signal/format";
import type { Assessment, StrategicStatus } from "@/app/signal/methodology";
import type { Recommendation, RecommendationAction } from "@/app/signal/presentation";
import { CATEGORIES } from "@/lib/signal/v3/config";
import { sentenceProblems, sentencesOf, tidyRefs } from "@/lib/signal/editorial";
import { CRITERION_REGISTRY } from "@/lib/signal/criterion-registry";

// ---------------------------------------------------------------------
// Tiers
// ---------------------------------------------------------------------

export type RecTier = 1 | 2 | 3 | 4 | 5;
export const REC_TIER_LABEL: Record<RecTier, string> = {
  1: "Technical blocker",
  2: "Material weakness",
  3: "Placement improvement",
  4: "Refinement",
  5: "Optional",
};

export type RefineContext = {
  // The primary placement's assessment: what each criterion was rated.
  assessment: Assessment;
  // Every placement's assessment, so a criterion weak on any placement counts.
  assessments?: Assessment[];
  objective?: string | null;
  durationSeconds?: number | null;
  // Text the analysis observed in the creative (on-screen text, transcript, evidence lines). A claim found here is the creative's own.
  corpus?: string;
  // Transcript segments, so a reference to one ([S3]) can be given its moment.
  transcript?: { start: number; end: number; text: string }[];
  // Text the transcriber wrote that could not be confirmed as speech (v3/speech-quality.ts). A recommendation that quotes it is founded
  // on something the creative may never say, and is withheld; an evidence line quoting it is dropped.
  uncertainSpeech?: string[];
  // Where that text was (seconds). A recommendation about speech in one of these stretches rests on it even when it does not quote it
  // ("From 0:50 onward, keep the narration relevant rather than switching to unrelated phrases"), and is withheld too.
  uncertainSpans?: { start: number; end: number }[];
  // A still image or a carousel has no timeline, sound or edit: no timestamps, and no advice that only a video can take.
  format?: "video" | "static" | "carousel";
  // The file has no audio track or is silent: spoken audio is a choice to test, never a required correction.
  silent?: boolean;
  // The creative is deliberately produced (animation, motion graphics, product-only): adding a presenter is a different concept to test.
  deliberateStyle?: boolean;
};

// Instructions that only fit a different creative than the one analysed. They become optional and conditional, never corrections.
const ADDS_SPOKEN = /\b(?:add|introduce|include|record|layer)\b[^.]{0,30}?\b(?:voice\s?-?over|vo|narration|spoken (?:line|audio|intro|hook)|dialogue|a (?:presenter|creator) (?:saying|speaking))\b/i;
const ADDS_PERSON = /\b(?:add|introduce|include|cut to|feature|open (?:on|with))\b[^.]{0,30}?\b(?:a (?:face|person|presenter|creator|founder|talking head|host)|(?:real )?people|ugc|talking[- ]head|on-camera (?:presenter|talent))\b/i;

export type RefineNote = { code: "DISCLOSURE_PROTECTED" | "CLAIM_CONDITIONAL" | "ABSOLUTE_CLAIM" | "OBJECTIVE_CTA" | "MERGED" | "CONTRADICTION" | "STRONG_ALREADY" | "OPTIONAL_REASON" | "FORMAT" | "SPATIAL" | "CONTEXT" | "UNCONFIRMED_SPEECH" | "CONSOLIDATED" | "TITLE_FALLBACK" | "CLASSIFICATION_FIXED" | "NO_ACTION"; message: string; recId: string };

// The version of the checks below (titles, classification, consolidation, editorial validation). Recorded with each analysis's quality
// diagnostics so a recurring problem can be traced to the rules that were in force; it changes how a report reads, never its scores.
// 2026-12-17.1: headings built from the instruction's change and checked by one grammar check (rec-heading.ts, SIG-030); quote-aware
// sentences and reference handling (SIG-031); per-placement length advice (SIG-033); prioritised safe-zone elements (SIG-020). The
// rules of 8478467 and a4b03a9 had kept 2026-12-16.1 (SIG-028).
export const VALIDATION_VERSION = "2026-12-17.2";

// ---------------------------------------------------------------------
// 1. Readable text
// ---------------------------------------------------------------------

const X_LABEL: Record<string, string> = {
  file: "the file measurements",
  audio: "the audio measurement",
  speech: "the transcript",
  cuts: "the measured cuts",
  motion: "the measured movement",
  understanding: "Signal's reading of the creative",
};
const MOMENT_WORDS: Record<string, string> = {
  firstHook: "the first hook",
  firstProduct: "the product's first appearance",
  firstBrand: "the brand's first appearance",
  primaryMessage: "the primary message",
  valueProposition: "the value proposition",
  offer: "the offer",
  cta: "the call to action",
};
const ID = String.raw`(?:F@\d+|T@\d+#\d+|S\d+|M:[A-Za-z]+|X:[a-z]+)`;
// Ids in a list: "F@1, F@2", "F@1; F@2", "F@1 and F@2", "F@1, and F@2", with a stray separator allowed before the close (production,
// 17 Dec: "(F@43, F@49, F@56,)" was left for a later pass, which broke the bracket).
const ID_SEP = String.raw`(?:\s*[,;/]\s*(?:and\s+)?|\s+and\s+)`;
const GROUP = new RegExp(String.raw`\s*[\[(]\s*${ID}(?:${ID_SEP}${ID})*\s*[,;]?\s*[\])]`, "g");
// Ids followed by the text they point to: "(F@47: 'strength')".
const LABELLED_GROUP = new RegExp(String.raw`\s*\(\s*(${ID}(?:${ID_SEP}${ID})*)\s*[:,]?\s*((?:'[^']*'|‘[^’]*’|“[^”]*”|"[^"]*"))\s*\)`, "g");
const BARE = new RegExp(String.raw`(?<![\w@#:])(F@\d+|T@\d+#\d+|M:[A-Za-z]+|X:[a-z]+)(?![\w@#])`, "g");

function timeOfId(id: string, transcript?: RefineContext["transcript"]): number | null {
  const f = id.match(/^F@(\d+)$/) ?? id.match(/^T@(\d+)#\d+$/);
  if (f) return Number(f[1]);
  const s = id.match(/^S(\d+)$/);
  if (s && transcript) return transcript[Number(s[1]) - 1]?.start ?? null;
  return null;
}

function phraseOfId(id: string, transcript?: RefineContext["transcript"]): string {
  if (/^F@/.test(id)) return `the frame at ${formatClock(timeOfId(id)!)}`;
  if (/^T@/.test(id)) return `the on-screen text at ${formatClock(timeOfId(id)!)}`;
  const s = id.match(/^S(\d+)$/);
  if (s) {
    const t = timeOfId(id, transcript);
    return t == null ? "the transcript" : `the line said at ${formatClock(t)}`;
  }
  const m = id.match(/^M:(\w+)$/);
  if (m) return MOMENT_WORDS[m[1]] ?? "a recorded moment";
  const x = id.match(/^X:(\w+)$/);
  if (x) return X_LABEL[x[1]] ?? "Signal's measurements";
  return id;
}

// Removes every internal reference from text a person reads. A bracketed list of ids becomes the moments they point to, or nothing.
// Transcript segment ids ("S3", "S13-S17", "S20/S12", "fruit-S15") as the moments they point to. Only with the transcript in hand: a
// call without it (an early repair) leaves them for the one that has it. A segment that cannot be found is removed, never guessed. A
// model or product name ("Galaxy S23 Ultra", "Samsung S24") is not an id: an S-number after a capitalised word, or before one, stays.
const SEG_LEAD = /(?:^|[^\w@#.])$/;
const FUNCTION_WORD = /^(?:At|In|From|During|Around|By|See|After|Before|Between|Line|Lines|Segment|Segments|And|Or|Per|E\.g\.?|I\.e\.?)$/;
function isModelName(all: string, offset: number, length: number): boolean {
  const before = all.slice(0, offset).match(/([A-Za-z][\w-]*)\s*$/)?.[1] ?? "";
  const after = all.slice(offset + length).match(/^\s+([A-Za-z][\w-]*)/)?.[1] ?? "";
  return (/^[A-Z]/.test(before) && !FUNCTION_WORD.test(before)) || /^(?:Ultra|Plus|Pro|Max|Mini|FE|Edge|Lite|Series)$/.test(after);
}
// Marks where an unresolvable id was taken out, so the clean-up below only touches those places.
const GONE = "\u0000";
export function resolveSegmentRefs(text: string, transcript: { start: number; end: number }[]): string {
  const seg = (n: string) => transcript[Number(n) - 1] ?? null;
  // "explained-S4", "fruit-S15": an id joined to the word before it reads as a moment after that word.
  text = text.replace(/([a-z])-(S\d{1,3})(?![\w])/g, "$1 at $2");
  const span = (a: number, b: number) => (a === b ? formatClock(a) : `${formatClock(a)}–${formatClock(b)}`);
  let s = text.replace(/S(\d{1,3})\s*[-–]\s*S(\d{1,3})(?![\w])/g, (m, a: string, b: string, off: number, all: string) => {
    if (!SEG_LEAD.test(all.slice(0, off)) || isModelName(all, off, m.length)) return m;
    const x = seg(a);
    const y = seg(b);
    return x && y ? span(Math.min(x.start, y.start), Math.max(x.end, y.end)) : GONE;
  });
  s = s.replace(/S\d{1,3}(?:\s*(?:\/|,|&|\band\b)\s*S\d{1,3})+(?![\w])/g, (m, off: number, all: string) => {
    if (!SEG_LEAD.test(all.slice(0, off)) || isModelName(all, off, m.length)) return m;
    const times = [...new Set((m.match(/\d{1,3}/g) ?? []).map((n) => seg(n)?.start).filter((t): t is number => t != null))].sort((p, q) => p - q).map(formatClock);
    return times.length === 0 ? GONE : times.length === 1 ? times[0] : `${times.slice(0, -1).join(", ")} and ${times[times.length - 1]}`;
  });
  // A single id, with the preposition before it ("at S40"): kept with the moment, or removed with the id when there is none.
  s = s.replace(/(\b(?:at|from|in|during|around|by)\s+)?S(\d{1,3})(?![\w])/gi, (m, prep: string | undefined, n: string, off: number, all: string) => {
    if (!/^(?:\S+\s+)?S/.test(m) || /s\d/.test(m.slice(-n.length - 1, -n.length))) return m;
    const idAt = off + (prep?.length ?? 0);
    if (!SEG_LEAD.test(all.slice(0, idAt)) || isModelName(all, idAt, m.length - (prep?.length ?? 0))) return m;
    const x = seg(n);
    return x ? `${prep ?? ""}${formatClock(x.start)}` : GONE;
  });
  // What removing an unresolvable id can leave: a word that led to it ("the phrasing of."), a possessive ("'s phrasing"), "fruit-",
  // "at ,", "(, 'quote')", an empty bracket. Only where an id was removed: "what it is made of." elsewhere is left as written.
  s = s
    .replace(new RegExp(String.raw`,?\s*\b(?:of|with|to|than|as|like|for|on|in|at|from|during|around|by|between|and|or|per|via|see|according to)\s*${GONE}(?=\s*(?:[,.;:)]|$))`, "gi"), "")
    .replace(new RegExp(`${GONE}['’]s\\b\\s*`, "g"), "")
    .replace(new RegExp(String.raw`\s*${GONE}`, "g"), "");
  return s.replace(/(\w)-(?=[\s,)])/g, "$1").replace(/\(\s*[,;]\s*/g, "(").replace(/\s+at\s+(?=[,.;)])/g, "").replace(/\(\s*\)/g, "");
}

export function humaniseRefs(text: string, transcript?: RefineContext["transcript"], opts: { still?: boolean } = {}): string {
  if (!text) return text;
  // A run of text blocks in one frame ("T@0#1-#7", "T@3#2-T@3#5") is one reference to that frame's text, never "…at 0:00-#7". A still
  // image has no time: its text and its picture are named without one.
  // The second number may be written without its "#" ("T@0#9-11", production 17 Dec: it became "the on-screen text at 0:00-11", then
  // "the on-screen text-11" once a still's time was removed).
  text = text.replace(/(?<![\w@#:])T@(\d+)#\d+\s*[-–]\s*(?:T@\d+)?#?\d+(?![\w@#:])/g, (_m, t: string) => (opts.still ? "the on-screen text" : `the on-screen text at ${formatClock(Number(t))}`));
  if (opts.still) text = text.replace(/(?<![\w@#:])T@\d+#\d+(?![\w@#])/g, "the on-screen text").replace(/(?<![\w@#:])F@\d+(?![\w@#])/g, "the image");
  // A range of frames ("F@1-F@5") is one span of time, not two phrases ("the frame at 0:01-the frame at 0:05").
  let s = text.replace(/(?<![\w@#:])(?:the frame at\s+)?F@(\d+)\s*[-–]\s*(?:the frame at\s+)?F@(\d+)(?![\w@#])/g, (_m, a: string, b: string) => `${formatClock(Number(a))}–${formatClock(Number(b))}`);
  // Ids that label a quotation keep it: "(F@47: 'strength')" is "(at 0:47, 'strength')", or "('strength')" when the moment is given.
  s = s.replace(LABELLED_GROUP, (m, ids: string, quote: string) => {
    if (!transcript && /\bS\d/.test(ids)) return m;
    const g = replaceGroup(`(${ids})`).trim();
    return g.startsWith("(at ") ? ` ${g.slice(0, -1)}, ${quote})` : ` (${quote})`;
  });
  // A bracket of ids that names only moments the sentence already gives is removed, and with it the word that introduced it ("…against
  // the dark background, per (F@11, T@11#2)." was "…background, per.", SIG-005).
  // "see" is a reference's introducer only after a comma ("…, see (F@12)"); "easier to see (F@59)" keeps its verb (SIG-031).
  s = s.replace(new RegExp(String.raw`((?:,\s*\b(?:per|see|via)|,?\s*\b(?:according to|as (?:seen|shown|noted|recorded) (?:in|at|by)))\s*)?(${GROUP.source})`, "g"), (_m, lead: string | undefined, group: string) => {
    // "per", "see", "via" introduce the reference itself: the moment it leaves stands on its own ("…each (at 0:54)", not "…each, per (at 0:54)").
    return replaceGroup(group);
  });
  function replaceGroup(group: string): string {
    if (opts.still) return "";
    const ids = group.match(new RegExp(ID, "g")) ?? [];
    // Segment ids wait for a call that has the transcript (above), rather than being dropped here.
    if (!transcript && ids.some((id) => /^S\d+$/.test(id))) return group;
    const times = [...new Set(ids.map((id) => timeOfId(id, transcript)).filter((t): t is number => t != null))].sort((a, b) => a - b);
    const labels = times.map((t) => formatClock(t)).filter((l) => !text.includes(l));
    return labels.length ? ` (at ${labels.join(", ")})` : "";
  }
  s = s.replace(BARE, (id) => phraseOfId(id, transcript));
  // Segment ids outside a bracketed list: ranges, lists and single ids.
  if (transcript) s = resolveSegmentRefs(s, transcript);
  // Unresolved template variables and stray internals.
  s = s.replace(/\{\{[^}]*\}\}|\$\{[^}]*\}|<%[^%]*%>/g, "").replace(/\b(?:undefined|NaN)\b/g, "").replace(/\[object Object\]/g, "");
  // Ids resolved one by one inside a bracket leave "( (at 0:57), (at 1:00))": read as one plain moment list.
  // A text block's internal number written into a sentence ("the on-screen text-9"): the reader is told only that it is on-screen text.
  s = s.replace(/\b(the on-screen text|on-screen text)-\d+\b/gi, "$1").replace(/\b(?:text|frame|segment|block)-\d+\b/gi, (m) => (/^text/i.test(m) ? "the on-screen text" : "the frame"));
  return tidyRefs(s.replace(/\(\s*\)|\[\s*\]/g, "").replace(/\s+([,.;:!?])/g, "$1").replace(/\s{2,}/g, " ").trim());
}

// ---------------------------------------------------------------------
// 2. Disclosures, claims
// ---------------------------------------------------------------------

const DISCLOSURE_TERM = String.raw`(?:legal (?:disclaimers?|copy|text|line|super|notice)|disclaimers?|disclosures?|fine print|small print|terms(?: (?:and|&) conditions)?|t&cs?|qualif(?:ier|iers|ying (?:statement|text|line|copy|wording))|asterisk(?:ed)?(?: (?:text|note|line))?|results (?:may|can) vary|individual results|paid partnership(?: label| tag)?|sponsored(?: label| tag)?|#ad|ad label|affiliate(?: [a-z]+){0,2}|gifted|in partnership with|partner(?:ship)? (?:label|tag|disclosure)|promotional (?:label|tag)|commission(?: disclosure)?)`;
const DISCLOSURE = new RegExp(String.raw`\b${DISCLOSURE_TERM}`, "i");
const COMMERCIAL = /\b(?:paid partnership|sponsored|#ad|ad label|affiliate|gifted|in partnership with|partner(?:ship)?|promotional|commission)\b/i;
const WEAKEN_VERB = String.raw`(?:shrink|make|reduce|minimi[sz]e|remove|delete|drop|hide|obscure|fade(?: out)?|tone down|de-?emphasi[sz]e|lower|crop(?: out)?|take out|cut(?: out)?|tuck(?: away)?|shorten|simplify|replace|rename|relabel|swap|rewrite|reword|change|trim)`;
const SMALLER = /\b(?:smaller|less (?:prominent|visible|noticeable|obvious)|subtler|fainter|thinner|lighter|shorter|briefer|quieter|more subtle|out of (?:view|frame|the way)|off[- ]?screen)\b/i;
const IMPROVE = /\b(?:contrast|legib\w*|readab\w*|more visible|visibility|larger|bigger|increase|enlarge|bolder|clear of|above|inside the safe|within the safe|higher|longer|hold)\b/i;
// A verb that only acts on something next to the disclosure ("remove the clutter behind the disclaimer") is not acting on it.
const BESIDE = /\b(?:around|near|behind|beside|next to|competing with|over|under|from|that (?:covers|overlaps))\b/i;

function disclosureObject(sentence: string): { term: string } | null {
  const re = new RegExp(String.raw`\b(${WEAKEN_VERB})\b((?:\W+\w+){0,6}?)\W+(${DISCLOSURE_TERM})`, "ig");
  for (const m of sentence.matchAll(re)) {
    const verb = m[1].toLowerCase();
    const between = m[2] ?? "";
    if (BESIDE.test(between)) continue;
    const term = m[3];
    const after = sentence.slice((m.index ?? 0) + m[0].length);
    if (/^(?:make|lower|change|trim)$/.test(verb)) {
      // "make the disclaimer smaller", "lower the disclaimer's opacity", "change the disclaimer to ..." need the weakening word to follow.
      if (verb === "make" && !SMALLER.test(after.slice(0, 50))) continue;
      if (verb === "lower" && !/\b(?:opacity|contrast|size|prominence|visibility)\b/i.test(`${between} ${after.slice(0, 40)}`)) continue;
      if (verb === "change" && IMPROVE.test(after.slice(0, 60))) continue;
    }
    if (/^(?:replace|rename|relabel|swap|rewrite|reword|change)$/.test(verb)) {
      // Replacing a disclosure with wording that still discloses the same relationship keeps it.
      const replacement = after.match(/\b(?:with|to|for|into)\b\s+(.{0,80})/i)?.[1] ?? "";
      if (replacement && (COMMERCIAL.test(term) ? COMMERCIAL.test(replacement) : DISCLOSURE.test(replacement))) continue;
      if (verb === "change" && !replacement) continue;
    }
    if (/^(?:simplify|shorten|trim|reword|rewrite)$/.test(verb) && IMPROVE.test(after.slice(0, 40)) && !SMALLER.test(after)) continue;
    return { term };
  }
  // "Make the disclaimer smaller", "the disclaimer could be less prominent", "move the T&Cs off-screen".
  const near = new RegExp(String.raw`\b(${DISCLOSURE_TERM})\b(?:\W+\w+){0,5}?\W+(?:smaller|less (?:prominent|visible|noticeable)|subtler|fainter|out of (?:view|frame)|off[- ]?screen)`, "i").exec(sentence);
  if (near) return { term: near[1] };
  return null;
}

// Whether an instruction would weaken a disclaimer, qualifier or disclosure. Exported for tests.
export function weakensDisclosure(text: string): { term: string } | null {
  for (const s of text.split(/(?<=[.!?;])\s+/)) {
    const hit = disclosureObject(s);
    if (hit) return hit;
  }
  return null;
}

const describeDisclosure = (term: string) => {
  const t = term.toLowerCase();
  if (COMMERCIAL.test(t)) return "commercial-relationship disclosure";
  if (/qualif|asterisk|results (?:may|can) vary|individual results/.test(t)) return "qualifying statement";
  if (/terms|t&c/.test(t)) return "terms";
  return "disclaimer";
};

const DISCLOSURE_RESOLVED = "Retain the full disclosure wording and duration. Increase its size and contrast where necessary so it remains legible on mobile.";

export function protectedDisclosureAction(term: string): string {
  const what = describeDisclosure(term);
  // Preserving a disclosure means never weakening it, not freezing it at a size that is hard to read.
  return `Retain the full ${what} wording and its time on screen, and never reduce its size or contrast. If it is hard to read, increase its size and contrast so it stays legible on mobile.`;
}

// Advice that would make a claim more absolute than the evidence supports.
const ABSOLUTE = [
  /\b(?:remove|drop|delete|cut|lose)\b[^.]{0,40}\b(?:may|might|could|can help|up to|helps?|results (?:may|can) vary|qualif\w*|hedg\w*|caveat\w*)\b/i,
  /\b(?:make|state|rewrite|turn|reword|phrase)\b[^.]{0,40}\b(?:claims?|promises?|benefits?|results?)\b[^.]{0,30}\b(?:definitive|absolute|certain|guarantee\w*|unconditional|without (?:qualification|caveats?))\b/i,
];
export function makesClaimAbsolute(text: string): boolean {
  return ABSOLUTE.some((re) => re.test(text)) && /\b(?:claim|benefit|result|promise|may|might|could|up to|qualif|hedg|caveat|vary)\w*/i.test(text);
}

const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? `${t.charAt(0).toLowerCase()}${t.slice(1)}` : t);

// Claims a recommendation may suggest only when the creative already makes them, or with verified substantiation. A claim counts as
// the creative's own only when the creative makes the CLAIM, not when one of its words appears: a person in a lab coat is not evidence
// that anything was "tested in our in-house lab". Statistics match on the number itself.
type ClaimKind = "testing" | "clinical" | "expert" | "credential" | "statistic" | "guarantee" | "outcome" | "comparative" | "testimonial" | "offer" | "ingredient" | "placeholder";
type ClaimRule = { kind: ClaimKind; re: RegExp; inCorpus: (match: string, corpus: string) => boolean };
const sameClaim = (re: RegExp) => (_m: string, corpus: string) => re.test(corpus);
const CLAIMS: ClaimRule[] = [
  // Testing of any kind the creative does not already state: independent, third-party, in-house or lab testing, a test reference.
  { kind: "testing", re: /\b(?:independent(?:ly)?|third[- ]party|in[- ]house|lab(?:oratory)?)\b[^.]{0,24}?\b(?:test(?:ed|ing|s)?|stud(?:y|ies)|trials?|verified|research|results?)\b|\btested in[- ]house\b|\b(?:test|lab|study|trial)\s+(?:reference|result|data|callout|badge|claim|finding)s?\b/i, inCorpus: sameClaim(/\b(?:independent(?:ly)?|third[- ]party|in[- ]house|lab(?:oratory)?)\b[^.]{0,24}?\btest(?:ed|ing|s)?\b|\btested in[- ]house\b/i) },
  // A measured result the analysis never recorded: a stain-removal measurement, an efficacy figure, a result percentage.
  { kind: "outcome", re: /\b(?:stain[- ]removal|whitening|efficacy|effectiveness|results?|shade|before[- ]and[- ]after)\s+(?:measurement|figure|percentage|data|score|rate|metric)s?\b|\b(?:specific|measured|quantified)\s+(?:result|outcome|improvement|measurement)s?\b/i, inCorpus: () => false },
  // A professional's qualifications or credentials added to the creative.
  { kind: "expert", re: /\b(?:credentials?|qualifications?|BDS|DDS|DMD|board[- ]certified|registered (?:dentist|pharmacist|dietitian|nurse)|years of (?:experience|practice))\b/i, inCorpus: sameClaim(/\b(?:BDS|DDS|DMD|board[- ]certified|registered (?:dentist|pharmacist|dietitian|nurse)|years of (?:experience|practice)|qualifications?)\b/i) },
  // Scarcity and urgency are promotional conditions: only the ones the brand is actually running.
  { kind: "offer", re: /\b(?:limited (?:stock|edition|supply|time)|selling (?:out )?fast|only \d+ left|while (?:stocks?|supplies) last|last chance|ends (?:today|tonight|soon|midnight)|urgency|scarcity|countdown)\b/i, inCorpus: sameClaim(/\b(?:limited (?:stock|edition|supply|time)|selling (?:out )?fast|only \d+ left|while (?:stocks?|supplies) last|last chance|ends (?:today|tonight|soon|midnight)|countdown)\b/i) },
  // Rankings and superlatives about the brand or product.
  { kind: "credential", re: /(?:#\s?1\b|\bno\.\s?1\b|\bnumber one\b|\b(?:best|top)[- ](?:selling|rated|reviewed)\b|\bmost (?:popular|trusted|recommended)\b|\bleading brand\b|\bamerica'?s|australia'?s (?:favourite|favorite|#1)\b)/i, inCorpus: (m, corpus) => corpus.toLowerCase().includes(m.toLowerCase().replace(/\s+/g, " ")) },
  // A quoted review or testimonial the creative does not contain.
  { kind: "testimonial", re: /\b(?:testimonial|customer (?:quote|review|story)|review (?:quote|snippet|card)|quote from a (?:\w+ )?(?:customer|user|buyer|reviewer)|star rating|ratings? badge)\b/i, inCorpus: sameClaim(/\b(?:testimonial|review|rated|stars?)\b/i) },
  // A suggestion to add "a stat" or "a data point" asks for a figure the analysis does not have.
  { kind: "statistic", re: /\b(?:add|show|include|insert|overlay|display|put)\b[^.]{0,30}?\b(?:on-screen\s+)?(?:stat|statistic|data point|percentage)s?\b/i, inCorpus: () => false },
  // Study details a recommendation would have to invent: how many were tested, the sample, the trial's data.
  { kind: "testing", re: /\b(?:(?:the )?number of (?:patients|participants|subjects|testers|users|people|customers)(?: (?:tested|treated|involved|in the (?:study|trial)))?|sample sizes?|(?:trial|study|test|clinical) (?:data|results|figures)|how many (?:patients|participants|people|users) (?:were )?(?:tested|treated))\b/i, inCorpus: () => false },
  { kind: "clinical", re: /\bclinical(?:ly)?\b(?:\W+\w+){0,2}?\W+(?:proven|tested|trials?|stud(?:y|ies)|results|backed)\b|\bclinical (?:trials?|stud(?:y|ies))\b/i, inCorpus: sameClaim(/\bclinical(?:ly)?\W+(?:\w+\W+){0,2}(?:proven|tested|trials?|stud(?:y|ies)|results|backed)\b/i) },
  { kind: "clinical", re: /\bscientific(?:ally)?\W+(?:proven|backed|tested)\b|\b(?:studies|research|science) (?:show|shows|prove|proves|backs?)\b|\bpeer[- ]reviewed\b/i, inCorpus: sameClaim(/\bscientific(?:ally)?\W+(?:proven|backed|tested)\b|\b(?:studies|research|science) (?:show|shows|prove|proves|backs?)\b|\bpeer[- ]reviewed\b/i) },
  { kind: "testing", re: /\b(?:lab|laboratory)[- ]tested\b|\btested in (?:our |an |a |the )?(?:in[- ]house )?(?:lab|laboratory)\b|\bin[- ]house (?:lab|laboratory|testing)\b|\b(?:independently|third[- ]party) tested\b/i, inCorpus: sameClaim(/\b(?:lab|laboratory)[- ]tested\b|\btested in (?:our |an |a |the )?(?:in[- ]house )?(?:lab|laboratory)\b|\b(?:independently|third[- ]party) tested\b/i) },
  { kind: "expert", re: /\b(dentist|doctor|dermatologist|expert|vet|pharmacist|physician|nutritionist|surgeon)s?[- ](?:recommended|approved|endorsed|backed|tested|formulated)\b|\b(?:recommended|approved|endorsed|trusted) by (dentists?|doctors?|dermatologists?|experts?|vets?|pharmacists?|physicians?)\b/i, inCorpus: sameClaim(/\b(?:dentist|doctor|dermatologist|expert|vet|pharmacist|physician|nutritionist|surgeon)s?[- ](?:recommended|approved|endorsed|backed|tested|formulated)\b|\b(?:recommended|approved|endorsed|trusted) by (?:dentists?|doctors?|dermatologists?|experts?|vets?|pharmacists?|physicians?)\b/i) },
  { kind: "credential", re: /\b(?:certified|accredited|fda[- ](?:approved|cleared)|tga[- ](?:approved|listed)|iso \d{3,5}|award[- ]winning|best[- ]selling|bestseller|top[- ]rated|no\.\s?1|number one)\b|#\s?1\b/i, inCorpus: (m, corpus) => new RegExp(`\\b${m.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&")}`, "i").test(corpus) },
  { kind: "statistic", re: /\b\d+(?:\.\d+)?\s?%\s?(?:whiter|brighter|more|fewer|less|faster|better|stronger|of (?:users|customers|people|participants|dentists|experts)|reduction|improvement|increase|satisfaction|saw|reported|agree|recommend)\b|\b\d{1,3}(?:,\d{3})+\+?\s(?:customers|users|reviews|people|sold|happy)\b|\b\d+(?:\.\d+)?x (?:whiter|brighter|faster|stronger|more)\b/i, inCorpus: (m, corpus) => new RegExp(`(?<![\\d.])${(m.match(/\d[\d.,]*/)?.[0] ?? "\\d").replace(/[.,]/g, "\\$&")}(?![\\d])`).test(corpus) },
  { kind: "guarantee", re: /\b(?:guarantee[sd]?|permanent(?:ly)?|100% (?:safe|natural|effective|guaranteed)|risk[- ]free|miracle|instant (?:results|whitening)|cures?)\b/i, inCorpus: (m, corpus) => new RegExp(`\\b${m.toLowerCase().split(/\s/)[0].replace(/[^a-z0-9%]/g, "")}`, "i").test(corpus) },
  // A number left for someone to fill in ("X days", "[number]%", "N shades") is an invented claim awaiting its figure: never in the creative.
  { kind: "placeholder", re: /(?:\b(?:x|n|xx)\s?%|\[(?:number|n|x|figure|stat|percentage|days?)\]|\b(?:x|n|xx)\s+(?:days?|weeks?|months?|minutes?|hours?|shades?|tones?|times?|uses?|applications?|treatments?|customers?|people|reviews?)\b)/i, inCorpus: () => false },
  // A measurable result, with or without a timeframe: "2 shades whiter", "whiter teeth in 7 days", "visible results after one use".
  { kind: "outcome", re: /\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:shades?|tones?|levels?)\s+(?:whiter|brighter|lighter|clearer)\b|\b(?:whiter|brighter|clearer|smoother|stronger|healthier|visible|noticeable|real)\b[^.]{0,30}\b(?:in|within|after)\s+(?:just\s+)?(?:\d+|one|two|three|four|five|six|seven|ten|fourteen|thirty|a single)\s+(?:days?|weeks?|months?|minutes?|hours?|uses?|applications?|treatments?|sessions?)\b|\bresults?\s+(?:in|within|after)\s+(?:just\s+)?(?:\d+|one|two|three|seven|a single)\s+(?:days?|weeks?|minutes?|uses?|applications?)\b/i, inCorpus: (m, corpus) => { const n = m.match(/\d+(?:\.\d+)?|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|fourteen|thirty|single)\b/i)?.[0]; return !!n && new RegExp(`\\b${n}\\b[^.]{0,30}\\b(?:shades?|tones?|levels?|days?|weeks?|months?|minutes?|hours?|uses?|applications?|treatments?|sessions?)\\b`, "i").test(corpus); } },
  // Against a competitor or "the leading brand": a comparison the creative must already make.
  { kind: "comparative", re: /\b(?:better|whiter|stronger|faster|safer|gentler|cheaper|more effective)\s+than\b|\b(?:outperforms?|beats?)\s+(?:the\s+)?(?:competition|competitors?|leading|other|rival)\b|\bvs\.?\s+(?:the\s+)?(?:leading|other|competitor|rival)\b|\b(?:the\s+)?(?:leading|other)\s+brands?\b/i, inCorpus: sameClaim(/\b(?:better|whiter|stronger|faster|safer|gentler|cheaper|more effective)\s+than\b|\b(?:outperforms?|beats?)\b|\bvs\.?\s|\b(?:leading|other)\s+brands?\b/i) },
  // What customers said, or a rating: a review the creative must already show.
  { kind: "testimonial", re: /\b\d(?:\.\d)?\s?(?:\/\s?5|out of 5|stars?)\b|\b(?:five|5)[- ]star (?:reviews?|ratings?)\b|\b(?:customers?|users?|reviewers?|people) (?:say|said|love|rave|swear)\b|\bthousands of (?:happy )?(?:customers|reviews)\b/i, inCorpus: sameClaim(/\b\d(?:\.\d)?\s?(?:\/\s?5|out of 5|stars?)\b|\b(?:five|5)[- ]star\b|\breviews?\b|\b(?:customers?|users?) (?:say|said|love)\b/i) },
  // A price, discount or promotion the brand may not be running.
  { kind: "offer", re: /\b\d{1,2}\s?%\s?off\b|[$£€]\s?\d+(?:\.\d{2})?\b|\bfree (?:shipping|delivery|gift|trial)\b|\bbuy one,? get one\b|\bbogo\b|\b(?:limited[- ]time|today only|while stocks? last|discount code|promo code|sale ends)\b/i, inCorpus: (m, corpus) => { const k = m.match(/\d+|free|bogo|buy one|limited|today|stock|code|sale/i)?.[0]; return !!k && new RegExp(`\\b${k}`, "i").test(corpus) && /\b(?:off|free|sale|offer|discount|code|limited|deal|\$|£|€|bogo|buy one)\b|[$£€]/i.test(corpus); } },
  // An ingredient, mechanism or safety property the creative does not state.
  { kind: "ingredient", re: /\b(?:peroxide|bleach|sulfate|paraben|fluoride|gluten|cruelty|sensitivity)[- ]free\b|\benamel[- ](?:safe|friendly|strengthening)\b|\bnon[- ]toxic\b|\b(?:vegan|organic|all[- ]natural)\b|\b(?:contains?|formulated with|made with|infused with|powered by|with)\s+(?:no\s+)?(?:hydrogen peroxide|carbamide peroxide|peroxide|pap\+?|phthalimidoperoxycaproic acid|fluoride|charcoal|hydroxyapatite|nano-hydroxyapatite|xylitol|hyaluronic acid|retinol|niacinamide|collagen|vitamin [a-e]\\d?|spf ?\\d+|cbd|probiotics?)\b/i, inCorpus: (m, corpus) => { const key = m.toLowerCase().match(/(?:hydrogen peroxide|carbamide peroxide|peroxide|pap\+?|phthalimidoperoxycaproic acid|fluoride|charcoal|hydroxyapatite|nano-hydroxyapatite|xylitol|hyaluronic acid|retinol|niacinamide|collagen|vitamin [a-e]\\d?|spf ?\\d+|cbd|probiotics?)|peroxide|bleach|sulfate|paraben|fluoride|gluten|cruelty|sensitivity|enamel|toxic|vegan|organic|natural/)?.[0] ?? m; return new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(corpus); } },
];
// Instructions that introduce words into the creative. Positional or visual edits ("move", "enlarge") only handle what is there.
// Any form of the verb: "add", "adding", "consider adding", "added".
const INTRODUCES = /\b(?:add|insert|includ|stat|say|said|mention|cit|claim|call(?:ing)? out|lead(?:ing)? with|open(?:ing)? with|overlay|featur|writ|wrote|us|swap(?:ping)? in|replac|chang|rewrit|reword|introduc|show|display|highlight|support|back)(?:e|es|ed|ing|s|d)?\b/i;
const POSITIONAL_ONLY = /^\s*(?:move|reposition|raise|lower|enlarge|resize|hold|keep|align|place|shift|nudge|centre|center|crop|scale)\b/i;

function claimIn(text: string, corpus: string): { phrase: string; kind: ClaimKind } | null {
  for (const rule of CLAIMS) {
    const m = text.match(rule.re);
    if (!m) continue;
    if (corpus && rule.inCorpus(m[0], corpus)) continue;
    return { phrase: m[0], kind: rule.kind };
  }
  return null;
}

export function unsupportedClaim(text: string, corpus = ""): string | null {
  if (POSITIONAL_ONLY.test(text) || !INTRODUCES.test(text)) return null;
  // Already conditional on evidence (this module's own wording, or the model's): nothing is introduced.
  if (/^\s*(?:if (?:you can substantiate|verified|supporting|a professional|the certification|a verified|the brand|genuine|an ingredient|a comparison|an approved)|where (?:verified|an approved|a verified)|only (?:state|show|use) )/i.test(text)) return null;
  return claimIn(text, corpus)?.phrase ?? null;
}

// The instruction that replaces one introducing an unobserved claim: what to do once the evidence exists, with no claim wording an
// editor could publish as it stands.
const CONDITIONAL_BY_KIND: Record<ClaimKind, string> = {
  testing: "If verified testing information is available, state what was tested and how, alongside the demonstration. Otherwise, let the demonstration show what the product does, without a testing claim.",
  clinical: "If supporting clinical research is available, reference the relevant finding and its source alongside the product demonstration. Otherwise, let the demonstration carry the benefit without a research claim.",
  expert: "If a professional genuinely endorses the product, name them and their relationship to the brand accurately, with any required disclosure. Otherwise, keep the expert's own words as they are, without added credentials.",
  credential: "If the certification, award or ranking is verified, show it exactly as it was issued. Otherwise, leave it out and let the product demonstration make the case.",
  statistic: "If a verified statistic is available, state it exactly, with its source and what it measured. Otherwise, show the result on screen rather than describing it with a figure.",
  guarantee: "If the brand offers a guarantee, state it in its exact terms. Otherwise, leave it out.",
  outcome: "If verified product results are available, communicate the documented outcome and timeframe in their approved wording. Otherwise, let the product demonstration show the result without a stated figure or timeframe.",
  comparative: "If a comparison with another product is substantiated, state it exactly as approved. Otherwise, show the product's own benefit without a comparison.",
  testimonial: "If genuine customer reviews or ratings are available, show them exactly as published, with their source. Otherwise, keep the creative's own voice without a quoted review.",
  offer: "If the brand is running an offer or a time limit, show its exact current terms. Otherwise, leave pricing and urgency out and keep the call to action plain.",
  ingredient: "If an ingredient or product property is confirmed by the brand, name it accurately alongside the product. Otherwise, describe what the product does without naming an ingredient.",
  placeholder: "If verified product results are available, communicate the documented outcome and timeframe in their approved wording. Otherwise, let the product demonstration show the result without a stated figure or timeframe.",
};
// When the creative already makes a research or testing reference, the useful edit is to source it, never to add a new claim to it.
const SOURCE_EXISTING = "If supporting research is available, identify the test method or source alongside the existing research reference. Otherwise, keep the reference as it is and add no new claim to it.";
// A heading a person can copy into a brief on its own: what to change, about the creative's own claim.
const SOURCE_TITLE = "Identify the test behind the claim";
const hasResearchReference = (corpus: string) => /\b(?:clinical(?:ly)?|scientific(?:ally)?|lab(?:oratory)?[- ]tested|tested|studies|study|research|trials?|proven|dermatologist|dentist)\b/i.test(corpus);
export function conditionalOnEvidence(text: string, corpus = ""): string {
  const c = claimIn(text, corpus);
  if (c && (c.kind === "testing" || c.kind === "clinical") && hasResearchReference(corpus)) return SOURCE_EXISTING;
  return c ? CONDITIONAL_BY_KIND[c.kind] : `Where verified evidence is available, ${lowerFirst(text.trim())}`;
}
const CLAIM_NOUN: Record<ClaimKind, string> = { testing: "testing claim", clinical: "clinical or research claim", expert: "professional endorsement", credential: "certification, award or ranking", statistic: "statistic", guarantee: "guarantee", outcome: "measurable product result", comparative: "comparison with another product", testimonial: "customer review or rating", offer: "price or promotional offer", ingredient: "ingredient or product-property claim", placeholder: "figure left to be filled in" };
const CLAIM_TITLE: Record<ClaimKind, string> = { testing: "Add verified testing details", clinical: "Cite verified research", expert: "Name a verified endorsement", credential: "Show a verified credential", statistic: "Support the statistic with its source", guarantee: "State only the guarantee offered", outcome: "Support the product benefit with approved evidence", comparative: "Substantiate any product comparison", testimonial: "Show genuine reviews with their source", offer: "Show the current offer's exact terms", ingredient: "Name confirmed ingredients accurately", placeholder: "Support the product benefit with approved evidence" };
// Signal rates creative readiness; it has no campaign results. A promise of performance ("to boost conversions", "will increase CTR")
// becomes what the edit actually does for a viewer.
const METRIC = String.raw`(?:your\s+)?(?:conversions?|conversion rates?|ctr|click[- ]through(?: rates?)?|roas|return on ad spend|sales|purchases|cpa|cpc|cpm|cost per \w+|retention|watch[- ]time|completion rates?|performance|engagement rates?)`;
export function withoutPerformancePromises(text: string): string {
  return text
    .replace(new RegExp(String.raw`\s*,?\s*(?:which|that)\s+(?:will|should|could|can|is likely to|would)\s+(?:boost|increase|improve|drive|lift|raise|lower|reduce|maximi[sz]e)\s+${METRIC}\b[^.;]*`, "gi"), "")
    .replace(new RegExp(String.raw`\b(?:to|and)\s+(?:boost|increase|improve|drive|lift|raise|maximi[sz]e)\s+${METRIC}\b`, "gi"), "to make the next step clearer")
    .replace(new RegExp(String.raw`\b(?:will|is guaranteed to|guarantees? to)\s+(?:boost|increase|improve|drive|lift|raise)\s+${METRIC}\b`, "gi"), "may make the creative easier to act on")
    .replace(/\s+([,.;])/g, "$1");
}

// An unobserved claim inside descriptive text (a summary, an issue, a benefit) is described, never quoted as copy to publish.
// Descriptive text (what was observed, why it matters, the summary) is never edited inside a sentence: a replacement spliced into a
// sentence consumed its neighbours and matched its own wording on the next pass ("verified evidenceenceence", "a sa professional
// endorsement"). A whole sentence is left out only when it suggests adding a claim the creative does not make; every other sentence,
// observations of claims the creative does make included, is kept exactly as written. Idempotent: a second pass finds nothing to drop.
const SUGGESTS = /\b(?:add|adding|insert|inserting|introduce|introducing|overlay|cite|citing|mention|mentioning|highlight|consider|should|could|would (?:add|help|strengthen|build|boost|increase|make|lift|improve|lend)|try (?:adding|including|leading with))\b/i;
export function withoutUnsupportedClaims(text: string, corpus = ""): string {
  if (!text) return text;
  const kept = sentencesOf(text).filter((sentence) => !(SUGGESTS.test(sentence) && claimIn(sentence, corpus)));
  return kept.join(" ").trim();
}

// Alternative lines (hooks, calls to action) that would introduce an unobserved claim or weaken a disclosure are not offered.
export function safeCopyLines(lines: string[], corpus = ""): string[] {
  return lines.filter((l) => !weakensDisclosure(l) && !claimIn(l, corpus));
}
// Ideas to test that would rest on a claim the creative does not make, or weaken a disclosure, are not offered. They are separate
// versions to try, so nothing is lost that the brief needs; nothing is edited inside an idea.
export function safeTestIdeas(ideas: string[], corpus = ""): string[] {
  return ideas.filter((i) => !weakensDisclosure(i) && !claimIn(i, corpus));
}

// ---------------------------------------------------------------------
// 3. Objective
// ---------------------------------------------------------------------

// Instructions only a video can follow (pace, sound, footage, a moment in time).
// A still's text without the times a frame reference left in it ("at 0:00", "(at 0:00)", "around 0:00-0:00").
export function withoutStillTimes(text: string): string {
  return text
    .replace(/\s*\((?:at\s+)?\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?(?:,\s*\d{1,2}:\d{2})*\)/g, "")
    .replace(/,?\s*\b(?:at|around|from|during|between|by|near)\s+(?:about\s+|roughly\s+)?\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and)\s*\d{1,2}:\d{2})?\b/gi, "")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/^\s*,\s*/, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}
const VIDEO_ONLY = /\b(?:pacing|pace of the edit|voice\s?-?over|soundtrack|music|audio|transcript|footage|b-roll|cutaway|playback|\d{1,2}:\d{2}|first \d+ seconds?|in the opening seconds)\b/i;

const HARD_CTA = /\b(?:shop now|buy now|order now|add to cart|sign up|subscribe|book now|get a quote|enquire now|claim (?:your|the) (?:offer|discount)|use (?:the )?code)\b/i;
const isUpperFunnel = (o: string | null | undefined) => o === "awareness" || o === "engagement";

// ---------------------------------------------------------------------
// Structure: what an instruction changes, and in which direction
// ---------------------------------------------------------------------

type Direction = "increase" | "decrease" | "add" | "remove" | "shorten" | "extend" | "earlier" | "later" | "maintain";
const OPPOSITE: Record<Direction, Direction> = { increase: "decrease", decrease: "increase", add: "remove", remove: "add", shorten: "extend", extend: "shorten", earlier: "later", later: "earlier", maintain: "maintain" };
// Whether two changes to one element cannot both be applied. "Keep it as it is" opposes making it larger, smaller, shorter or removing it.
export function opposes(x: Direction, y: Direction): boolean {
  if (x === "maintain" || y === "maintain") return x !== y && ["increase", "decrease", "remove", "shorten"].includes(x === "maintain" ? y : x);
  return OPPOSITE[x] === y;
}
const MAINTAIN = /\b(?:keep|retain|maintain|leave|preserve)\b([^.;]{0,60}?)\b(?:at (?:its|their|the) (?:current|existing|present) (?:size|scale|position|length|prominence)|as (?:it is|they are|is)|unchanged|at the same (?:size|scale)|the size it is|where it is)\b/gi;
const ELEMENTS: Record<string, RegExp> = {
  disclosure: DISCLOSURE,
  caption: /\b(?:captions?|subtitles?)\b/i,
  text: /\b(?:on-?screen text|text overlays?|headlines?|supers?|title cards?|text|copy|wording)\b/i,
  logo: /\blogos?\b/i,
  brand: /\bbrand(?:ing| name|ed)?\b/i,
  product: /\b(?:product|packaging|pack ?shot|bottle|tube|kit)\b/i,
  cta: /\b(?:cta|call[- ]to[- ]action|end card|end frame|end slate)\b/i,
  music: /\b(?:music|soundtrack|track|score)\b/i,
  voiceover: /\b(?:voice\s?-?over|vo|narration)\b/i,
  offer: /\b(?:offer|discount|price|promo(?: code)?)\b/i,
  opening: /\b(?:opening|hook|intro|first (?:frame|shot|seconds?))\b/i,
  length: /\b(?:overall length|running time|runtime|duration|the (?:ad|video|creative|cut))\b/i,
  scene: /\b(?:scenes?|shots?|segments?|sections?|clips?|sequences?|cutaways?|visual inserts?|inserts?|b-roll|demo(?:nstration)?|comparisons?|reactions?|clusters?|montages?|testimonials?|explanations?)\b/i,
};
const VERB_DIRECTIONS: [Direction, RegExp][] = [
  ["increase", /\b(?:increase|enlarge|boost|emphasi[sz]e|amplify|strengthen|raise|scale up|make)\b/i],
  ["decrease", /\b(?:decrease|reduce|shrink|tone down|de-?emphasi[sz]e|minimi[sz]e|soften|lower|scale down)\b/i],
  ["add", /\b(?:add|introduce|insert|include|bring in|overlay|layer in)\b/i],
  ["remove", /\b(?:remove|delete|drop|take out|cut out|strip|get rid of|lose)\b/i],
  ["shorten", /\b(?:shorten|trim|tighten|condense|speed up|cut down|cut)\b/i],
  ["extend", /\b(?:extend|lengthen|linger on|slow down|hold)\b/i],
  ["earlier", /\b(?:bring forward|move up|front-?load|introduce earlier)\b/i],
  ["later", /\b(?:delay|push back|hold off)\b/i],
];
const ADJ_DIRECTIONS: [Direction, RegExp][] = [
  ["increase", /\b(?:larger|bigger|bolder|more (?:prominent|visible|legible)|higher contrast|stronger contrast)\b/i],
  ["decrease", /\b(?:smaller|less (?:prominent|visible)|subtler|fainter|quieter|lower contrast)\b/i],
  ["shorten", /\b(?:shorter|briefer|quicker)\b/i],
  ["extend", /\b(?:longer|for more time|more time on screen)\b/i],
  ["earlier", /\b(?:earlier|sooner|from the (?:start|first (?:second|frame)))\b/i],
  ["later", /\b(?:later|towards the end|at the end)\b/i],
];

export type Intent = { element: string; dir: Direction };

function elementsIn(span: string): string[] {
  return Object.entries(ELEMENTS).filter(([, re]) => re.test(span)).map(([k]) => k);
}

// What an instruction changes. Each direction is paired only with an element close to it, so "add captions and remove the music"
// is two intents, not four.
// A direction verb is an instruction only where a verb can stand: at the start of a clause, or after "to", "and", "then", a modal or
// "consider". "The whitening strip demonstration" is not an instruction to strip anything (SIG-004: it gave the title "Remove the
// whitening strip demonstration" over an instruction to keep the narration on that demonstration).
const VERB_LEAD = /^(?:to|and|or|then|also|please|should|could|would|can|must|might|consider|try|just|simply|instead|first|next|finally|eg|ie|example|instance|perhaps|maybe|ideally)$/i;
// What an instruction says not to do ("rather than switching to…", "instead of cutting…", "without removing…") is not an instruction.
const NEGATED_ALTERNATIVE = /\b(?:rather than|instead of|without|not|never|no need to|avoid(?:ing)?)\b[^.;,]*/gi;
export function intentsOf(text: string): Intent[] {
  const out: Intent[] = [];
  for (const m of text.matchAll(MAINTAIN)) for (const el of elementsIn(`${m[1]} `)) out.push({ element: el, dir: "maintain" });
  text = text.replace(NEGATED_ALTERNATIVE, " ");
  // "Cut to a close-up" or "cut in a cutaway" adds a shot; it does not shorten anything.
  text = text.replace(/\bcut (?:to|in|away to|back to)\b/gi, "insert");
  for (const s of text.split(/(?<=[.!?;])\s+|,\s+(?:and |then )?(?=[a-z]+\s)|\s+and\s+(?=(?:add|remove|move|cut|keep|make|show|hold|trim|extend|bring|introduce|shorten|reduce|increase)\b)/i)) {
    const words = s.split(/\s+/);
    words.forEach((_, i) => {
      const head = words.slice(i, i + 2).join(" ");
      const prev = (words[i - 1] ?? "").replace(/[^\w'’-]/g, "");
      const verbPosition = i === 0 || /[,:;(]$/.test(words[i - 1] ?? "") || VERB_LEAD.test(prev);
      for (const [dir, re] of VERB_DIRECTIONS) {
        if (!verbPosition) break;
        if (!new RegExp(`^${re.source.replace(/^\\b/, "")}`, "i").test(head)) continue;
        // "make" only carries a direction through the adjective that follows; "keep"/"retain" phrases were read above.
        if (/^make\b/i.test(head)) continue;
        if (dir === "extend" && /^hold\b/i.test(head) && /\b(?:current|existing) (?:size|scale)\b/i.test(words.slice(i, i + 8).join(" "))) continue;
        const span = words.slice(i + 1, i + 7).join(" ");
        for (const el of elementsIn(span)) out.push({ element: el, dir });
      }
      for (const [dir, re] of ADJ_DIRECTIONS) {
        if (!new RegExp(`^${re.source.replace(/^\\b/, "")}`, "i").test(head)) continue;
        const span = words.slice(Math.max(0, i - 6), i).join(" ");
        for (const el of elementsIn(span)) out.push({ element: el, dir });
      }
    });
  }
  const seen = new Set<string>();
  return out.filter((x) => { const k = `${x.element}|${x.dir}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

function recIntents(r: Recommendation): Intent[] {
  const all = r.actions.length ? r.actions.flatMap((a) => intentsOf(a.text)) : intentsOf(r.edit || r.title);
  // An instruction that asks for both directions of the same element is ambiguous and is not used to find a conflict.
  return all.filter((x) => !all.some((y) => y.element === x.element && opposes(x.dir, y.dir)));
}

// ---------------------------------------------------------------------
// Similarity
// ---------------------------------------------------------------------

const PLACEMENT_WORDS = /\b(?:meta|facebook|instagram|tiktok|tik tok|youtube|snapchat|pinterest|linkedin|reels?|stories|story|feeds?|shorts|spotlight|placements?|in-stream|explore)\b/gi;
const STOP = new Set(["the", "and", "into", "with", "that", "this", "for", "from", "your", "its", "are", "can", "not", "all", "one", "any", "than", "then", "when", "have", "has", "was", "will", "each", "more", "less", "make", "sure", "between", "about", "there", "their", "them", "they", "where", "while", "so", "it", "of", "to", "in", "on", "at", "by", "a", "an", "or", "as", "be", "is"]);
// Words that name the same editing action or element, folded to one, so "trim the reaction shots" and "shorten the reaction sequence"
// read as the same work.
const SYNONYM: Record<string, string> = {
  trim: "shorten", tighten: "shorten", condense: "shorten", shorter: "shorten", cut: "shorten",
  lengthen: "extend", longer: "extend", hold: "extend",
  cutaway: "visual", graphic: "visual", overlay: "visual", insert: "visual", inset: "visual", "b-roll": "visual", broll: "visual",
  shot: "sequence", shots: "sequence", clip: "sequence", scene: "sequence", segment: "sequence", section: "sequence", moment: "sequence",
  subtitle: "caption", captions: "caption", subtitles: "caption", supers: "caption", super: "caption",
  disclaimer: "disclosure", fine: "disclosure", legal: "disclosure", "t&c": "disclosure", terms: "disclosure", qualifier: "disclosure",
  visibility: "legible", legibility: "legible", contrast: "legible", readable: "legible", readability: "legible", larger: "legible", bigger: "legible",
  packaging: "pack", packshot: "pack", package: "pack", box: "pack",
  introduce: "add", include: "add", bring: "add",
  versus: "compare", vs: "compare", comparison: "compare", side: "compare",
  reactions: "reaction", clusters: "cluster", montage: "cluster", montages: "cluster", group: "cluster",
  explanation: "explain", explains: "explain", explaining: "explain",
};
function contentWords(t: string): Set<string> {
  return new Set(
    t
      .toLowerCase()
      .replace(PLACEMENT_WORDS, " ")
      .replace(/\b\d{1,2}:\d{2}\b/g, " ")
      .replace(/[^a-z0-9&\s-]/g, " ")
      .replace(/\b([a-z]+)-([a-z]+)(?:-([a-z]+))?\b/g, (m, a, b, c) => `${m} ${a} ${b}${c ? ` ${c}` : ""}`)
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w))
      .map((w) => SYNONYM[w] ?? w)
      .map((w) => (w.length > 4 && w.endsWith("ing") ? w.slice(0, -3) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w))
      .map((w) => SYNONYM[w] ?? w)
  );
}
export function textSimilarity(a: string, b: string): number {
  const A = contentWords(a);
  const B = contentWords(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const w of A) if (B.has(w)) shared++;
  return shared / Math.min(A.size, B.size);
}

const recText = (r: Recommendation) => `${r.title}. ${r.actions.map((a) => a.text).join(" ") || r.edit}`;
// Moments are compatible when either has none, or they overlap or sit within a few seconds.
function timesCompatible(a: number[], b: number[]): boolean {
  if (a.length === 0 || b.length === 0) return true;
  const span = (x: number[]) => [Math.min(...x), Math.max(...x)];
  const [a0, a1] = span(a);
  const [b0, b1] = span(b);
  return a0 <= b1 + 3 && b0 <= a1 + 3;
}

// The kind of edit an instruction is, from its leading verb (after any "For Stories:" or conditional opening). Two instructions of
// different kinds at the same moment are different edits; two of the same kind on the same thing at the same moment are one edit.
type Family = "cut" | "add" | "move" | "enlarge" | "replace" | "keep";
const FAMILIES: [Family, RegExp][] = [
  ["add", /^(?:add|insert|introduce|include|overlay|layer|show|feature|display|open with|lead with|cut (?:to|in|away to|back to)|intercut|splice in|bring in|put)\b/i],
  ["cut", /^(?:cut|trim|shorten|tighten|condense|remove|drop|delete|lose|speed up|reduce|compress|merge|combine)\b/i],
  ["move", /^(?:move|reposition|raise|lower|shift|bring|relocate|place|position|re-?order|swap the order)\b/i],
  ["enlarge", /^(?:enlarge|increase|make|boost|scale|resize|thicken|bolden|strengthen|sharpen|brighten)\b/i],
  ["replace", /^(?:replace|swap|change|rewrite|reword|re-?record|re-?shoot|re-?film|recut)\b/i],
  ["keep", /^(?:keep|retain|maintain|leave|preserve|hold)\b/i],
];
function familyOf(text: string): Family | null {
  // The kind of edit is the instruction's verb, after any lead-in naming where, when or for which placement ("Within 0:10-0:21,
  // insert", "For a Stories cut, trim", "If targeting Reels, consider adding").
  const t = text
    .replace(/^\s*for [^:]{1,60}:\s*/i, "")
    .replace(/^\s*(?:within|at|from|between|around|during|by|after|before|near|towards?|in the|for (?:a |the )?(?:\w+ )?(?:stories|reels|feed|shorts|tiktok|in-feed)\b)[^,]{0,60},\s*/i, "")
    .replace(/^\s*(?:if|where|when|once)\b[^,]{0,80},\s*/i, "")
    .replace(/^\s*(?:consider|try)\s+(\w+?)ing\b/i, (_m, stem: string) => baseVerb(stem))
    .trim();
  return FAMILIES.find(([, re]) => re.test(t))?.[0] ?? null;
}
const recFamilies = (r: Recommendation) => new Set((r.actions.length ? r.actions.map((a) => a.text) : [r.edit || r.title]).map(familyOf).filter((f): f is Family => !!f));
// Words that say how, not what: left out when deciding whether two instructions act on the same thing.
const NOT_OBJECT = new Set(["shorten", "add", "visual", "extend", "legible", "second", "first", "single", "quick", "brief", "short", "small", "near", "identical", "near-identical", "two", "three", "one", "down", "keep", "move", "place", "show", "make", "bring", "insert", "remove", "trim", "cut", "use", "creative", "video", "ad", "frame", "screen", "on-screen", "during", "while", "before", "after"]);
function sharedObjects(a: string, b: string): number {
  const A = [...contentWords(a)].filter((w) => !NOT_OBJECT.has(w));
  const B = new Set([...contentWords(b)].filter((w) => !NOT_OBJECT.has(w)));
  return A.filter((w) => B.has(w)).length;
}
// How much two moments overlap, as a share of the shorter one (a single moment counts as one second either side of it).
function timeOverlap(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const span = (x: number[]) => (x.length === 1 ? [x[0] - 1, x[0] + 1] : [Math.min(...x), Math.max(...x)]);
  const [a0, a1] = span(a);
  const [b0, b1] = span(b);
  const overlap = Math.min(a1, b1) - Math.max(a0, b0);
  return overlap <= 0 ? 0 : overlap / Math.max(1, Math.min(a1 - a0, b1 - b0));
}
// Whether two recommendations ask for the same edit in substance: the same kind of change to the same thing at the same moment, or
// near-identical work. Different kinds of edit at one moment are never the same edit.
export function sameEdit(m: Recommendation, r: Recommendation): boolean {
  // The measured safe-zone edit (move elements out of the interface) is the same edit only as another about the interface or safe
  // zone; a hook, caption or credibility edit that names the same element is other work, and folding it in as a duplicate lost its
  // instruction (production, 17 Dec: "Bring forward a brief visual cue" vanished into "Move … the caption … above the bottom interface").
  const isSafeZone = (x: Recommendation) => /framing_safe_zones/.test(x.id);
  const aboutInterface = (x: Recommendation) => /\b(?:safe[- ]?zones?|interface|margins?|clear of the|platform (?:ui|buttons|overlay)|covered by the|button column)\b/i.test(recText(x));
  if ((isSafeZone(m) && !isSafeZone(r) && !aboutInterface(r)) || (isSafeZone(r) && !isSafeZone(m) && !aboutInterface(m))) return false;
  const mi = recIntents(m);
  const ri = recIntents(r);
  if (mi.some((x) => ri.some((y) => x.element === y.element && opposes(x.dir, y.dir)))) return false;
  const sim = textSimilarity(recText(m), recText(r));
  const fm = recFamilies(m);
  const fr = recFamilies(r);
  const sameFamily = [...fm].some((f) => fr.has(f));
  const differentFamily = fm.size > 0 && fr.size > 0 && !sameFamily;
  if (differentFamily && sim < 0.7) return false;
  const sameIntent = mi.some((x) => ri.some((y) => x.element === y.element && x.dir === y.dir));
  // Adding different things is different work: a line of on-screen text is not a visual cutaway, whatever they share in subject.
  const addedM = new Set(mi.filter((x) => x.dir === "add").map((x) => x.element));
  const addedR = new Set(ri.filter((x) => x.dir === "add").map((x) => x.element));
  if (addedM.size > 0 && addedR.size > 0 && ![...addedM].some((e) => addedR.has(e)) && sim < 0.7) return false;
  const sameCriterion = m.criteriaRaw.some((n) => r.criteriaRaw.includes(n));
  const objects = sharedObjects(recText(m), recText(r));
  const overlap = timeOverlap(m.timestamps, r.timestamps);
  const bothTimed = m.timestamps.length > 0 && r.timestamps.length > 0;
  if (bothTimed && overlap === 0 && sim < 0.7) return false;
  return (
    sim >= 0.7 ||
    (sim >= 0.5 && (sameIntent || sameCriterion || (sameFamily && objects >= 2))) ||
    (sim >= 0.35 && sameIntent && sameCriterion) ||
    (sameIntent && bothTimed && overlap >= 0.5 && sim >= 0.25) ||
    // Same kind of edit to the same thing over the same stretch, in different words ("cut the second reaction cluster down to one
    // reaction" and "trim one of the two reaction clusters", both 0:16-0:24).
    (sameFamily && bothTimed && overlap >= 0.5 && objects >= 2) ||
    (sameFamily && objects >= 3 && sim >= 0.4)
  );
}

// ---------------------------------------------------------------------
// 7. Titles
// ---------------------------------------------------------------------

// A complete heading over a clipped one: up to 84 characters and 14 words (production, 17 Dec: at 70 the only shorter headings were
// vague or cut, e.g. "Add a brief on-screen note" for "…note clarifying that brushing is to remove staining residue").
const MAX_TITLE = 84;
const BREAKS = [/\s+(?:so that|so|because|since|given that|which|to make|to keep|to give|to help|in order to)\s+/i, /,\s+(?!(?:\w+\s+){0,2}or\b)/, /\s+(?:and|while|before|after|until|by|with|for|of)\s+/i];
const TITLE_TRAIL = /(?:[,;:–—(-]|\b(?:and|or|but|then|so|to|of|for|with|in|on|at|by|the|a|an|than|rather|instead|into|its|their|your|this|that|so it|it|before|after|until|while|when|where|from|over|under|e\.?g|i\.?e|such as|like|including|showing|naming|stating|explaining|introducing|highlighting|featuring|using|making|giving|supporting|saying|reading|such|during|within|alongside|leading)\b)\.?\s*$/i;
const SUBORDINATE = /^(?:where|if|when|while|although|though|because|since|unless|once|as)\b/i;
// A participle after the object starts a modifier: the title may end before it ("…the before/after claim | shown later").
const PARTICIPLE_BREAK = /^(?:showing|naming|stating|featuring|using|including|explaining|highlighting|supporting|reinforcing|summari[sz]ing|reading|saying|leading|shown|seen|heard|said|used|made|given|placed|displayed|featured|mentioned|stated|written|spoken|recorded|delivered|presented|introduced)$/i;
const OBJECT_END = /^(?:during|while|when|so|that|which|to|in|on|at|over|under|after|before|between|from|by|with|across|until|throughout|alongside|instead|rather|leading)$/i;
// A quotation left open (a title cut inside a quote) loses the quoted fragment and the words that introduced it.
function withoutBrokenQuote(t: string): string {
  const opens = (t.match(/["“]/g) ?? []).length + (t.match(/(?:^|\s)['‘]/g) ?? []).length;
  const closes = (t.match(/["”]/g) ?? []).length + (t.match(/['’](?=\s|$|[.,;:])/g) ?? []).length;
  if (opens <= closes || (t.match(/["]/g) ?? []).length % 2 === 0 && !/[“‘']/.test(t)) return t;
  const at = Math.max(t.lastIndexOf("“"), t.lastIndexOf('"'), t.lastIndexOf(" '"), t.lastIndexOf(" ‘"));
  return at > 0 ? t.slice(0, at).replace(/\s+(?:what|that|saying|reading|like|as|of|to|the|a|an)\s*$/i, "").replace(/[\s,;:]+$/, "") : t;
}

// The verb a gerund came from: "adding" add, "trimming" trim, "using" use, "moving" move.
const E_VERBS = /^(?:us|mov|replac|reduc|remov|mak|introduc|plac|shap|sav|prov|includ|tak|reus|rescal|resiz|fram|declutter|captur|stat|separat|simplif|reposition|cut|shorten)$/i;
function baseVerb(stem: string): string {
  const s = stem.toLowerCase();
  // "tying" tie, "dying" die: a one-letter stem before "y" ends in "ie".
  if (/^[a-z]y$/.test(s)) return `${s.slice(0, -1)}ie`;
  // "splitting" split, "trimming" trim: a doubled final consonant (not ll, ss, ff or zz) is one. Verbs that end in a double letter
  // keep it ("adding" is "add", never "ad").
  if (/^(?:add|ebb|err|purr|odd)$/.test(s)) return s;
  if (/([b-df-hj-km-np-tv-z])\1$/.test(s) && !/(?:ll|ss|ff|zz)$/.test(s)) return s.slice(0, -1);
  if (E_VERBS.test(s) && !/(?:cut|shorten|reposition|declutter|simplif)$/.test(s)) return `${s}e`;
  return s;
}

// A short editorial title: the action and its object, no placement list, no leading moment, never cut mid-phrase.
// Phrases that are one noun: a title is never cut inside them ("call to action" is not "call" + "to action").
const FIXED_PHRASES: RegExp[] = [/\bcalls? to action\b/gi, /\bbefore[- ]and[- ]after\b/gi, /\bside[- ]by[- ]side\b/gi, /\bpoint of sale\b/gi];
export function shortTitle(raw: string): string {
  let s = (raw ?? "").replace(/\s+/g, " ").trim();
  // Held together with joiners that are put back exactly as written (a space stays a space, a hyphen a hyphen).
  for (const re of FIXED_PHRASES) s = s.replace(re, (m) => m.replace(/ /g, "\u2060").replace(/-/g, "\u2011"));
  return shortTitleInner(s).replace(/\u2060/g, " ").replace(/\u2011/g, "-");
}
function shortTitleInner(raw: string): string {
  let s = raw;
  // Leading punctuation is what is left of a cut sentence; an ellipsis or an unclosed quotation is what is left of a cut title.
  s = s.replace(/^[\s,;:.–—-]+/, "");
  s = s.replace(/\s*(?:…|\.\.\.)\s*$/, "");
  s = withoutBrokenQuote(s);
  // A leading moment or location is shown beside the title, not in it.
  s = s.replace(/^(?:at|from|between|around|by|after|before|within|until|through|during|across)\s+(?:(?:roughly|about|approximately|around|circa|just|from)\s+)?\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and|or|through|until)\s*(?:(?:roughly|about|around)\s+)?(?:\d{1,2}:)?\d{2}s?)?(?:\s+onwards?)?,?\s+/i, "").replace(/^(?:at|in|during|near|towards?|by) the (?:opening|close|end|start|beginning|finish|first \w+ seconds?|last \w+ seconds?|closing \w+|end card|final \w+)(?:\s*\([^)]*\))?,?\s+/i, "");
  // A placement-specific lead ("For a Stories cut,", "For Reels,") is shown in the placements field.
  s = s.replace(/^for (?:a |the )?(?:(?:Meta|TikTok|YouTube|Instagram)\s+)?(?:Stories|Reels|Feed|Shorts|In-feed|In-stream|TikTok)(?:\s+(?:cut|version|edit|placement))?,\s+/i, "");
  // "Have them also say the brand name aloud" is the instruction "Say the brand name aloud": who does it is not the edit.
  s = s.replace(/^(?:have|get|ask)\s+(?:them|him|her|the (?:speaker|presenter|creator|narrator|talent|host|voice-?over))\s+(?:to\s+)?(?:also\s+)?/i, "");
  // "Consider adding a reveal" is the instruction "Add a reveal".
  s = s.replace(/^(?:consider|try|look at)\s+(\w+?)(?:ing)\b/i, (_m, stem: string) => baseVerb(stem));
  // "Move a short version of the dual active/PAP+ claim earlier" moves the claim: the partitive is how, not what. Never for a verb whose
  // object is the version itself ("Cut a shorter version", "Export a version").
  s = s.replace(/^(move|bring|repeat|restate|show|state|put|place|use|add|include|surface|reinforce|introduce|feature|display|mention)\s+(?:a|an)\s+(?:short(?:er)?|brief(?:er)?|condensed|quick(?:er)?|tighter|simpler|compact|trimmed)\s+(?:version|form|variant|line) of\s+/i, "$1 ");
  // "If a more relevant source is available, use that instead": the pronoun is what the condition names, so the title says it.
  const named = s.match(/^\s*if\s+((?:an?|the)\s+)?([^,]+?)\s+(?:is|are)\s+(?:available|offered|on hand|approved)\b[^,]*,\s*(.+)$/i);
  if (named) {
    const [, art, np, rest] = named;
    const subject = `${art?.trim().toLowerCase() === "the" ? "the" : /^[aeiou]/i.test(np) ? "an" : "a"} ${np}`;
    const replaced = rest.replace(/^((?:consider|try)\s+\w+ing|\w+)\s+(?:that|it|this|one|them)\b/i, (_m, verb: string) => `${verb} ${subject}`);
    if (replaced !== rest) s = replaced;
  }
  // "Near the product label, add one short line …": where the edit goes is context; the title is the action after it.
  const place = s.match(/^(?:near|beside|next to|under|underneath|below|above|inside|within|across|on|in|over|around|throughout)\s+[^,]{2,50},\s+/i);
  if (place && TITLE_VERB.test(s.slice(place[0].length))) s = s.slice(place[0].length);
  // A conditional opening ("Where the CTA is spoken, add it on screen") is context: the title is the instruction after it.
  if (SUBORDINATE.test(s)) {
    // The first comma outside a quotation ("where the 'Temporary results, results may vary' caption appears, add ...").
    const comma = (() => { let q = false; for (let i = 0; i < s.length - 1; i++) { const c = s[i]; if (/["“”]/.test(c) || ((c === "'" || c === "‘" || c === "’") && (i === 0 || /[\s(]/.test(s[i - 1]) || /[\s),.;:]/.test(s[i + 1] ?? " ")))) q = !q; if (!q && c === "," && s[i + 1] === " ") return i; } return -1; })();
    const quotedComma = comma < 0 ? s.search(/,['’"”]\s/) : -1;
    s = comma > 0 ? s.slice(comma + 2) : quotedComma > 0 ? s.slice(quotedComma + 3) : "";
    // The instruction after the condition can itself be causative ("…, have them also say the brand name").
    s = s.replace(/^(?:have|get|ask)\s+(?:them|him|her|the (?:speaker|presenter|creator|narrator|talent|host|voice-?over))\s+(?:to\s+)?(?:also\s+)?/i, "");
  }
  // "The creator could add a visual …" is the instruction "Add a visual …": who could do it is not the edit.
  s = s.replace(/^(?:the (?:creator|brand|editor|team|presenter|speaker|advertiser)|you|they|we)\s+(?:could|should|can|might|may)\s+(?:also\s+)?(?:consider\s+)?/i, "");
  // "Keep the exact same disclaimer wording but increase its size": the change is the action; what is kept is how.
  s = s.replace(/^(?:keep|retain|preserve|maintain)\b[^.;]{3,60}?\b(?:but|while|and)\s+(?=(?:increase|raise|enlarge|add|move|make|reduce|shorten|darken|brighten|bold|boost|improve)\b)/i, "");
  // "Replace or add to 'work the hype' a direct instruction" is "Pair 'work the hype' with a direct instruction".
  s = s.replace(/^(?:replace or add to|add to or replace)\s+(.+?)\s+(an?\s+.+)$/i, "pair $1 with $2");
  // "Consider adding a reveal" is "Add a reveal"; "consider a shorter cut" is "Make a shorter cut".
  s = s.replace(/^(?:consider|try)\s+(\w+?)ing\b/i, (_m, stem: string) => baseVerb(stem)).replace(/^consider\s+(?=(?:a|an)\b)/i, "make ");
  // Placement lists live in their own field.
  s = s.replace(/\s+(?:for|on|of|in|across)\s+(?:(?:Meta|TikTok|YouTube|Snapchat|Pinterest|LinkedIn|Instagram|Facebook)[^.;,]*?)(?:(?:,\s*|\s+and\s+)(?:Meta|TikTok|YouTube|Snapchat|Pinterest|LinkedIn|Instagram|Facebook)[^.;,]*?)*(?=[.;,]|$)/g, "");
  // "around the 0:44 mark" and "to something like '…'" name a moment and an example, both shown elsewhere.
  s = s.replace(/\s+(?:around|at|near|by|from)\s+the\s+\d{1,2}:\d{2}(?:\s+(?:mark|point|moment))?/gi, "").replace(/\s+(?:to\s+)?something like\b.*$/i, "");
  // Moments mid-sentence ("from 0:00") are shown beside the title.
  // A range is removed whole, whatever joins its two ends ("from 0:06 through 0:22", "through 0:00-0:40"): removing only one end left
  // "Add burned-in captions for the spoken lines through" (SIG-005).
  s = s.replace(/\s+(?:at|from|between|by|around|after|before|until|till|during|within|through|throughout|across|over)\s+\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and|through|thru|until|till)\s*\d{1,2}:\d{2})?(?:\s+onwards?)?/gi, "");
  // A bare range naming which part ("compress the 0:00-0:30 setup") is shown beside the title too.
  s = s.replace(/\s+\d{1,2}:\d{2}(?:\s*[–-]\s*\d{1,2}:\d{2})?(?=\s+[a-z])/gi, "");
  // First sentence or clause, and nothing bracketed or given as an example.
  s = s.replace(/\s*\([^)]*\)?/g, "").replace(/\s*[,;:–—-]?\s*\b(?:e\.?g\.?|i\.?e\.?|for example|for instance|such as)\b.*$/i, "");
  s = s.split(/(?<=[.;!?])\s|\s[–—]\s|:\s/)[0].replace(/[.;:\s]+$/, "");
  // An alternative ("..., or overlay a lower third") is a second option, not the title.
  s = s.replace(/,?\s+or\s+\w+(?:\s+\w+){0,6}$/i, (m) => (m.startsWith(",") ? "" : m));
  if (s.length > MAX_TITLE) {
    const unquoted = s.replace(/\s+['‘“"][^'’”"]{12,}['’”"](?=\s|$)/g, "").replace(/\s{2,}/g, " ");
    if (unquoted !== s && unquoted.split(/\s+/).length >= 3) s = unquoted;
  }
  if (s.length > MAX_TITLE) {
    for (const br of BREAKS) {
      const parts = s.split(br);
      // Never a break that leaves a verb without the complement it needs ("Pair the existing headline" | "with the claim").
      if (parts.length > 1 && parts[0].length >= 20 && parts[0].length <= MAX_TITLE && parts[0].split(/\s+/).length >= 4 && !GENERIC_OBJECT.test(parts[0]) && withoutBrokenQuote(parts[0]) === parts[0] && !NEEDS_COMPLEMENT.some(([verb, needs]) => verb.test(parts[0]) && !needs.test(parts[0])) && !cutMidPhrase(parts[0], s)) {
        s = parts[0];
        break;
      }
    }
  }
  // Still long: end the title where the instruction's object ends (before "during", "while", "so", "that", ...), never mid-phrase.
  // The last such break that still fits, so the title keeps as much of the object as it can ("...comparison frame" before "showing").
  if (s.length > MAX_TITLE) {
    const words = s.split(" ");
    // A manner adverb after the object ("…weight of the bottle | slightly relative to…") is a break too.
    const startsModifier = (i: number) => MODIFIER_LEAD.test(words[i]) && i + 1 < words.length && (MANNER_ADVERB.test(words[i + 1]) || /^[a-z]{3,}ed$/.test(words[i + 1]));
    // Before a participle that starts a modifier ("…near the label text | identifying that mechanism"), as before "showing".
    const participle = (i: number) => /^[a-z]{4,}ing$/.test(words[i]) && !ING_NOUN.test(words[i]);
    const joinsAction = (i: number) => words[i] === "and" && i + 1 < words.length && (/^[a-z]{3,}ing$/.test(words[i + 1]) || TITLE_VERB.test(words[i + 1]));
    const breaks = words.map((w, i) => (i >= 4 && (OBJECT_END.test(w) || PARTICIPLE_BREAK.test(w) || MANNER_ADVERB.test(w) || startsModifier(i) || joinsAction(i) || participle(i)) && words.slice(0, i).join(" ").length <= MAX_TITLE ? i : -1)).filter((i) => i > 0);
    // The last break that leaves a complete phrase ("…of the bottle", not "…of the bottle slightly relative").
    const whole = s;
    const fits = breaks.filter((i) => !cutMidPhrase(words.slice(0, i).join(" "), whole));
    if (fits.length || breaks.length) s = words.slice(0, (fits.length ? fits : breaks)[(fits.length ? fits : breaks).length - 1]).join(" ");
  }
  if (s.length > MAX_TITLE) s = "";
  for (let i = 0; i < 5 && TITLE_TRAIL.test(s); i++) s = s.replace(TITLE_TRAIL, "").trim();
  s = s.replace(/[,;:\s]+$/, "");
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// Whether a title can be shown: an instruction of 3 to 12 words, under 70 characters, beginning with an action, naming what it acts
// on, with nothing left open (no trailing connective, unclosed bracket, example or conditional fragment).
const TITLE_VERB = /^(?:pair|angle|tilt|turn|rotate|reframe|zoom|pan|film|vary|diversify|rephrase|insert|compress|condense|break up|overlay|layer|put|caption|subtitle|support|source|clear|lift|add|adjust|align|bring|build|change|clarify|crop|cut|delay|enlarge|extend|feature|give|hold|improve|include|increase|introduce|keep|lead|lengthen|lift|lower|make|move|name|open|place|position|raise|re-?(?:export|record|shoot|film|cut|order|frame|size|position|write|word|place|balance|time|edit|crop|render|encode|phrase|style|colou?r|light|structure|sequence|work|move|duce|move|arrange|build|create|state|label|caption|grade|mix|master|upload|use|vise|visit|tain|inforce)|reduce|remove|replace|reposition|resize|rework|separate|set|shorten|show|simplify|slow|speed|split|start|state|strengthen|swap|test|tighten|trim|use|cite|close|end|frame|highlight|lighten|darken|brighten|soften|sharpen|space|stack|centre|center|anchor|pair|cap|land|front-load|declutter|balance|export|cut down|try|film|shoot|record|hold|drop|delete|apply|limit|match|fix|ensure|repeat|restate|reinforce|surface|establish|mention|caption|signpost|reveal|tease|demonstrate|say|speak|voice|firm|firm up|tie|link|connect|recap|summari[sz]e|echo|mirror|sync|time|retime|pace|flip|freeze|loop|blur|mute|emphasi[sz]e|de-emphasi[sz]e|spell out|call out|point to|end on|open on|explain|quantify|specify|attribute|credit|label|tag|translate|localise|localize|reorder|sequence)\b/i;
const VAGUE_END = /\b(?:shot|moment|element|thing|things|section|part|bit|piece|content|it|this|that|one)$/i;
const GENERIC_OBJECT = /^(?:add|include|introduce|insert|show|use|improve|change|fix|move|put|place|cut|make)\s+(?:(?:a|an|the|some|more|key|new|brief|short|small|quick|simple|clear|on-screen|onscreen|text|condensed|shorter|second|single)\s+)*(?:text|texts|sequence|shot|scene|element|visual|graphic|overlay|text overlay|caption|captions|moment|section|part|content|on-screen text|copy|logo|stat|statistic|reference|version|cutaway|insert|tag|wordmark|cta|call to action|card|edit|change)$/i;
// A heading that only makes sense beside other text ("Use that instead", "Make this clearer", "Fix the issue above") is not one a person
// can copy into a brief: the object it points to is somewhere else.
const CONTEXT_DEPENDENT = /^\w+(?:\s+\w+)?\s+(?:that|this|it|them|these|those)\b|\b(?:above|below|accordingly)\s*$|\bthe (?:issue|problem|point|item|above)\b/i;
export function isGoodTitle(t: string): boolean {
  const s = t.trim();
  if (CONTEXT_DEPENDENT.test(s)) return false;
  const words = s.split(/\s+/);
  if (words.length < 3 || words.length > 16 || s.length > MAX_TITLE) return false;
  if (!TITLE_VERB.test(s) || SUBORDINATE.test(s)) return false;
  if (TITLE_TRAIL.test(s) || /[([{…]|\.\.\.|\b(?:e\.?g|i\.?e)\b|\d{1,2}:\d{2}|\[|\bF@|\bT@|X:/i.test(s)) return false;
  if (withoutBrokenQuote(s) !== s) return false;
  // "Add a text", "Add a sequence": an action with only a generic noun says nothing an editor can act on.
  if (GENERIC_OBJECT.test(s)) return false;
  if (words.length <= 5 && VAGUE_END.test(s) && /^\S+(?:\s+\S+)?\s+(?:the|a|an|this|that|its|their)\s+\S+$/i.test(s)) return false;
  return true;
}

// The controlled fallback when no good title can be written from the recommendation's own words: from what it changes.
const ELEMENT_NOUN: Record<string, string> = { disclosure: "disclosure", caption: "captions", text: "on-screen text", logo: "logo", brand: "branding", product: "product", cta: "call to action", music: "music", voiceover: "voiceover", offer: "offer", opening: "opening", length: "overall length", scene: "sequence" };
const MASS_NOUN = /(?:text|copy|wording|music|branding|footage|b-roll|narration)$/i;
const article = (n: string) => (/s$/.test(n) && !/ss$/.test(n)) || MASS_NOUN.test(n) ? "" : /^[aeiou]/i.test(n) ? "an " : "a ";
const DIRECTION_TITLE: Record<Direction, (n: string) => string> = {
  increase: (n) => `Make the ${n} more prominent`,
  decrease: (n) => `Tone down the ${n}`,
  add: (n) => `Add ${article(n)}${n}`,
  remove: (n) => `Remove the ${n}`,
  shorten: (n) => `Shorten the ${n}`,
  extend: (n) => `Hold the ${n} longer`,
  earlier: (n) => `Bring the ${n} in earlier`,
  later: (n) => `Move the ${n} later`,
  maintain: (n) => `Keep the ${n} as it is`,
};
// The words that name what the instruction acts on: the element and up to three describing words before it ("fake-vs-real packaging
// comparison", "benefit headline"), taken from the instruction itself, never invented.
const MODIFIER_STOP = /^(?:a|an|the|this|that|these|those|its|their|your|our|his|her|some|more|less|fewer|key|new|brief|quick|short|small|second|first|one|two|another|single|clear|simple|large|larger|big|bigger|bold|persistent|to|of|for|in|on|at|with|and|or|but|as|from|by|into|onto|than|then|so|if|when|while|during|after|before|between|through|throughout|per|via|about|over|under|until|like|plus|is|are|was|were|be|it|any|each|every|all|both|either|neither|such|only|also|still|just|even)$/i;
// Acronyms and names keep their capitals ("CTA", "UGC", "Hismile"); ordinary words are lower case inside a title.
const keepCase = (w: string) => (/^[A-Z0-9]{2,}s?$/.test(w) || /^[A-Z][a-z]+[A-Z]/.test(w) ? w : w.toLowerCase());
function nounPhrase(text: string, element: string): string | null {
  const re = new RegExp(ELEMENTS[element].source, "i");
  const m = re.exec(text);
  if (!m) return null;
  const before = text.slice(0, m.index).trim().split(/\s+/).slice(-3);
  const mods: string[] = [];
  for (let i = before.length - 1; i >= 0; i--) {
    // "and/or", "fake/real": a choice between words is not one describing word; stop rather than glue it into "andor".
    if (/[/|]/.test(before[i])) break;
    const w = before[i].replace(/[^\w'’-]/g, "");
    if (!w || MODIFIER_STOP.test(w) || TITLE_VERB.test(w) || /^\d/.test(w)) break;
    mods.unshift(keepCase(w));
  }
  // "with the product": the element's own following noun, when the element word is generic ("a comparison of the packaging").
  const after = text.slice(m.index + m[0].length).match(/^\s+of\s+(?:the\s+)?([a-z][\w-]*(?:\s+[a-z][\w-]*)?)/i)?.[1];
  const phrase = [...mods, keepCase(m[0])].join(" ");
  return mods.length === 0 && after ? `${phrase} of the ${after.toLowerCase()}` : phrase;
}
export function fallbackTitle(r: Pick<Recommendation, "actions" | "edit" | "title" | "criteria">): string {
  const source = r.actions.map((a) => a.text).join(" ") || r.edit || r.title;
  const intent = intentsOf(source)[0];
  if (intent && ELEMENT_NOUN[intent.element]) {
    const phrase = nounPhrase(source, intent.element);
    const specific = phrase && phrase.split(" ").length > 1 ? phrase : null;
    if (specific) return DIRECTION_TITLE[intent.dir](specific);
    // Only the generic noun is known: name the element with its purpose where the instruction gives one.
    let purpose = source.match(/\b(?:naming|showing|stating|explaining|introducing|highlighting|with)\s+(?:the\s+)?([a-z][\w-]*(?:\s+[a-z][\w-]*){0,2})/i)?.[1] ?? "";
    for (let i = 0; i < 3 && TITLE_TRAIL.test(purpose); i++) purpose = purpose.replace(TITLE_TRAIL, "").trim();
    if (purpose && intent.dir === "add") {
      const t = `${DIRECTION_TITLE.add(ELEMENT_NOUN[intent.element])} ${source.match(/\b(naming|showing|stating|explaining|introducing|highlighting|with)\b/i)?.[1].toLowerCase()} the ${purpose.toLowerCase()}`;
      if (isGoodTitle(t)) return t;
    }
    return DIRECTION_TITLE[intent.dir](ELEMENT_NOUN[intent.element]);
  }
  const c = r.criteria[0];
  // The check's own name, as a last resort, in its own capitals ("Improve CTA and objective alignment", never "cTA").
  return c ? `Improve ${keepCase(c.split(" ")[0])}${c.slice(c.split(" ")[0].length)}` : "Refine this part of the creative";
}

// Titles Signal writes for its own measured findings and requirements, where the instruction text is a template.
const MEASURED_TITLE: [RegExp, string][] = [
  [/^v3-m-framing_safe_zones-safe_zone/, "Move key content inside the safe zone"],
  [/^v3-m-framing_safe_zones-shape_fit/, "Export in the recommended shape"],
  [/^v3-m-opening_window-hook_timing/, "Bring the hook into the opening window"],
  [/^v3-m-opening_window-message_timing/, "State the main message earlier"],
  [/^v3-m-pacing_duration-duration/, "Cut a shorter version"],
  [/^group-safezone$/, "Move key content inside the safe zones"],
];
// An instruction that only keeps something as it is ("Keep the disclaimer exactly as worded … (do not shorten it); this is a labelling
// requirement, not a hook element to change") asks for no edit. A change after the keeping ("keep the wording but increase its size") is one.
const PRESERVE_ONLY = /^\s*(?:no change\b|(?:(?:at|from|between|around|during)\s+[\d:–\s-]+(?:and\s+\d{1,2}:\d{2})?,\s*)?(?:keep|retain|leave|preserve|maintain)\b)/i;
const CHANGE_VERB = /\b(?:add|move|increase|raise|enlarge|reduce|shorten|trim|cut|remove|replace|swap|change|rework|rewrite|reword|rerecord|show|state|bring|place|put|insert|introduce|make|use|split|tighten|speed|slow|extend|lengthen|darken|brighten|lighten|bold|boost|resize|reposition|crop|caption|translate|improve|simplify|clarify|emphasi[sz]e)\b/i;
// "Keep a continuous shot of the man gargling" asks for a shot: only keeping something as it already is ("exactly as worded", "unchanged",
// "fully visible") asks for nothing.
const AS_IT_IS = /\b(?:as (?:it )?is|as worded|as written|unchanged|exactly|intact|in place|the same|as it stands|fully visible|full wording)\b/i;
export function onlyPreserves(text: string): boolean {
  if (!PRESERVE_ONLY.test(text) || !AS_IT_IS.test(text)) return false;
  const rest = text.replace(/\([^)]*\)/g, "").replace(/\b(?:do not|don't|never|not|without|rather than|instead of)\b[^,;.]*/gi, "").replace(PRESERVE_ONLY, "");
  return !CHANGE_VERB.test(rest);
}
const GENERIC_MEASURED = /the evidence names the tightest moment|tightest moment is named|^Cut a shorter version, keeping the hook|^Bring the first meaningful hook forward|^State the primary message earlier|^Move key content inside the safe zones?\.?$/i;
const TECH_TITLE: Record<string, string> = {
  "Aspect ratio": "Re-export in an accepted aspect ratio",
  "Minimum resolution": "Re-export at a higher resolution",
  "Video length limits": "Bring the length within the limit",
  "File size": "Reduce the file size",
  Bitrate: "Re-encode at a higher bitrate",
};

// Every scoring check's own name: "Improve <check>" says which score moves, not what to change.
const CHECK_NAMES = new Set([...CATEGORIES.map((c) => c.label), ...CRITERION_REGISTRY.map((c) => c.label)].map((l) => l.toLowerCase()));
function* titleCandidates(r: Recommendation): Generator<string> {
  // A measured finding keeps a specific title made from its own evidence (v3/view.ts specificMeasured); the controlled title is used
  // only for the generic template instruction.
  for (const [re, t] of MEASURED_TITLE) if (re.test(r.id) && (GENERIC_MEASURED.test(r.edit) || !isGoodTitle(shortTitle(r.title)))) yield t;
  if (MEASURED_TITLE.some(([re]) => re.test(r.id))) yield shortTitle(r.title);
  if (r.kind === "technical") {
    const name = r.criteriaRaw[0] ?? "";
    if (TECH_TITLE[name]) yield TECH_TITLE[name];
  }
  // The recommendation's own title, then its first instruction, then the controlled fallback: never a broken fragment. A stored
  // title cut short at a character limit ("...verbal mention so view") or one that only names the scoring check ("Improve hook
  // effectiveness") is passed over for the instruction's own words.
  const full = [...r.actions.map((a) => a.text), r.edit, r.summary].join(" ");
  const namesOnlyCheck = (t: string) => CHECK_NAMES.has(t.toLowerCase().replace(/^improve\s+(?:the\s+)?/, "")) && /^improve\b/i.test(t) || [...r.criteria, ...r.criteriaRaw].some((c) => t.toLowerCase() === `improve ${c.toLowerCase()}`);
  if (makesDisclosureLegible(r)) yield "Make the disclosure text easier to read";
  // A stored title of three words or fewer ("Shorten the offer") is often a label, not the instruction: the instruction's own words win
  // when they make a good title.
  const fromAction = shortTitle(r.actions[0]?.text ?? "");
  // So does the instruction's own title when it says everything the stored one does and more ("Add an on-screen brand" against "Add a
  // small persistent on-screen brand/product name text").
  const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length > 2 && !STOP.has(w)));
  const stored = words(r.title ?? "");
  const narrower = stored.size > 0 && [...stored].every((w) => words(fromAction).has(w)) && words(fromAction).size > stored.size;
  if (((r.title ?? "").trim().split(/\s+/).length <= 3 || narrower) && isGoodTitle(fromAction) && !namesOnlyCheck(fromAction) && !GENERIC_OBJECT.test(fromAction)) yield fromAction;
  for (const [i, source] of [r.title, r.actions[0]?.text, r.edit].entries()) {
    const t = shortTitle(source ?? "");
    if (i === 0 && (cutShort(source ?? "", full) || cutMidPhrase(source ?? "", full) || contradictsInstruction(source ?? "", full))) continue;
    if (isGoodTitle(t) && !namesOnlyCheck(t)) yield t;
  }
  // An edit that only makes a disclosure or qualifier easier to read says so.
  // The instruction's first clause, without a long compound modifier ("the hydrogen-peroxide-free/PAP claim" is "the claim").
  {
    const lead = /^\s*(?:(?:at|from|within|between|around|during|by|until)\s+\d{1,2}:\d{2}(?:\s*(?:[–-]|to|or|and)\s*(?:\d{1,2}:)?\d{2})?|(?:if|where|when|for)\b[^,]{0,60}),\s*/i;
    const clause = (r.actions[0]?.text || r.edit || "").replace(/\([^)]*\)/g, "").replace(lead, "").split(/[,;.]\s|\s[–—]\s/)[0];
    const t = shortTitle(clause.replace(/\s+[\w-]+\/[\w/+-]+|\s+\w+(?:-\w+){2,}/g, "").replace(/\s{2,}/g, " "));
    if (isGoodTitle(t) && !namesOnlyCheck(t) && !GENERIC_OBJECT.test(t)) yield t;
  }
  // An instruction that opens by saying what not to change ("No change recommended to the caveat itself; keep its full wording. If
  // available, the creator could add a visual that shows …") has its action in a later sentence.
  for (const sentence of (r.actions[0]?.text || r.edit || "").replace(/\([^)]*\)/g, "").split(/(?<=[.;])\s+/).slice(1)) {
    if (PRESERVE_ONLY.test(sentence)) continue;
    const t = shortTitle(sentence);
    if (isGoodTitle(t) && !namesOnlyCheck(t) && !GENERIC_OBJECT.test(t)) yield t;
  }
  // A generic action ("Add a text overlay") is completed with what the instruction says it is for ("to anchor the curiosity gap").
  const instruction = r.actions.map((a) => a.text).join(" ") || r.edit || "";
  for (const source of [r.actions[0]?.text, r.edit, r.title]) {
    // "Add on-screen text reinforcing" (a title cut after its participle) is the generic "Add on-screen text".
    const short = shortTitle(source ?? "");
    const generic = GENERIC_OBJECT.test(short) ? short : short.replace(/\s+\w+ing$/i, "");
    if (!GENERIC_OBJECT.test(generic)) continue;
    // "to anchor the hook", "so the brand is seen": a purpose, not "soften to a first-person observation".
    let purpose = instruction.replace(/\([^)]*\)/g, "").match(/\b(?:(?<!\b(?:soften|change|switch|reduce|cut|trim|shorten|move|swap|add|up|down|close|next|due|according|compared|similar|equivalent|prior|thanks|relative)\s)to\s+(?!(?:a|an|the|this|that|its|their|one|first|second|\d)\b)[a-z]+|so (?:that )?(?:the |viewers?|muted|it|they)\b)[^.,;:–—]{2,60}/i)?.[0] ?? "";
    for (let i = 0; i < 4 && TITLE_TRAIL.test(purpose); i++) purpose = purpose.replace(TITLE_TRAIL, "").trim();
    // The whole purpose clause when it fits; never a clause cut at a word count.
    // The whole purpose clause when it fits; otherwise the clause up to a natural break ("to give a clear next step" from "... beyond
    // the verbal mention"), never cut at a word count.
    let p2 = purpose;
    for (let k = 0; k < 4 && p2; k++) {
      const t = `${generic} ${p2}`.replace(/\s+(?:immediately|instead|here|there)$/i, "");
      if (isGoodTitle(t)) yield t;
      const at = p2.search(/\s+(?:beyond|for|in|on|at|with|by|from|during|within|after|before|than|as|so|instead|rather|without|across)\s+(?!.*\s(?:beyond|for|in|on|at|with|by|from|during|within|after|before|than|as|so|instead|rather|without|across)\s)/i);
      if (at <= 0 || p2.slice(0, at).split(/\s+/).length < 3) break;
      p2 = p2.slice(0, at);
    }
  }
  yield fallbackTitle(r);
}

// SIG-004/005: what makes a title unusable. Checked on every candidate and on the title that is finally shown, never only on the stored
// one: earlier repairs added words to a list of bad endings (TITLE_TRAIL), and every word not on the list ("through", "fewer", "per")
// still reached customers. These are grammatical classes and relations to the instruction, not known bad titles.
const TITLE_END_CLOSED = /\b(?:a|an|the|this|that|these|those|its|their|your|our|to|of|for|with|at|by|from|into|onto|than|rather|instead|as|per|via|through|throughout|until|till|between|during|within|across|towards?|against|about|after|before|like|including|such|and|or|but|so|if|when|while|where|which|who|whose|is|are|was|were|be|been|has|have|had|will|would|should|could|can|may|might|must|e\.?g|i\.?e|versus|vs|very|too|also|both|either|each|every|any|some|all|no|not|whether|because|since|unless|whilst|plus)\.?$/i;
const QUANTIFIER_AFTER_PREP = /\b(?:to|into|with|from|for|of|by|than)\s+(?:fewer|more|less|several|many|most|other)$/i;
const ARTICLE_THEN_FUNCTION = /\b(?:the|a|an)\s+(?:as|to|of|for|from|by|with|and|or|the|a|an|at|into|than|per|via|is|are|that|this|it)(?![\w-])/i;
const NEEDS_COMPLEMENT: [RegExp, RegExp][] = [[/^(?:pair|swap|contrast|compare)\b/i, /\b(?:with|for|against|to|and)\b/i]];
export type TitleProblem = "empty" | "not_instruction" | "closed_class_end" | "dangling_quantifier" | "broken_phrase" | "missing_complement" | "cut_mid_phrase" | "contradicts_instruction" | "unsupported_action" | "orphaned_connective" | "malformed";
export function titleProblems(title: string, instruction = ""): TitleProblem[] {
  const t = (title ?? "").replace(/\s+/g, " ").trim();
  if (!t) return ["empty"];
  const out = new Set<TitleProblem>();
  if (!isGoodTitle(t)) out.add("not_instruction");
  const bare = t.replace(/[.!?]+$/, "");
  if (TITLE_END_CLOSED.test(bare)) out.add("closed_class_end");
  if (QUANTIFIER_AFTER_PREP.test(bare)) out.add("dangling_quantifier");
  if (NEEDS_PREPOSITION.test(bare) && !/\b(?:make|keep|hold|leave|get|stay|stays|is|are)\b[^.]*\b\w+$/i.test(bare)) out.add("closed_class_end");
  if (ARTICLE_THEN_FUNCTION.test(bare.replace(/[“"'‘][^”"'’]*[”"'’]/g, "q"))) out.add("broken_phrase");
  for (const [verb, needs] of NEEDS_COMPLEMENT) if (verb.test(bare) && !needs.test(bare)) out.add("missing_complement");
  if (sentenceProblems(bare, { sentence: false }).some((p) => p !== "dangling_end")) out.add("malformed");
  // "Add a short note beside the pack identifying": a participle left at the end of a title is waiting for its object, unless the verb
  // takes an object and a participle ("Show the product working", "Keep the presenter talking").
  const lastWord = (bare.split(" ").pop() ?? "").toLowerCase();
  if (/^[a-z]{4,}ing$/.test(lastWord) && !ING_NOUN.test(lastWord) && !/^(?:show|keep|leave|have|get|start|stop|set|catch|film|capture|record|shoot|open|end|hold|see)\b/i.test(bare)) out.add("cut_mid_phrase");
  if (instruction) {
    if (cutMidPhrase(t, instruction)) out.add("cut_mid_phrase");
    if (contradictsInstruction(t, instruction)) out.add("contradicts_instruction");
    // "Add burned-in captions through repeating …" over "… through 0:00-0:40 repeating …": the moment went, its preposition stayed.
    for (const m of instruction.matchAll(/\b(through|from|between|until|till|during|at|around|by|within|after|before)\s+\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and|through)\s*\d{1,2}:\d{2})?s?\s+([a-z][\w'-]*)/gi)) {
      if (new RegExp(`\\b${m[1]}\\s+${m[2].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(bare)) out.add("orphaned_connective");
    }
    // A direction the title asks for that the instruction never does ("Remove …" over "keep the narration on …").
    const ti = intentsOf(t);
    const fi = intentsOf(instruction);
    const verb = bare.split(" ")[0].toLowerCase();
    if (ti.length > 0 && !ti.some((x) => fi.some((y) => y.dir === x.dir)) && !new RegExp(`\\b${verb.slice(0, Math.max(4, verb.length - 1))}`, "i").test(instruction)) out.add("unsupported_action");
  }
  return [...out];
}

// The title shown: the first candidate, in order of preference, with no problem; otherwise a conservative title made from what the
// instruction does to which element, or from the check it addresses (never a fragment, never invented specificity).
// SIG-030: every candidate is checked by one grammar check (rec-heading.ts headingProblems) and the most specific complete one wins:
// the model's own heading (new analyses), the earlier candidates made from the instruction's words, and a heading built from the
// instruction's parts (what to change, not what to keep). A measured finding keeps Signal's own wording. Only when none is complete is
// a structured title used, then a complete action for the check (counted as a fallback, never "Improve <check>").
function titleFor(r: Recommendation): { title: string; fallback: boolean; source: string } {
  const full = [...r.actions.map((a) => a.text), r.edit].filter(Boolean).join(" ");
  const measured = /^v3-m-|^group-/.test(r.id);
  const candidates: HeadingCandidate[] = [];
  // The earlier method's candidates come in its order of preference: its first complete one stands for all of them.
  // A measured finding's heading is Signal's own, written from its evidence (v3/view.ts specificMeasured, duration-advice.ts): when it
  // is complete it is used whole, placements and all ("Cut a 15-second version for Meta Stories and TikTok"); the fixed template is only
  // for one that is not (production, 17 Dec: shortening dropped the placements and implied one target for all four).
  if (measured && r.title && headingProblems(r.title).length === 0 && !isCategoryHeading(r.title, r.criteria) && !/^(?:Move key content|Keep key content|Cut a shorter version)\b/.test(r.title)) return { title: r.title, fallback: false, source: "existing" };
  const support = [r.issue, r.summary].filter(Boolean).join(" ");
  // Every candidate must be whole against its own instruction and about this edit (headingValidation), not only grammatical.
  const earlier = titleCandidates(r).find((t) => t && titleProblems(t, full).length === 0 && headingProblems(t).length === 0 && (measured || (excerptProblems(t, full).length === 0 && headingConsistent(t, `${full} ${support}`))));
  if (measured && earlier) return { title: earlier, fallback: false, source: "existing" };
  if (r.modelHeading && !measured) candidates.push({ text: r.modelHeading, source: "model" });
  if (earlier) candidates.push({ text: earlier, source: "existing" });
  // Taken from the recommendation's first instruction: the heading names its lead action, never a later one merged into it.
  // Both checks apply: the earlier one (titleProblems) still guards what it was written for, unless it would leave only a heading too
  // short to say what changes.
  const allFaithful = measured ? [] : faithfulHeadings(r.actions[0]?.text || r.edit);
  const strict = allFaithful.filter((f) => titleProblems(f, full).length === 0);
  const faithful = strict.some((f) => f.split(/\s+/).length >= 5) ? strict : allFaithful;
  if (!measured) {
    const built = buildHeading({ instruction: r.actions.map((a) => a.text).join(" ") || r.edit });
    if (built) candidates.push({ text: built.heading, source: built.source });
    // Every place the instruction's change can stop whole: there is always a faithful heading to choose (no fallback needed).
    for (const f of faithful) candidates.push({ text: f, source: "clause" });
  }
  const chosen = chooseHeading(candidates, full, r.criteria, support);
  if (chosen && !chosen.fallback) return { title: chosen.heading, fallback: false, source: chosen.source };
  // Fallbacks, each only when it is about this edit: a template that names another action is never put on an instruction (production,
  // 17 Dec: "Caption the key spoken lines" on an edit about a silent gap).
  const structured = fallbackTitle(r);
  if (headingProblems(structured).length === 0 && !isCategoryHeading(structured, r.criteria) && (measured || (excerptProblems(structured, full).length === 0 && headingConsistent(structured, `${full} ${support}`) && sameKindOfEdit(structured, r.actions[0]?.text || r.edit)))) return { title: structured, fallback: false, source: "structured" };
  const category = categoryAction(r.criteria[0]);
  if (measured || (headingConsistent(category, `${full} ${support}`) && sameKindOfEdit(category, r.actions[0]?.text || r.edit))) return { title: category, fallback: true, source: "category" };
  // The instruction's own first clause, whole, before a template about something else.
  const whole = faithful[faithful.length - 1];
  return whole ? { title: whole, fallback: true, source: "clause" } : { title: category, fallback: true, source: "category" };
}

// A complete action for a check, for the rare instruction no heading can be built from. Named as an action, never as the check.
const CATEGORY_ACTION: Record<string, string> = {
  "Hook effectiveness": "Strengthen the opening hook",
  "Message clarity": "State the main message more plainly",
  "Value proposition": "Make the product's benefit explicit",
  "Credibility and persuasion": "Support the main claim with visible proof",
  "CTA and objective alignment": "Make the call to action explicit",
  "Product and brand presence": "Show the product and brand more clearly",
  "Narrative structure": "Tighten the order of the story",
  "Sound-on and sound-off experience": "Caption the key spoken lines",
  "Pacing and duration suitability": "Tighten the pacing",
  "Placement framing and safe zones": "Keep key content inside the safe zones",
  "Text presentation and legibility": "Make the on-screen text easier to read",
  "Platform-native execution": "Make the edit feel native to the placement",
  "Opening window and timing": "Bring the main message into the opening seconds",
  "Audience relevance": "Speak more directly to the intended audience",
};
export function categoryAction(criterion: string | undefined): string {
  return (criterion && CATEGORY_ACTION[criterion]) ?? "Revise this part of the creative";
}

// The last check before a heading is shown (live-data.ts, the PDF and the shared page read the same recommendations): a heading that
// fails the grammar check, or names only the check, is rebuilt. Never a broken sentence on screen.
export function ensureHeading(r: Recommendation): { rec: Recommendation; rebuilt: boolean } {
  if (headingValidation(r).length === 0) return { rec: r, rebuilt: false };
  const t = titleFor(r);
  return { rec: { ...r, title: formatTitle(t.title) }, rebuilt: true };
}

// Every reason a recommendation's heading cannot be shown: its grammar, a heading that only names the check, and, for a heading taken
// from the instruction, words taken out from between its words or an end inside a phrase; and a heading about something the
// instruction and problem never mention. Signal's own measured headings are written from their evidence and are judged on grammar.
export function headingValidation(r: Pick<Recommendation, "id" | "title" | "criteria" | "actions" | "edit" | "issue" | "summary" | "modelHeading">): string[] {
  const own = !!r.modelHeading && normaliseModelHeading(r.modelHeading).toLowerCase() === r.title.toLowerCase();
  const out: string[] = [...(own ? modelProblems(r.title) : headingProblems(r.title))];
  if (isCategoryHeading(r.title, r.criteria)) out.push("category");
  if (/^v3-m-|^group-/.test(r.id)) return out;
  const full = [...r.actions.map((a) => a.text), r.edit].filter(Boolean).join(" ");
  if (!own) out.push(...excerptProblems(r.title, full));
  if (!headingConsistent(r.title, `${full} ${r.issue ?? ""} ${r.summary ?? ""}`)) out.push("inconsistent");
  if (!sameKindOfEdit(r.title, r.actions[0]?.text || r.edit)) out.push("different_action");
  return out;
}

// An edit whose only work is to make a disclosure or qualifier easier to read (larger, more contrast), never to reduce it.
function makesDisclosureLegible(r: Recommendation): boolean {
  // Moving a disclaimer out of the interface margin is a placement edit, even when it says to keep it legible (SIG-003).
  // An "add" inside a bracketed example ("(e.g. add a solid background strip)") is how the text is made legible, not an addition.
  return r.actions.length > 0 && r.actions.every((a) => DISCLOSURE.test(a.text) && IMPROVE.test(a.text) && !weakensDisclosure(a.text) && !/\b(?:add|insert|introduce)\b/i.test(a.text.replace(/\([^)]*\)/g, "")) && familyOf(a.text) !== "move");
}

// Whether a stored title stops mid-phrase: it is the start of the instruction and the instruction carries on with words that still
// belong to the same phrase ("Add on-screen text reinforcing" + "the spoken CTA"). Stopping at a clause boundary is fine.
const MANNER_ADVERB = /^(?!(?:apply|supply|reply|family|jelly|belly|holy|early|only|daily|weekly|monthly|ugly|silly|rely|fly|ally)$)[a-z]{3,}ly$/;
const NEEDS_PREPOSITION = /\b(?:relative|relevant|similar|close|next|due|prior|related|specific|unique|central|true|faithful|equal|identical|connected|linked|tied|attached|adjacent|subject|contrary|opposite|proportional|comparable|parallel|according|ahead|instead|regardless|aware|capable|typical|indicative|independent|consistent|compatible|familiar|different|distinct|separate|clear)$/i;
const CLAUSE_BOUNDARY = new Set(["|", "to", "so", "because", "which", "that", "during", "while", "when", "before", "after", "between", "from", "by", "with", "across", "until", "throughout", "alongside", "instead", "rather", "for", "at", "in", "on", "and", "or", "as", "e", "eg", "such", "if", "where", "then", "around", "within", "without", "into", "onto", "over", "under", "near", "since", "though", "although", "unless", "whereas", "once", "given", "rather", "instead", "onward", "onwards", "here", "there", "now", "later", "earlier", "first", "against", "like", "using", "through"]);
const DETERMINER = /^(?:that|this|these|those|the|a|an|its|their|his|her|our|your|it|them|what|how|which|who|whose|each|every|any|some|all|both)$/;
const DEGREE = /^(?:most|more|less|least|very|too|highly|fully|quite|rather|particularly|especially)$/;
// A word that opens a modifier when an adverb or participle follows ("most directly tied", "already implied by the headline").
const MODIFIER_LEAD = /^(?:most|more|less|least|already|also|still|currently|previously|originally|just)$/;
// Words ending in -ing that are nouns or verbs in their own right, never the start of a participle phrase.
const ING_NOUN = /^(?:bring|string|spring|thing|nothing|anything|everything|something|morning|evening|ceiling|clothing|building|during|according|lighting|ending|opening|heading|wording|setting|timing|meaning|pricing|packaging|branding|recording|beginning|swing|sling|sting|padding|spacing|framing|pacing|messaging|offering|feeling|footing|listing|landing)$/;
export function cutMidPhrase(title: string, full: string): boolean {
  const norm = (t: string) => t.toLowerCase().replace(/[,;:.()\[\]—–!?]+/g, " | ").replace(/[^a-z0-9|'’\s-]/g, " ").replace(/\s+/g, " ").trim();
  const T = norm(title).replace(/(?:\s\|)+$/, "");
  // Moments and bracketed examples sit between a title's words in the instruction ("the explanation at 0:16-0:20 ('...') since").
  // "Consider reducing the visual weight of the bottle" is compared as "reduce the visual weight of the bottle", as titles are written.
  const F = norm(full.replace(/\b(?:consider|try)\s+(\w+?)ing\b/gi, (_m, stem: string) => baseVerb(stem)).replace(/\s*\([^)]*\)/g, "").replace(/\s+(?:at|from|between|around|by|within|during|through|until)\s+\d{1,2}:\d{2}(?:\s*(?:[–-]|to|and|through|until)\s*(?:\d{1,2}:)?\d{2})?(?:\s+onwards?)?/gi, ""));
  if (!T || T.split(" ").length < 2) return false;
  let i = F.indexOf(T);
  let anchor = T;
  // A title written in other words than the instruction ("Trim the demo to the two steps most" over "…the demonstration … to the two steps
  // most clearly linked…") is checked from where its last words appear in the instruction.
  if (i < 0) {
    const tail = T.split(" ").slice(-4).join(" ");
    if (tail.split(" ").length < 4 || (i = F.indexOf(tail)) < 0) return false;
    anchor = tail;
  }
  const after = F.slice(i + anchor.length);
  if (!after.trim()) return false;
  if (!after.startsWith(" ")) return true;
  const next = after.trim().split(" ")[0].split("-")[0];
  const next2 = after.trim().split(" ")[1] ?? "";
  const last = T.split(" ").pop() ?? "";
  // "…near the label text identifying" | "that mechanism": a participle whose object follows is cut before it.
  if (/^[a-z]{3,}ing$/.test(last) && DETERMINER.test(next)) return true;
  // "…the two or three ingredients most" | "directly tied": a degree word or adverb ends nothing when what it modifies follows.
  if ((DEGREE.test(last) || MANNER_ADVERB.test(last)) && !CLAUSE_BOUNDARY.has(next)) return true;
  // "…ingredients" | "most directly tied to …", "…mechanism" | "more concretely distinguished": a modifier starts there, as a participle would.
  if (MODIFIER_LEAD.test(next) && (MANNER_ADVERB.test(next2) || /^[a-z]{3,}ed$/.test(next2))) return false;
  // A word that needs its preposition ("narration relevant" | "to the demonstration", "similar" | "to the opening") ends nothing.
  if (/^(?:to|of|with|from)$/.test(next) && NEEDS_PREPOSITION.test(T)) return true;
  // A participle after the object starts a modifier ("…comparison frame showing before and after"): the title may end before it.
  return !CLAUSE_BOUNDARY.has(next) && !/^[a-z]{3,}ing$/.test(next) && !PARTICIPLE_BREAK.test(next) && !MANNER_ADVERB.test(next);
}

// A title that names a different action on the same thing than the instruction does ("Add a CTA" over "move the existing CTA up",
// "Shorten the offer" over "show the offer sooner") misstates the edit.
export function contradictsInstruction(title: string, full: string): boolean {
  const ti = intentsOf(title);
  if (ti.length === 0) return false;
  // Read with and without its bracketed examples ("Add a brand mark (e.g. the tube or logo) earlier": "earlier" belongs to the mark, not to
  // the example): a contradiction must hold either way.
  return [full, full.replace(/\s*\([^)]*\)/g, "")].every((text) => {
    const fi = intentsOf(text);
    if (fi.length === 0) return false;
    return ti.some((t) => {
      const same = fi.filter((f) => f.element === t.element);
      return same.length > 0 && !same.some((f) => f.dir === t.dir);
    });
  });
}

// Acronyms and platform names as they are written, wherever a title came from.
const PLATFORM_NAMES: [RegExp, string][] = [[/\btiktok\b/gi, "TikTok"], [/\byoutube\b/gi, "YouTube"], [/\binstagram\b/gi, "Instagram"], [/\bfacebook\b/gi, "Facebook"]];
export function formatTitle(t: string): string {
  let s = t.replace(/\s+/g, " ").trim();
  s = s.replace(/\b(cta|ugc|roi|roas|cpc|cpm|ctr|cvr|cpa)(s?)\b/gi, (_m, a: string, pl: string) => `${a.toUpperCase()}${pl}`);
  for (const [re, to] of PLATFORM_NAMES) s = s.replace(re, to);
  s = s.replace(/\bmeta (reels|stories|feed)\b/gi, (_m, p: string) => `Meta ${p.charAt(0).toUpperCase()}${p.slice(1).toLowerCase()}`);
  s = s.replace(/\b(Instagram|Facebook|YouTube) (reels|stories|feed|shorts)\b/g, (_m, b: string, p: string) => `${b} ${p.charAt(0).toUpperCase()}${p.slice(1).toLowerCase()}`);
  return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : s;
}

export function alignMoments(r: Recommendation, duration: number | null): Recommendation {
  if (r.timestamps.length === 0) return r;
  const within = (t: number) => duration == null || t <= duration + 0.5;
  const ts = r.timestamps.filter(within);
  const lead = (r.actions[0]?.text ?? r.edit ?? "").match(/^\s*(?:at|from|between|around|by|within|during)\s+(\d{1,2}):(\d{2})\b/i);
  const named = lead ? Number(lead[1]) * 60 + Number(lead[2]) : null;
  const primary = named != null && within(named) ? (ts.find((t) => Math.abs(t - named) <= 1) ?? named) : (r.primaryTimestamps.find(within) ?? ts[0]);
  if (primary == null) return { ...r, timestamps: ts, primaryTimestamps: [], supportingTimestamps: [] };
  const all = [...new Set([...ts, primary])].sort((a, b) => a - b);
  return { ...r, timestamps: all, primaryTimestamps: [primary], supportingTimestamps: all.filter((t) => t !== primary) };
}

// Whether a stored title was cut off mid-word: its last word appears in the instruction only as the start of a longer word.
export function cutShort(title: string, full: string): boolean {
  const last = (title.trim().split(/\s+/).pop() ?? "").replace(/[^\w'’-]/g, "");
  if (last.length < 1 || !full) return false;
  const esc = last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${esc}[a-z]`, "i").test(full) && !new RegExp(`\\b${esc}\\b`, "i").test(full);
}

// A heading of the recommendation's own that no other recommendation in the report already uses: the model's heading for it, then its
// instruction's first clause. Null when it has none that passes the grammar check.
function distinctHeading(r: Recommendation, taken: Set<string>): string | null {
  const instruction = [...r.actions.map((a) => a.text), r.edit].join(" ");
  const candidates: HeadingCandidate[] = [];
  if (r.modelHeading) candidates.push({ text: r.modelHeading, source: "model" });
  const clause = buildHeading({ instruction: r.actions[0]?.text ?? r.edit });
  if (clause) candidates.push({ text: clause.heading, source: clause.source });
  for (const c of candidates) {
    const chosen = chooseHeading([c], instruction, r.criteria, [r.issue, r.summary].filter(Boolean).join(" "));
    if (chosen && !chosen.fallback && !taken.has(chosen.heading.toLowerCase()) && !isCategoryHeading(chosen.heading, r.criteria)) return chosen.heading;
  }
  return null;
}

// A measured instruction names its placements in its own field; the sentence does not repeat them.
function withoutPlacementList(text: string, placements: Platform[]): string {
  if (placements.length === 0) return text;
  const labels = placements.map((p) => PLATFORM_LABEL[p]).sort((a, b) => b.length - a.length);
  let s = text;
  const list = labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  // Only a list that names every placement repeats the field; one that names some of them says which ("15 seconds or less for Meta
  // Stories and TikTok, and 30 seconds for Meta Reels and YouTube Shorts") and stays (production, 17 Dec).
  s = s.replace(new RegExp(String.raw`,?\s+(?:of|for|on|in|across)\s+(?:${list})(?:(?:,\s*|\s+and\s+)(?:${list}))*`, "g"), (m) => (labels.every((l) => m.includes(l)) ? "" : m));
  return s.replace(/\s+([;,.])/g, "$1").replace(/,([.;])/g, "$1");
}

// ---------------------------------------------------------------------
// 6. Priority
// ---------------------------------------------------------------------

const EVIDENCE_RANK: Record<string, number> = { requirement: 0, measured: 0, guideline: 1, sampled: 1, ai: 2 };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function statusesOf(name: string, ctx: RefineContext): StrategicStatus[] {
  const all = ctx.assessments?.length ? ctx.assessments : [ctx.assessment];
  return all.flatMap((a) => a.strategic.filter((s) => s.name === name).map((s) => s.status));
}

// SIG-002: the one classification every surface shows. Derived from the recommendation's own scoring relationship (the checks it is
// tied to and how each was rated, and whether it comes from a measured check that failed), never from a UI component's own condition.
// `reason` is why: the note a reader sees is written from it, once, after every merge, so a merged recommendation can never carry a note
// that described one of its parts.
export type ClassReason = "blocker" | "failed_check" | "weak_check" | "placement" | "opportunity" | "strong_area" | "alternative" | "unscored";
function tierOf(r: Recommendation, ctx: RefineContext): { tier: RecTier; optional: boolean; reason: ClassReason } {
  if (r.kind === "technical" || r.findingClass === "mandatory") return { tier: 1, optional: false, reason: "blocker" };
  if (r.findingClass === "alternative") return { tier: 5, optional: true, reason: "alternative" };
  const names = r.criteriaRaw;
  if (r.type !== "scored" || names.length === 0) return { tier: 5, optional: true, reason: "unscored" };
  const placementSpecific = names.every((n) => isPlacementCriterion(n) || ctx.assessment.strategic.find((s) => s.name === n)?.tier === 1);
  // A measured check that failed is a scored weakness even where its category's overall rating is strong (invariant 5): a strong
  // "Opening window" never turns "the main message first appears at 0:36" into an optional refinement.
  if (r.failedCheck) return { tier: placementSpecific ? 3 : 2, optional: false, reason: "failed_check" };
  const statuses = names.flatMap((n) => statusesOf(n, ctx));
  const weak = statuses.includes("weak");
  const opportunity = statuses.includes("opportunity");
  // A recommendation in a category already rated strong everywhere does not address a scored weakness.
  if (statuses.length > 0 && !weak && !opportunity) return { tier: 4, optional: true, reason: "strong_area" };
  if (r.findingClass === "strategic") return { tier: 2, optional: false, reason: weak ? "weak_check" : "opportunity" };
  if (r.findingClass === "execution") return { tier: placementSpecific && (weak || opportunity) ? 3 : 4, optional: false, reason: placementSpecific ? "placement" : "opportunity" };
  if (weak) return { tier: placementSpecific ? 3 : 2, optional: false, reason: "weak_check" };
  return { tier: placementSpecific ? 3 : 4, optional: false, reason: placementSpecific ? "placement" : "opportunity" };
}

// The note a reader sees on an optional recommendation, from the reason it is optional. Only "strong_area" may say the area was assessed
// as strong; an unscored or alternative suggestion says what it is. A recommendation made optional by an earlier step (a conditional
// claim, a silent file, an upper-funnel objective) already carries that step's own note.
const OPTIONAL_NOTE: Partial<Record<ClassReason, string>> = {
  strong_area: "Optional: this area was already assessed as strong, so this is a refinement rather than a fix for a scored weakness.",
  alternative: "Optional: an alternative approach to test, not a fix for a scored weakness.",
  unscored: "Optional: this suggestion is not tied to a scored check, so it is not expected to change the score.",
};
const CLASSIFICATION_NOTE = /^Optional:/;

// The invariants every shown recommendation must meet (SIG-002). Used by the tests and counted in the quality diagnostics; an empty list
// means the classification is consistent.
export type ClassificationProblem = "missing_tier" | "weakness_marked_optional" | "optional_note_on_fix" | "strong_note_on_weak_check" | "strong_note_on_failed_check" | "optional_without_reason";
export function classificationProblems(r: Recommendation, ctx: RefineContext): ClassificationProblem[] {
  const out: ClassificationProblem[] = [];
  if (r.tier == null) out.push("missing_tier");
  if ((r.tier ?? 5) <= 3 && r.optional) out.push("weakness_marked_optional");
  const notes = r.notes ?? [];
  if (!r.optional && notes.some((n) => CLASSIFICATION_NOTE.test(n))) out.push("optional_note_on_fix");
  const strongNote = notes.includes(OPTIONAL_NOTE.strong_area!);
  if (strongNote && r.criteriaRaw.flatMap((n) => statusesOf(n, ctx)).some((x) => x === "weak" || x === "opportunity")) out.push("strong_note_on_weak_check");
  if (strongNote && r.failedCheck) out.push("strong_note_on_failed_check");
  return out;
}

function precedence(r: Recommendation): number[] {
  const ev = Math.min(...(r.evidence.length ? r.evidence.map((e) => EVIDENCE_RANK[e] ?? 2) : [2]));
  return [r.tier ?? 5, PRIORITY_RANK[r.priority], ev, -(r.placements.length), r.kind === "top" ? 0 : 1];
}
function compare(a: Recommendation, b: Recommendation): number {
  const x = precedence(a);
  const y = precedence(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// ---------------------------------------------------------------------
// The whole step
// ---------------------------------------------------------------------

const unionTimes = (a: number[], b: number[]) => [...new Set([...a, ...b])].sort((x, y) => x - y).slice(0, 6);
const placementNames = (ps: Platform[]) => (ps.length > 1 ? `${ps.slice(0, -1).map((p) => PLATFORM_LABEL[p]).join(", ")} and ${PLATFORM_LABEL[ps[ps.length - 1]]}` : ps[0] ? PLATFORM_LABEL[ps[0]] : "");

// "duplicate": the two ask for the same edit, so the instruction is said once and the other's wording is kept only where it adds
// something (a different placement's need). "placement": the placements need different treatment, so each keeps its own line.
function merge(keep: Recommendation, other: Recommendation, labelled: boolean, mode: "duplicate" | "placement" = "placement"): Recommendation {
  const keepNames = keep.placements;
  const otherNames = other.placements.filter((p) => !keepNames.includes(p));
  const actions: RecommendationAction[] = [...keep.actions];
  for (const a of other.actions) {
    if (actions.some((x) => textSimilarity(x.text, a.text) >= 0.85)) continue;
    // The same edit restated is not a second instruction; its moments and placements are kept on the recommendation itself.
    if (mode === "duplicate" && actions.some((x) => familyOf(x.text) === familyOf(a.text) && (sharedObjects(x.text, a.text) >= 1 || textSimilarity(x.text, a.text) >= 0.4))) {
      const i = actions.findIndex((x) => familyOf(x.text) === familyOf(a.text));
      if (i >= 0) actions[i] = { ...actions[i], timestamps: unionTimes(actions[i].timestamps, a.timestamps), criteria: [...new Set([...actions[i].criteria, ...a.criteria])] };
      continue;
    }
    actions.push(labelled && otherNames.length ? { ...a, text: `For ${placementNames(otherNames)}: ${lowerFirst(a.text)}` } : a);
  }
  if (labelled && otherNames.length && keepNames.length && actions[0] && actions.length > keep.actions.length && !/^for /i.test(actions[0].text)) {
    actions[0] = { ...actions[0], text: `For ${placementNames(keepNames)}: ${lowerFirst(actions[0].text)}` };
  }
  const criteriaRaw = [...keep.criteriaRaw];
  const criteria = [...keep.criteria];
  other.criteriaRaw.forEach((n, i) => { if (!criteriaRaw.includes(n)) { criteriaRaw.push(n); criteria.push(other.criteria[i] ?? n); } });
  const evidenceRefs = [...keep.evidenceRefs, ...other.evidenceRefs.filter((e) => !keep.evidenceRefs.some((k) => k.evidence === e.evidence))];
  const timestamps = unionTimes(keep.timestamps, other.timestamps);
  return {
    ...keep,
    actions,
    edit: actions.map((a) => a.text).join(" "),
    criteriaRaw,
    criteria,
    evidenceRefs,
    evidence: [...new Set([...keep.evidence, ...other.evidence])],
    timestamps,
    supportingTimestamps: timestamps.filter((t) => !keep.primaryTimestamps.includes(t)),
    placements: [...new Set([...keep.placements, ...other.placements])],
    priority: PRIORITY_RANK[other.priority] < PRIORITY_RANK[keep.priority] ? other.priority : keep.priority,
    type: keep.type === "scored" || other.type === "scored" ? "scored" : "refinement",
    review: [...new Set([...keep.review, ...other.review])],
    // Classification notes are rewritten for the merged recommendation at the end (SIG-002: a material weakness merged with an optional
    // refinement kept "this area was already assessed as strong").
    notes: [...new Set([...(keep.notes ?? []), ...(other.notes ?? [])])],
    optional: !!keep.optional && !!other.optional,
    forcedOptional: !!keep.forcedOptional && !!other.forcedOptional,
    failedCheck: !!keep.failedCheck || !!other.failedCheck,
    tier: Math.min(keep.tier ?? 5, other.tier ?? 5) as RecTier,
  };
}

// Whether the creative itself makes a claim of this kind (on screen, spoken, or in what the analysis recorded). A recommendation may ask
// for an existing claim to be substantiated; one that asks for a kind of claim the creative never makes is not a finding about this
// creative, and is left out rather than turned into a request to substantiate something that is not there.
const CLAIM_PRESENT: Record<ClaimKind, RegExp | null> = {
  statistic: /\d+(?:\.\d+)?\s?%|\b\d+\s+(?:out of|in)\s+\d+\b|\b\d{1,3}(?:,\d{3})+\b|\b\d+(?:\.\d+)?x\b/i,
  testing: /\b(?:tested|testing|lab(?:oratory)?|stud(?:y|ies)|trials?|research|clinical(?:ly)?|proven)\b/i,
  clinical: /\b(?:clinical(?:ly)?|scientific(?:ally)?|stud(?:y|ies)|research|trials?|proven|tested)\b/i,
  expert: /\b(?:dentists?|doctors?|dr\.?|dermatologists?|hygienists?|pharmacists?|physicians?|experts?|surgeons?)\b/i,
  credential: /\b(?:certified|accredited|award|approved|best[- ]?sell(?:ing|er)|top[- ]rated|number one|no\.\s?1)\b|#\s?1\b/i,
  guarantee: /\b(?:guarantee[sd]?|money[- ]back|refund|risk[- ]free)\b/i,
  outcome: /\b(?:whiter|brighter|results?|shades?|stains?|visible|clearer|smoother|difference)\b/i,
  comparative: /\bthan\b|\bvs\.?\s|\bother brands?\b|\bcompetitors?\b|\bfake\b|\bcheap(?:er)?\b/i,
  testimonial: /\b(?:reviews?|testimonials?|stars?|rated|customers? (?:say|love)|recommend)\b/i,
  offer: /[$£€]\s?\d|\b\d+\s?% off\b|\b(?:free|sale|discount|deal|offer|code|limited|stock)\b/i,
  ingredient: /\b(?:peroxide|pap\+?|fluoride|charcoal|hydroxyapatite|xylitol|formula|ingredients?|enamel|v34)\b/i,
  placeholder: null,
};
// A figure left to be filled in ("X days") stands for a result claim: present only when the creative makes one.
CLAIM_PRESENT.placeholder = CLAIM_PRESENT.outcome;
const makesClaimOfKind = (kind: ClaimKind, corpus: string) => !!CLAIM_PRESENT[kind]?.test(corpus);

// Notes a customer reads explain the recommendation as given (why it is optional, why it is framed as a test). Notes that record what
// this module changed ("the original suggestion…", "combined with…", "…was replaced") are its own audit trail: kept in the returned
// list, never on the recommendation.
const CUSTOMER_NOTES = new Set<RefineNote["code"]>(["STRONG_ALREADY", "CONTEXT", "OBJECTIVE_CTA"]);
const REPAIR_NOTE = /^(?:The original suggestion|An instruction that would have|Combined with|Several suggestions competed|Advice that only applies|This recommendation (?:has been|was)|The previous recommendation)/i;

// A stated absence ("with no supporting visual (e.g. clinical setting, trial data)") never lists, as missing, something the
// recommendation's own recorded evidence shows ("Dentist standing in clinic …"). Only an example whose distinctive word the evidence
// names, outside a negation, is taken out; when every example is shown, the absence claim itself is contradicted and its sentence goes.
const GENERIC_WORD = /^(?:setting|settings|visual|visuals|image|images|footage|shot|shots|data|chart|charts|graph|text|overlay|proof|evidence|support|supporting|before|after|element|scene|content|display|on-screen|screen|close-up|clip|video|line|copy|their|with|from|that|this)$/i;
// A word's stem for matching ("clinical" → "clin", which matches "clinic"); a stem shorter than four letters is no stem ("trial" would be
// "tri", which matches "tried": the live dentist report lost "trial data" from its list that way), so the whole word is used.
const stemOf = (w: string) => { const lower = w.toLowerCase(); const stem = lower.replace(/(?:ically|ical|ally|al|ies|es|s|ed|ing)$/, ""); return (stem.length >= 4 ? stem : lower).slice(0, 7); };
function shownIn(item: string, evidence: string): boolean {
  const words = item.toLowerCase().match(/[a-z][a-z-]{3,}/g)?.filter((w) => !GENERIC_WORD.test(w)) ?? [];
  if (!words.length) return false;
  return words.some((w) => {
    const re = new RegExp(String.raw`(?<!\b(?:no|not|without|lacks?|missing)\s+(?:\w+\s+){0,2})\b${stemOf(w)}\w*`, "i");
    return re.test(evidence);
  });
}
export function withoutContradictedAbsence(text: string, evidence: string): string {
  if (!text || !evidence) return text;
  return sentencesOf(text)
    .map((sentence) => {
      const m = sentence.match(/\b(?:no|without|lacks?|lacking|missing|absent)\b[^.()]{0,60}\((?:e\.?g\.?,?|i\.?e\.?,?|such as|like)\s*([^)]+)\)/i);
      if (!m) return sentence;
      const items = m[1].split(/\s*,\s*|\s+or\s+|\s+and\s+/).filter(Boolean);
      const kept = items.filter((i) => !shownIn(i, evidence));
      if (kept.length === items.length) return sentence;
      if (kept.length === 0) return "";
      return sentence.replace(m[1], kept.join(", "));
    })
    .filter(Boolean)
    .join(" ")
    .trim();
}

// "Between 0:47 and 0:56, hold … the shot at 0:57": a moment the same instruction points to just outside its stated range (within one
// sampled frame's gap) is part of that range, so the range is widened to include it. A moment further away is a different moment.
export function reconciledRange(text: string): string {
  const m = text.match(/\b(between|from)\s+(\d{1,2}):(\d{2})\s+(and|to)\s+(\d{1,2}):(\d{2})\b/i);
  if (!m) return text;
  let a = Number(m[2]) * 60 + Number(m[3]);
  let b = Number(m[5]) * 60 + Number(m[6]);
  const cited = [...text.slice((m.index ?? 0) + m[0].length).matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map((x) => Number(x[1]) * 60 + Number(x[2]));
  for (const t of cited) {
    if (t > b && t - b <= 3) b = t;
    if (t < a && a - t <= 3) a = t;
  }
  return text.replace(m[0], `${m[1]} ${formatClock(a)} ${m[4]} ${formatClock(b)}`);
}

// ---------------------------------------------------------------------
// Unconfirmed speech (SIG-001)
// ---------------------------------------------------------------------

const normWords = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
// Whether text quotes words the transcriber wrote that could not be confirmed as speech: any run of four of their words (or all of them,
// when fewer), in order.
// Everything a reader sees from a stored analysis (category observations and rationales, check evidence, findings, the summary), with any
// clause that quotes speech the screen could not confirm taken out (SIG-001: a judgement had quoted the echoed transcript). The stored
// record and its scores are unchanged; this is what is shown. A clause, not the whole text: "Speech is clear …; the trailing segment
// ('…') appears disconnected" keeps its first clause.
export function withoutUnconfirmedSpeech<T>(value: T, unconfirmed: string[]): T {
  const words = unconfirmed.filter((u) => normWords(u).length >= 3);
  if (words.length === 0) return value;
  const scrub = (s: string) => {
    if (!quotesUnconfirmed(s, words)) return s;
    const kept = s.split(/(?<=[.;!?])\s+/).filter((c) => !quotesUnconfirmed(c, words));
    return kept.join(" ").replace(/;\s*$/, ".").trim();
  };
  const walk = (v: unknown): unknown => (typeof v === "string" ? scrub(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v);
  return walk(value) as T;
}

// A recommendation about what is said (narration, spoken lines, phrases) whose every moment falls in a stretch where speech could not be
// confirmed: it describes speech the creative may not contain.
const ABOUT_SPEECH = /\b(?:narrat\w*|spoken|speech|voice-?over|phrases?|dialogue|audio track|what (?:is|was) said|says|said)\b/i;
export function aboutUnconfirmedSpeech(r: Recommendation, text: string, spans: { start: number; end: number }[]): boolean {
  if (spans.length === 0 || !ABOUT_SPEECH.test(text)) return false;
  const moments = [...r.timestamps, ...[...text.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map((m) => Number(m[1]) * 60 + Number(m[2]))];
  return moments.length > 0 && moments.every((t) => spans.some((s) => t >= s.start - 1 && t <= s.end + 1));
}

export function quotesUnconfirmed(text: string, unconfirmed: string[]): boolean {
  if (!text || unconfirmed.length === 0) return false;
  const hay = ` ${normWords(text).join(" ")} `;
  return unconfirmed.some((u) => {
    const w = normWords(u);
    if (w.length < 3) return false;
    const n = Math.min(4, w.length);
    for (let i = 0; i + n <= w.length; i++) if (hay.includes(` ${w.slice(i, i + n).join(" ")} `)) return true;
    return false;
  });
}

// ---------------------------------------------------------------------
// One problem, one recommendation (SIG-006)
// ---------------------------------------------------------------------

// The span an instruction works on, as written ("between 0:12 and 0:31", "0:12-0:31", "during 0:12 to 0:31"), or from its moments.
const SPAN_IN_TEXT = /\b(\d{1,2}):(\d{2})\s*(?:[–-]|to|through|until|and)\s*(\d{1,2}):(\d{2})\b/g;
function spanOf(r: Recommendation): [number, number] | null {
  let best: [number, number] | null = null;
  for (const a of r.actions) for (const m of a.text.matchAll(SPAN_IN_TEXT)) {
    const x = Number(m[1]) * 60 + Number(m[2]);
    const y = Number(m[3]) * 60 + Number(m[4]);
    if (y - x >= 4 && (!best || y - x > best[1] - best[0])) best = [x, y];
  }
  if (best) return best;
  const t = r.timestamps;
  return t.length >= 2 && Math.max(...t) - Math.min(...t) >= 4 ? [Math.min(...t), Math.max(...t)] : null;
}
function spanOverlap(a: [number, number], b: [number, number]): number {
  const o = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  return o <= 0 ? 0 : o / Math.max(1, Math.min(a[1] - a[0], b[1] - b[0]));
}
// The kind of remedy for a stretch that drags: shortening it, or breaking it up so it does not feel static.
const PACE_REMEDY = /\b(?:trim|shorten|tighten|condense|cut (?:down|back)|speed up|vary|variation|cutaways?|cut-aways?|timers?|progress (?:bar|indicator)|faster|quicker|momentum)\b/i;
// Moving something earlier.
const EARLIER = /\b(?:earlier|sooner|bring (?:\w+ )?forward|front-?load|in the (?:opening|first) (?:seconds|frames?)|within the first \d+ seconds)\b/i;
// Words that say how or where, not what: two "earlier" instructions name the same thing only through words outside this list.
const NOT_DISTINCT = new Set([...NOT_OBJECT, "earlier", "sooner", "version", "shorter", "short", "brief", "claim", "message", "statement", "text", "line", "lines", "video", "seconds", "second", "opening", "first", "around", "about", "repeat", "restate", "move", "bring", "state", "reinforce", "benefit", "core", "main", "key", "point", "around", "before", "end", "start", "sequence", "segment", "spoken", "said", "said", "visual", "visuals", "shot", "shots", "example", "instance", "alongside", "existing", "clear", "clearly", "sure", "make", "viewer", "viewers", "muted", "sound"]);
const distinctWords = (r: Recommendation) => new Set([...contentWords(r.actions.map((a) => a.text).join(" ") || r.edit)].filter((w) => !NOT_DISTINCT.has(w) && !/^\d/.test(w)));
// Text that mirrors what is said (captions, an on-screen line echoing a spoken one).
const SPEECH_TEXT = /\b(?:captions?|subtitles?|on-screen (?:text|line|callout)|text (?:callout|overlay|line))\b/i;
const MIRRORS_SPEECH = /\b(?:spoken|speech|said|says|voice\s?-?over|narrat\w*|echo\w*|timed to)\b/i;
const within = (inner: [number, number], outer: [number, number]) => inner[0] >= outer[0] - 1 && inner[1] <= outer[1] + 1;
// The measured opening-window finding ("The main message first appears at 0:36. State it in the opening seconds") and a recommendation
// to bring that message forward ("Move the outcome statement earlier", whose evidence says it "doesn't land until 0:36") are one problem:
// the same thing, said at the same moment, to be said sooner.
const MESSAGE_NOUN = /\b(?:message|claim|statement|takeaway|benefit|outcome|promise|value proposition)\b/i;
const momentsIn = (r: Recommendation): number[] => [...r.timestamps, ...[...`${r.issue} ${r.summary} ${r.edit}`.matchAll(/\b(\d{1,2}):(\d{2})\b/g)].map((m) => Number(m[1]) * 60 + Number(m[2]))];
function openingMoment(r: Recommendation): number | null {
  if (![...r.criteria, ...r.criteriaRaw].some((c) => /^opening window/i.test(c))) return null;
  const m = `${r.edit} ${r.issue} ${r.actions.map((x) => x.text).join(" ")}`.match(/\bfirst (?:appears|said|seen|observed)\b[^.;]*?\b(\d{1,2}):(\d{2})\b/i);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function sameOpeningMessage(a: Recommendation, b: Recommendation): boolean {
  for (const [op, other] of [[a, b], [b, a]] as const) {
    const t = openingMoment(op);
    if (t == null || openingMoment(other) != null) continue;
    const text = other.actions.map((x) => x.text).join(" ") || other.edit;
    if (EARLIER.test(text) && MESSAGE_NOUN.test(`${other.title} ${text}`) && momentsIn(other).some((x) => Math.abs(x - t) <= 2)) return true;
  }
  return false;
}
export function sameProblem(a: Recommendation, b: Recommendation): "pace" | "earlier" | "speech_text" | null {
  if (a.kind === "technical" || b.kind === "technical") return null;
  const ta = a.actions.map((x) => x.text).join(" ") || a.edit;
  const tb = b.actions.map((x) => x.text).join(" ") || b.edit;
  // Opposing changes to one element are a conflict for step 5, never one recommendation.
  const ia = recIntents(a);
  const ib = recIntents(b);
  if (ia.some((x) => ib.some((y) => x.element === y.element && opposes(x.dir, y.dir)))) return null;
  // A measured placement edit (moving elements out of the interface) is its own task: naming "the caption" among the elements to move
  // does not make it a captioning edit, and its moments are not a stretch to shorten (production, 17 Dec: pacing, legibility and
  // credibility edits were folded into the safe-zone recommendation once it listed several moments).
  if ([a, b].some((r) => /framing_safe_zones/.test(r.id))) return null;
  // Captioning one stretch is the same edit only when both ask for that kind of edit (different remedies for one stretch's pace are one
  // problem by design, SIG-006).
  const fa = familyOf(ta);
  const fb = familyOf(tb);
  const sameKind = fa === null || fb === null || fa === fb;
  const sa = spanOf(a);
  const sb = spanOf(b);
  if (sa && sb && PACE_REMEDY.test(ta) && PACE_REMEDY.test(tb) && spanOverlap(sa, sb) >= 0.6) return "pace";
  // Captioning a stretch of speech covers any single spoken line inside it: an on-screen echo of one line there is the same edit.
  if (sameKind && SPEECH_TEXT.test(ta) && SPEECH_TEXT.test(tb) && MIRRORS_SPEECH.test(ta) && MIRRORS_SPEECH.test(tb)) {
    const at = (r: Recommendation, s: [number, number] | null): [number, number] | null => s ?? (r.timestamps.length ? [Math.min(...r.timestamps), Math.max(...r.timestamps)] : null);
    const xa = at(a, sa);
    const xb = at(b, sb);
    if (xa && xb && ((sa && within(xb, xa)) || (sb && within(xa, xb)))) return "speech_text";
  }
  if (sameOpeningMessage(a, b)) return "earlier";
  if (EARLIER.test(ta) && EARLIER.test(tb)) {
    const da = distinctWords(a);
    const shared = [...distinctWords(b)].filter((w) => da.has(w));
    if (shared.length >= 2) return "earlier";
  }
  return null;
}
// The other recommendation folded into the lead: its checks, evidence, moments and placements are kept; its instruction is kept only when
// it adds something the lead does not say, and an instruction for some of the placements only is labelled with them.
function consolidate(lead: Recommendation, other: Recommendation, problem: "pace" | "earlier" | "speech_text", otherOptional = false): Recommendation {
  const merged = merge(lead, other, false, "duplicate");
  // An optional refinement (an area already assessed as strong) folded into a measured finding adds its instruction, not its checks: its
  // check would otherwise turn a placement finding into a material weakness (live, 16 Dec: "State the main message in the opening seconds").
  const leadChecksOnly = otherOptional && /^v3-m-/.test(lead.id) && openingMoment(lead) != null;
  const placementOnly = other.placements.length > 0 && lead.placements.length > 0 && other.placements.length < merged.placements.length && other.placements.every((p) => merged.placements.includes(p));
  const actions = [...lead.actions];
  for (const a of other.actions) {
    const sameKind = actions.some((x) => familyOf(x.text) !== null && familyOf(x.text) === familyOf(a.text));
    // A measured finding's own instruction is Signal's template ("State it in the opening seconds"); a specific instruction folded into it
    // (which statement, said how) is kept beneath it rather than lost.
    const templateLead = /^v3-m-/.test(lead.id) && openingMoment(lead) != null;
    const restates = !templateLead && (problem === "earlier" || problem === "speech_text" || textSimilarity(a.text, actions.map((x) => x.text).join(" ")) >= 0.5);
    if (!placementOnly && (sameKind || restates)) {
      const i = Math.max(0, actions.findIndex((x) => familyOf(x.text) === familyOf(a.text)));
      actions[i] = { ...actions[i], timestamps: unionTimes(actions[i].timestamps, a.timestamps), criteria: [...new Set([...actions[i].criteria, ...a.criteria])] };
      continue;
    }
    if (actions.some((x) => textSimilarity(x.text, a.text) >= 0.85)) continue;
    actions.push(placementOnly && !/^for /i.test(a.text) ? { ...a, text: `For ${placementNames(other.placements)}: ${lowerFirst(a.text)}` } : a);
  }
  return { ...merged, actions, edit: actions.map((a) => a.text).join(" "), ...(leadChecksOnly ? { criteria: lead.criteria, criteriaRaw: lead.criteriaRaw } : {}) };
}

export function refineRecommendations(input: Recommendation[], ctx: RefineContext): { recs: Recommendation[]; notes: RefineNote[] } {
  const notes: RefineNote[] = [];
  const corpus = ctx.corpus ?? "";
  const tx = ctx.transcript;
  // The last pass resolves transcript ids or, with no transcript, removes them: none reaches a reader.
  const txAll = tx ?? [];
  const note = (r: Recommendation, code: RefineNote["code"], message: string) => {
    notes.push({ code, message, recId: r.id });
    if (CUSTOMER_NOTES.has(code)) r.notes = [...(r.notes ?? []), message];
  };

  // 0: speech that could not be confirmed (SIG-001). A recommendation whose own words quote it rests on something the creative may never
  // say: it is withheld, not reworded. An evidence line quoting it is dropped from any recommendation that stands on other evidence.
  const unconfirmed = (ctx.uncertainSpeech ?? []).filter((t) => normWords(t).length >= 3);
  const spans = ctx.uncertainSpans ?? [];
  if (unconfirmed.length > 0 || spans.length > 0) {
    input = input.filter((orig) => {
      const own = [orig.title, orig.issue, orig.summary, orig.edit, ...orig.actions.map((a) => a.text)].join(" ");
      if (!quotesUnconfirmed(own, unconfirmed) && !aboutUnconfirmedSpeech(orig, own, spans)) return true;
      notes.push({ code: "UNCONFIRMED_SPEECH", message: "A recommendation founded on speech that could not be confirmed was withheld.", recId: orig.id });
      return false;
    }).map((orig) => ({ ...orig, evidenceRefs: orig.evidenceRefs.filter((e) => !quotesUnconfirmed(e.evidence, unconfirmed)) }));
  }

  // 1-3: text, safeguards and objective, one recommendation at a time.
  let recs: Recommendation[] = input.map((orig): Recommendation | null => {
    const r: Recommendation = {
      ...orig,
      title: humaniseRefs(orig.title, txAll),
      summary: humaniseRefs(orig.summary, txAll),
      issue: humaniseRefs(orig.issue, txAll),
      benefit: humaniseRefs(orig.benefit, txAll),
      evidenceRefs: orig.evidenceRefs.map((e) => ({ ...e, evidence: humaniseRefs(e.evidence, txAll) })),
      actions: orig.actions.map((a) => ({ ...a, text: humaniseRefs(withoutPlacementList(a.text, orig.kind === "technical" ? [] : orig.placements), txAll) })),
      notes: [...(orig.notes ?? [])],
      // Optional before any rule here ran (an older analysis's own decision) stays optional.
      forcedOptional: !!orig.optional || !!orig.forcedOptional,
    };
    let disclosure = false;
    const claimKinds: ClaimKind[] = [];
    const withdrawn: ClaimKind[] = [];
    r.actions = r.actions.map((a): Recommendation["actions"][number] | null => {
      const weak = weakensDisclosure(a.text);
      if (weak) {
        disclosure = true;
        note(r, "DISCLOSURE_PROTECTED", `An instruction that would have reduced the ${describeDisclosure(weak.term)} was replaced: disclosures and qualifying statements keep their meaning and prominence. This assessment does not cover legal compliance.`);
        return { ...a, text: protectedDisclosureAction(weak.term), source: "standard" as const };
      }
      if (makesClaimAbsolute(a.text)) {
        note(r, "ABSOLUTE_CLAIM", "An instruction that would have made a claim more absolute was replaced: claims keep the qualifying wording the evidence supports.");
        return { ...a, text: "Keep the claim's qualifying wording; make it clearer through position, size or timing rather than stronger language.", source: "standard" as const };
      }
      const claim = unsupportedClaim(a.text, corpus) ? claimIn(a.text, corpus) : null;
      if (claim && !makesClaimOfKind(claim.kind, corpus)) {
        note(r, "CLAIM_CONDITIONAL", `An instruction asked for a ${CLAIM_NOUN[claim.kind]} the creative does not make; it was left out.`);
        withdrawn.push(claim.kind);
        return null;
      }
      if (claim) {
        claimKinds.push(claim.kind);
        note(r, "CLAIM_CONDITIONAL", `The original suggestion introduced a ${CLAIM_NOUN[claim.kind]} that this creative does not make. It is shown only as something to add once verified evidence exists; this assessment does not verify or approve claims.`);
        return { ...a, text: conditionalOnEvidence(a.text, corpus), conditional: true };
      }
      if (ctx.silent && ADDS_SPOKEN.test(a.text) && !a.conditional) {
        note(r, "CONTEXT", "The file is silent, so spoken audio is offered as something to try, not a correction.");
        return { ...a, text: `If a version meant to play with sound is wanted, ${lowerFirst(a.text)}`, conditional: true };
      }
      if (ctx.deliberateStyle && ADDS_PERSON.test(a.text) && !a.conditional) {
        note(r, "CONTEXT", "The creative is deliberately produced without a presenter, so adding one is a separate concept to test, not a correction.");
        return { ...a, text: `As a separate version to test, ${lowerFirst(a.text)}`, conditional: true };
      }
      if (isUpperFunnel(ctx.objective) && HARD_CTA.test(a.text) && !a.conditional) {
        note(r, "OBJECTIVE_CTA", `This campaign's objective is ${ctx.objective}; a direct-response call to action is optional here.`);
        return { ...a, text: `If this creative should also prompt a direct response, ${lowerFirst(a.text)}`, conditional: true };
      }
      return a;
    }).filter((a): a is Recommendation["actions"][number] => a !== null);
    // Every instruction asked for a claim the creative does not make: there is nothing left to recommend.
    if (withdrawn.length > 0 && r.actions.length === 0) return null;
    // A title naming a withdrawn claim is rebuilt from the instructions that remain.
    if (withdrawn.length > 0) { const tc = claimIn(r.title, corpus); if (tc && !makesClaimOfKind(tc.kind, corpus)) r.title = ""; }
    // A title can carry the same problem as its instruction.
    if (disclosure && (weakensDisclosure(r.title) || !r.actions.some((a) => a.source !== "standard"))) r.title = "Keep the disclosure fully legible";
    else if (weakensDisclosure(r.title)) r.title = "Keep the disclosure fully legible";
    // When every instruction was a claim made conditional, the title names the verified version of that claim, not the suggested one.
    const claimOnly = claimKinds.length > 0 && r.actions.length === claimKinds.length ? claimKinds[0] : null;
    const titleClaim = (() => { const c = claimIn(r.title, corpus); return c && makesClaimOfKind(c.kind, corpus) ? c : null; })() ?? (claimOnly ? { phrase: "", kind: claimOnly } : null);
    if (titleClaim) r.title = (titleClaim.kind === "testing" || titleClaim.kind === "clinical") && hasResearchReference(corpus) ? SOURCE_TITLE : CLAIM_TITLE[titleClaim.kind];
    // Descriptive text never carries a claim the creative does not make as though it were publishable copy.
    r.actions = r.actions.map((a) => ({ ...a, text: withoutPerformancePromises(a.text) }));
    r.summary = withoutPerformancePromises(withoutUnsupportedClaims(r.summary, corpus));
    r.benefit = withoutPerformancePromises(withoutUnsupportedClaims(r.benefit, corpus));
    r.edit = r.actions.map((a) => a.text).join(" ") || humaniseRefs(orig.edit, txAll);
    if (r.actions.some((a) => a.conditional) && r.actions.every((a) => a.conditional || a.source === "standard") && r.type === "refinement") { r.optional = true; r.forcedOptional = true; }
    // What the recommendation says is missing never contradicts what its own evidence recorded.
    const recorded = (r.evidenceRefs ?? []).map((e) => e.evidence).join(" ");
    r.issue = withoutContradictedAbsence(r.issue, recorded);
    r.summary = withoutContradictedAbsence(r.summary, recorded);
    r.benefit = withoutContradictedAbsence(r.benefit, recorded);
    // A stated range covers the moments its own instruction points to.
    r.actions = r.actions.map((a) => ({ ...a, text: reconciledRange(a.text) }));
    r.edit = reconciledRange(r.edit);
    // Repair notes stored with an older analysis are not shown either.
    r.notes = (r.notes ?? []).filter((n) => !REPAIR_NOTE.test(n));
    return r;
  }).filter((r): r is Recommendation => r !== null);

  // A still or a carousel: no 0:00 timestamps (a still has no time), and no instruction that only a video can follow.
  if (ctx.format && ctx.format !== "video") {
    recs = recs
      .map((r) => {
        // A time on a still is a reference to the image, not a video instruction: the time is taken out, the instruction kept (production,
        // 17 Dec: an action that named "0:00" was removed whole, and with it a static's only edits).
        const actions = r.actions
          .map((a) => ({ ...a, text: withoutStillTimes(a.text), timestamps: [] }))
          .filter((a) => a.text && !VIDEO_ONLY.test(a.text));
        if (actions.length < r.actions.length) note(r, "FORMAT", "Advice that only applies to video was left out: this is a still creative.");
        return { ...r, actions, edit: actions.map((a) => a.text).join(" ") || r.edit, timestamps: [], primaryTimestamps: [], supportingTimestamps: [], frameT: null };
      })
      .filter((r) => r.actions.length > 0 || r.kind === "technical");
  }

  // Tiers first, so merges and conflicts keep the better-placed recommendation. Notes about the classification are written at the end,
  // from the final recommendation, not here (SIG-002).
  recs = recs.map((r) => {
    const t = tierOf(r, ctx);
    const optional = t.optional || !!r.forcedOptional;
    return { ...r, tier: optional && t.tier < 4 ? 4 : t.tier, optional };
  });

  // 4: duplicates. Same element and kind of change, compatible moments, the same work in substance.
  const merged: Recommendation[] = [];
  for (const r of [...recs].sort(compare)) {
    // The closest match, not the first: a recommendation joins the one it most resembles.
    const matches = merged.map((m, i) => ({ m, i })).filter(({ m }) => {
      if ((m.kind === "technical") !== (r.kind === "technical")) return false;
      if (m.kind === "technical") return m.criteriaRaw[0] === r.criteriaRaw[0];
      if (!timesCompatible(m.timestamps, r.timestamps)) return false;
      return sameEdit(m, r);
    });
    const hit = matches.length === 0 ? -1 : matches.reduce((best, x) => (textSimilarity(recText(x.m), recText(r)) + sharedObjects(recText(x.m), recText(r)) / 10 > textSimilarity(recText(best.m), recText(r)) + sharedObjects(recText(best.m), recText(r)) / 10 ? x : best)).i;
    if (hit < 0) { merged.push(r); continue; }
    const m = merged[hit];
    const differentPlacements = r.placements.some((p) => !m.placements.includes(p));
    merged[hit] = merge(m, r, differentPlacements, "duplicate");
    note(merged[hit], "MERGED", `Combined with a near-identical recommendation${differentPlacements ? ` for ${placementNames(r.placements.filter((p) => !m.placements.includes(p)))}` : ""}.`);
  }
  recs = merged;

  // 5: contradictions. Opposing changes to the same element at compatible moments.
  const out: Recommendation[] = [];
  for (const r of recs) {
    const ri = recIntents(r);
    const clash = out.findIndex((m) => {
      if (m.kind === "technical" || r.kind === "technical") return false;
      if (!timesCompatible(m.timestamps, r.timestamps)) return false;
      const mi = recIntents(m);
      return mi.some((x) => ri.some((y) => x.element === y.element && opposes(x.dir, y.dir)));
    });
    if (clash < 0) { out.push(r); continue; }
    const m = out[clash];
    const clashOn = recIntents(m).filter((x) => ri.some((y) => x.element === y.element && opposes(x.dir, y.dir))).map((x) => x.element);
    // A disclosure is never weakened and never frozen at an illegible size: the conflict resolves to keeping all of it, made legible.
    if (clashOn.includes("disclosure")) {
      const lead = merge(m, r, false, "duplicate");
      const resolved: RecommendationAction = { id: `${lead.id}-disclosure`, text: DISCLOSURE_RESOLVED, timestamps: unionTimes(m.timestamps, r.timestamps), criteria: lead.criteriaRaw, source: "standard" };
      const rest = lead.actions.filter((a) => !intentsOf(a.text).some((x) => x.element === "disclosure"));
      out[clash] = { ...lead, title: "Keep the disclosure fully legible", actions: [resolved, ...rest], edit: [resolved, ...rest].map((a) => a.text).join(" ") };
      note(out[clash], "CONTRADICTION", "Two suggestions disagreed about the disclosure (one to enlarge it, one to keep it as it is). They are resolved as one instruction: keep all of it, and make it legible.");
      continue;
    }
    const disjoint = m.placements.length > 0 && r.placements.length > 0 && !m.placements.some((p) => r.placements.includes(p));
    if (disjoint) {
      out[clash] = merge(m, r, true);
      note(out[clash], "CONTRADICTION", "The placements need different treatment, so the guidance is given per placement.");
    } else {
      note(m, "CONTRADICTION", `An opposing suggestion (“${shortTitle(r.title)}”) was set aside so the brief does not ask for both. ${r.summary ? `It rested on: ${r.summary}` : ""}`.trim());
    }
  }
  recs = out;

  // 5b: space. Instructions that compete for the same part of the frame (put a call to action near the bottom, keep the bottom clear of
  // the interface, declutter the bottom) are one layout decision. They are folded into one recommendation that resolves them together,
  // keeping each original instruction beneath it as guidance, and saying what the trade-off is.
  const LAYOUT_TITLE_CTA = "Add a call to action above the bottom safe zone";
  const LAYOUT_TITLE = "Clear the bottom of the frame for the interface";
  const BOTTOM = /\b(?:bottom|lower (?:third|part|edge|area|section|half)|base of the frame|foot of the frame|near the bottom)\b/i;
  const ADD_BOTTOM = (t: string) => BOTTOM.test(t) && /\b(?:add|place|put|insert|include|introduce|position)\b/i.test(t);
  const CLEAR_BOTTOM = (t: string) => /\b(?:safe[- ]?zone|interface|margin|clear of|clears?|inward|away from the (?:bottom|edge))\b/i.test(t) && (BOTTOM.test(t) || /\b(?:interface|margin|safe)/i.test(t));
  const SIMPLIFY_BOTTOM = (t: string) => BOTTOM.test(t) && /\b(?:simplify|declutter|reduce|remove|crowded|busy|overcrowded|less)\b/i.test(t);
  const textOf = (r: Recommendation) => `${r.title}. ${r.edit}`;
  const adders = recs.filter((r) => r.kind !== "technical" && ADD_BOTTOM(textOf(r)));
  const clearers = recs.filter((r) => r.kind !== "technical" && !adders.includes(r) && CLEAR_BOTTOM(textOf(r)));
  const simplifiers = recs.filter((r) => r.kind !== "technical" && !adders.includes(r) && !clearers.includes(r) && SIMPLIFY_BOTTOM(textOf(r)));
  if (adders.length > 0 && clearers.length + simplifiers.length > 0) {
    const group = [...clearers, ...simplifiers, ...adders].sort(compare);
    let lead = group[0];
    for (const other of group.slice(1)) lead = merge(lead, other, false);
    // One instruction, written from what the suggestions asked for, replaces them: listing them beneath would hand the editor
    // "put the CTA inside the safe area" and "add a CTA near the bottom" together. Their evidence, moments and checks are kept.
    const all = group.map(textOf).join(" ");
    const ctaAdder = adders.find((a) => /\b(?:cta|call to action|shop|buy|order|link)\b/i.test(textOf(a)));
    const example = ctaAdder ? textOf(ctaAdder).match(/['‘“"]((?:shop|buy|get|order|try|claim|discover|tap|learn|see)\b[^'’”"]{0,24})['’”"]/i)?.[1] : undefined;
    const keepsLabels = /\b(?:caution|safety|warning|disclaimer|disclosure|label|legal|terms|results may vary)\b/i.test(all);
    const layoutText = [
      `Rework the bottom of the frame as one change: move key content up out of the bottom interface margin${ctaAdder ? `, and add a short call to action${example ? ` (such as “${example}”)` : ""} inside the safe area, above that margin rather than at the very bottom` : ""}.`,
      simplifiers.length > 0 ? "Clear decorative clutter from that area so what remains reads at a glance." : "",
      keepsLabels ? "Keep any safety, label or disclosure text complete and legible." : "",
    ].filter(Boolean).join(" ");
    const resolved: RecommendationAction = {
      id: `${lead.id}-layout`,
      text: layoutText,
      timestamps: lead.actions[0]?.timestamps ?? [],
      criteria: lead.criteriaRaw,
      source: "standard",
    };
    lead = { ...lead, title: ctaAdder ? LAYOUT_TITLE_CTA : LAYOUT_TITLE, actions: [resolved], edit: resolved.text };
    note(lead, "SPATIAL", "Several suggestions competed for the bottom of the frame (adding a call to action there, keeping it clear of the interface, simplifying it), so they are resolved as one layout change. The call to action goes inside the safe area.");
    const groupIds = new Set(group.map((g) => g.id));
    recs = [lead, ...recs.filter((r) => !groupIds.has(r.id))];
  }

  // One disclosure task. Every recommendation whose work is to keep a disclosure or qualifier legible ("increase the disclaimer's size and
  // contrast", "enlarge and bold the legal text", "keep the disclosure fully legible") at overlapping moments is the same edit: it is
  // given once, in the highest-priority recommendation (a scored one before an optional one), keeping every check, moment and placement.
  {
    const isDisclosureTask = (r: Recommendation) => r.kind !== "technical" && (r.title === "Keep the disclosure fully legible" || makesDisclosureLegible(r));
    const overlaps = (a: Recommendation, b: Recommendation) => a.timestamps.length === 0 || b.timestamps.length === 0 || timeOverlap(a.timestamps, b.timestamps) > 0 || a.timestamps.some((t) => b.timestamps.some((u) => Math.abs(t - u) <= 2));
    const tasks = recs.filter(isDisclosureTask).sort(compare);
    const absorbed = new Set<Recommendation>();
    const replaced = new Map<Recommendation, Recommendation>();
    for (const lead of tasks) {
      if (absorbed.has(lead)) continue;
      let merged = lead;
      for (const other of tasks) {
        if (other === lead || absorbed.has(other) || !overlaps(lead, other)) continue;
        merged = merge(merged, other, false, "duplicate");
        absorbed.add(other);
      }
      if (merged !== lead) {
        const optional = merged.type === "scored" ? false : lead.optional;
        // A scored recommendation never carries an optional one's "already assessed as strong" note.
        const kept = { ...merged, title: lead.title === "Keep the disclosure fully legible" ? lead.title : "Make the disclosure text easier to read", optional, notes: (merged.notes ?? []).filter((n) => optional || !/^Optional:/.test(n)) };
        note(kept, "MERGED", "Combined with another recommendation to make the same disclosure easier to read.");
        replaced.set(lead, kept);
      }
    }
    if (absorbed.size > 0 || replaced.size > 0) recs = recs.filter((r) => !absorbed.has(r)).map((r) => replaced.get(r) ?? r);
  }

  // 4c: one problem, one recommendation (SIG-006). Recommendations that a single edit resolves (shortening or breaking up the same
  // stretch, moving the same named thing earlier) become one, led by the better-placed one; the others' placement-specific guidance is
  // kept beneath it, and every check, piece of evidence, moment and placement is kept. Scores are not involved.
  {
    const order = [...recs].sort(compare);
    const out: Recommendation[] = [];
    for (const r of order) {
      const i = out.findIndex((m) => sameProblem(m, r) !== null);
      if (i < 0) { out.push(r); continue; }
      const problem = sameProblem(out[i], r)!;
      out[i] = consolidate(out[i], r, problem, !!r.optional || tierOf(r, ctx).optional);
      notes.push({ code: "CONSOLIDATED", message: `Folded into one recommendation with another that the same edit resolves (${problem}).`, recId: r.id });
    }
    recs = out;
  }

  // An "edit" that says no edit is needed ("No specific edit needed; the disclaimer is standard compliance text") is not a
  // recommendation: it is dropped, its finding stays on the Creative tab.
  recs = recs.filter((r) => {
    if (r.kind === "technical") return true;
    const none = r.actions.every((a) => /^\s*(?:no (?:specific |further )?(?:edit|change|action)s? (?:is |are )?(?:needed|required|necessary)|nothing (?:needs|to) change)/i.test(a.text) || onlyPreserves(a.text));
    if (none) notes.push({ code: "NO_ACTION", message: "A recommendation whose instruction only said what to keep unchanged was withheld; its finding stays on the Creative tab.", recId: r.id });
    return !none;
  });

  // Generic advice with no instruction of its own ("Improve X" and nothing more) is not a recommendation: it is the finding, which the
  // Creative tab shows.
  recs = recs.filter((r) => r.kind === "technical" || r.actions.length > 0);

  // 7: titles, after merging so a merged recommendation keeps the stronger title.
  recs = recs.map((r) => {
    if (r.title === "Keep the disclosure fully legible" || r.title === LAYOUT_TITLE_CTA || r.title === LAYOUT_TITLE || Object.values(CLAIM_TITLE).includes(r.title) || r.title === SOURCE_TITLE) return { ...r, title: formatTitle(r.title) };
    const t = titleFor(r);
    if (t.fallback) notes.push({ code: "TITLE_FALLBACK", message: "No complete heading could be made from the recommendation's own words; a complete action for its check was used.", recId: r.id });
    return { ...r, title: formatTitle(t.title) };
  });

  // Moments: the one an instruction opens with ("At 1:05, vary the line") is the recommendation's primary moment, so its heading and its
  // frame link name the place the edit is made; the moment it was observed stays among the others. A moment past the creative's end
  // (a model's rounding, "0:60" in a 58-second video) is dropped, never shown. A still image has no moments at all (handled above).
  recs = recs.map((r) => alignMoments(r, ctx.durationSeconds ?? null));

  // 8: classification, once, from the final recommendation (SIG-002). A merged recommendation is optional only when every part was;
  // its tier is the best of its parts; and the only classification note it carries is the one its own final state supports.
  recs = recs.map((r) => {
    const t = tierOf(r, ctx);
    const optional = !!r.optional;
    const tier = (optional ? Math.max(r.tier ?? t.tier, 4) : Math.min(r.tier ?? t.tier, t.optional ? 4 : t.tier)) as RecTier;
    const had = (r.notes ?? []).filter((n) => CLASSIFICATION_NOTE.test(n));
    const kept = (r.notes ?? []).filter((n) => !CLASSIFICATION_NOTE.test(n));
    const out: Recommendation = { ...r, tier, optional, notes: kept };
    if (optional && !r.forcedOptional && t.reason === "strong_area" && r.type === "scored") note(out, "STRONG_ALREADY", OPTIONAL_NOTE.strong_area!);
    if (had.length > 0 && !optional) notes.push({ code: "CLASSIFICATION_FIXED", message: "An optional note on a recommendation that addresses a scored weakness was removed.", recId: r.id });
    // Internal flags stay internal.
    delete out.forcedOptional;
    return out;
  });

  // 6: order. Technical blockers first, then the tiers; within a tier, priority and strength of evidence.
  recs.sort(compare);
  // Last: every heading passes the grammar check immediately before it leaves the refiner (SIG-030); a failure is rebuilt and noted.
  recs = recs.map((r) => {
    const g = ensureHeading(r);
    if (g.rebuilt) notes.push({ code: "TITLE_FALLBACK", message: "A heading failed the final check and was rebuilt from the instruction.", recId: r.id });
    return g.rec;
  });
  // Two recommendations that end with the same heading are the same edit said twice (production, 17 Dec: "Make the disclosure text
  // easier to read" twice): one recommendation, keeping both instructions' distinct parts. A recommended change leads an optional one.
  const byHeading = new Map<string, number>();
  const deduped: Recommendation[] = [];
  for (const r of recs) {
    const key = `${r.kind === "technical" ? "t" : "e"}|${r.title.toLowerCase()}`;
    const at = byHeading.get(key);
    // Edits at different moments are different instances (two disclosures at 0:05 and 0:40) and stay apart.
    const apart = at !== undefined && deduped[at].timestamps.length > 0 && r.timestamps.length > 0 && !deduped[at].timestamps.some((t) => r.timestamps.some((u) => Math.abs(t - u) <= 1));
    if (at === undefined || apart) {
      if (at !== undefined) {
        // Kept apart, so they must not read as one: the later one takes its own heading (the model's, or its instruction's) when it has
        // a complete one that differs (production, 17 Dec: two different disclaimers, both "Make the disclosure text easier to read").
        const own = distinctHeading(r, new Set(deduped.map((d) => d.title.toLowerCase())));
        deduped.push(own ? { ...r, title: own } : r);
        continue;
      }
      byHeading.set(key, deduped.length);
      deduped.push(r);
      continue;
    }
    const first = deduped[at];
    const [lead, other] = first.optional && !r.optional ? [r, first] : [first, r];
    deduped[at] = { ...merge(lead, other, false, "duplicate"), optional: lead.optional && other.optional };
    notes.push({ code: "CONSOLIDATED", message: "Folded into the recommendation with the same heading: the same edit.", recId: r.id });
  }
  recs = deduped;
  return { recs, notes };
}

// The corpus a claim is checked against: what the analysis observed in the creative.
export function corpusOf(parts: (string | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === "string" && p.length > 0).join(" \n ");
}
