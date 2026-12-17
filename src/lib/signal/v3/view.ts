// Methodology 3.0.0, read side: the stored canonical assessment (analysis_meta.v3) turned into what every surface already renders.
//
// The report, shared report, PDF, Compare and Insights read an AssetDetail: Assessment per placement, an executive summary and
// recommendations. For a 3.0.0 analysis those are projections of ONE stored object, so no surface can compute a different answer:
//   - each category becomes a strategic result named by its label, its status from its rubric level
//   - each placement's readiness, the creative strategy score and the technical results are the stored ones
//   - findings become recommendations in their class
// and the canonical object travels alongside (AssetDetail.v3) for the parts of the report that show 3.0.0's own structure.
//
// Client-safe: no I/O, no node modules.

import { boundText, finishedText, isFinished, quoteText, repairedText } from "../editorial";
import { PLATFORM_LABEL, type Platform } from "@/app/signal/data";
import { formatClock } from "@/app/signal/format";
import { readinessTier, type Assessment, type Category, type ExecSummary, type Objective, type StrategicResult, type StrategicStatus } from "@/app/signal/methodology";
import type { EvidenceSource, Recommendation } from "@/app/signal/presentation";
import { categoryDef, isV3, LEVEL_LABEL, type CategoryId } from "./config";
import type { SpeechSegment } from "./evidence";
import type { CategoryResult, FindingV3, V3Assessment } from "./types";
import { firstSentence as firstSentenceOf } from "./text";
import { humaniseRefs } from "../rec-refine";
import { reconcileStoredTechnical, technicalStatusOf } from "./technical";
import { screenSegments, UNCERTAIN_NOTE, type UncertainSpan } from "./speech-quality";

export type V3Detail = {
  assessment: V3Assessment;
  // What was said, with timestamps, for the evidence timeline. Empty when speech was not transcribed.
  transcript: SpeechSegment[];
  speechNote: string | null;
  // Stretches of audio whose transcription could not be confirmed as speech (speech-quality.ts), and, for analyses that stored them,
  // the words Whisper wrote there: never shown, only used to withhold anything that quotes them.
  uncertainSpeech?: UncertainSpan[];
  uncertainText?: string[];
  // Set when today's re-derivation of the stored evidence and judgements gives a different readiness (it never replaces the stored one).
  derivedReadiness: number | null;
  // The file as measured (ffprobe / sharp), and each moment's first appearance kept apart by how it was observed: in a sampled frame or
  // in the transcript. Absent on analyses that did not store them.
  file?: { width: number; height: number; durationSeconds: number | null; sizeBytes: number | null; container: string | null; videoCodec: string | null; audioCodec: string | null; frameRate: number | null; bitrateKbps: number | null } | null;
  // heardAt is the first word's time when word timing exists; otherwise the start of the line it was heard in, and `heardWithin` gives
  // that line's span so the time is shown as approximate, never as a precise moment.
  // heardBasis says how precise heardAt is: "word" (the word's own timing), "line" (the start of a short transcript line).
  moments?: { key: string; label: string; seenAt: number | null; heardAt: number | null; heardWithin?: { start: number; end: number } | null; heardBasis?: "word" | "line"; what: string }[];
};

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "");
// The first word (or two-word run) that spells a name, ignoring spacing and case ("Hi Smile", "HiSmile").
export function firstWordTime(words: { start: number; word: string }[], name: string | null | undefined): number | null {
  const target = norm(name ?? "");
  if (target.length < 3) return null;
  for (let i = 0; i < words.length; i++) {
    const one = norm(words[i].word);
    const two = i + 1 < words.length ? one + norm(words[i + 1].word) : one;
    if (one === target || two === target || (one.length >= 4 && target.startsWith(one) && two === target)) return words[i].start;
  }
  return null;
}

// The transcript line a moment falls in. Lines are half-open, [start, end): a phrase that begins exactly where one line ends and the
// next starts belongs to the next line, never to the one before it. A moment within a quarter second of a line's start is that line.
export function segmentAt(segments: { start: number; end: number }[], at: number): number {
  const starts = segments.findIndex((s) => Math.abs(s.start - at) <= 0.25);
  if (starts >= 0) return starts;
  const inside = segments.findIndex((s) => at >= s.start && at < s.end);
  if (inside >= 0) return inside;
  return segments.findIndex((s) => Math.abs(s.end - at) <= 0.05);
}
const MOMENT_STOP = new Set(["the", "and", "with", "that", "this", "for", "from", "says", "said", "say", "line", "spoken", "speaker", "creator", "voiceover", "mentions", "mention", "about", "into", "your", "you", "they", "their", "its", "are", "was", "has", "have"]);
const momentWords = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !MOMENT_STOP.has(w)));
const CTA_SPOKEN = /\b(?:shop|buy|order|get yours|tap|click|link|code|visit|head to|grab|try|use)\b/i;
function overlapScore(what: string, line: string, key: string): number {
  const quoted = what.match(/[“"]([^”"]{3,})[”"]/)?.[1];
  if (quoted && line.toLowerCase().includes(quoted.toLowerCase().slice(0, 24))) return 100;
  const a = momentWords(quoted ?? what);
  const b = momentWords(line);
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared + (key === "cta" && CTA_SPOKEN.test(line) ? 1 : 0);
}

// The recorded box behind an evidence id on a still image: a piece of on-screen text (T@0#n) or nothing. Frames and moments have no box.
export function boxLookupOf(raw: unknown): BoxLookup {
  const frames = ((raw ?? {}) as { frames?: { t: number; text?: { text?: string; role?: string; box?: { x: number; y: number; w: number; h: number } }[] }[] }).frames ?? [];
  return (id: string) => {
    const m = id.match(/^T@(\d+)#(\d+)$/);
    if (!m) return null;
    const block = frames.find((f) => f.t === Number(m[1]))?.text?.[Number(m[2]) - 1];
    const b = block?.box;
    if (!b || ![b.x, b.y, b.w, b.h].every((n) => typeof n === "number" && Number.isFinite(n)) || b.w <= 0 || b.h <= 0) return null;
    return { top: b.y, left: b.x, width: b.w, height: b.h, label: block?.text ? `the ${block.role ?? "text"} “${quoteText(block.text)}”` : "the text" };
  };
}

// Reads the stored evidence's file facts and moments for the report. Tolerant of anything missing.
export function evidenceExtrasOf(raw: unknown, labels: Record<string, string>): Pick<V3Detail, "file" | "moments"> {
  const e = (raw ?? {}) as { file?: V3Detail["file"]; moments?: Record<string, { frameT?: number | null; speechAt?: number | null; what?: string } | undefined>; speech?: { status?: string; segments?: { start: number; end: number }[]; words?: { start: number; word: string }[] }; understanding?: { brandName?: string | null; offeringLabel?: string } | null };
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  // Only speech that was confirmed (speech-quality.ts): a moment is never timed by a word Whisper wrote over music.
  const screened = transcriptOf(raw);
  const segments = screened.segments;
  const inUncertain = (t: number) => screened.uncertain.some((u) => t >= u.start - 0.05 && t <= u.end + 0.05);
  const words = (Array.isArray(e.speech?.words) ? e.speech!.words : []).filter((w) => !inUncertain(w.start));
  // A mention timed by its word where possible (brand by its name, product by its label); otherwise the line it falls in.
  const named: Record<string, string | null | undefined> = { firstBrand: e.understanding?.brandName, firstProduct: e.understanding?.offeringLabel };
  const lines = segments as { start: number; end: number; text?: string }[];
  const heard = (key: string, at: number | null, what: string): { at: number | null; within: { start: number; end: number } | null; basis: "word" | "line" } => {
    if (at === null) return { at, within: null, basis: "line" };
    const exact = words.length ? firstWordTime(words, named[key]) : null;
    if (exact !== null) return { at: exact, within: null, basis: "word" };
    let idx = segmentAt(lines, at);
    if (idx < 0) return { at, within: null, basis: "line" };
    // The moment's own words decide between this line and its neighbours (a spoken CTA attributed to the line before the one that
    // says it is moved to the line that says it).
    if (what) {
      let best = overlapScore(what, lines[idx].text ?? "", key);
      for (const j of [idx + 1, idx - 1]) {
        if (j < 0 || j >= lines.length) continue;
        const score = overlapScore(what, lines[j].text ?? "", key);
        if (score > best) { best = score; idx = j; }
      }
    }
    const seg = lines[idx];
    // With word timing, the quoted phrase's first word inside that line times it exactly.
    const quoted = what.match(/[“"]([^”"]{3,})[”"]/)?.[1];
    const first = quoted ? quoted.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).find((w) => w.length > 1) : undefined;
    const w = first ? words.find((x) => x.start >= seg.start - 0.05 && x.start < seg.end && x.word.toLowerCase().replace(/[^a-z0-9]/g, "") === first) : undefined;
    if (w) return { at: Math.round(w.start * 10) / 10, within: null, basis: "word" };
    return { at: seg.start, within: seg.end - seg.start > 1.5 ? { start: seg.start, end: seg.end } : null, basis: "line" };
  };
  const file = e.file && typeof e.file.width === "number" ? { width: e.file.width, height: e.file.height, durationSeconds: num(e.file.durationSeconds), sizeBytes: num(e.file.sizeBytes), container: e.file.container ?? null, videoCodec: e.file.videoCodec ?? null, audioCodec: e.file.audioCodec ?? null, frameRate: num(e.file.frameRate), bitrateKbps: num(e.file.bitrateKbps) } : null;
  const moments = e.moments
    ? Object.entries(labels).map(([key, label]) => {
        const h = heard(key, num(e.moments?.[key]?.speechAt), e.moments?.[key]?.what ?? "");
        return { key, label, seenAt: num(e.moments?.[key]?.frameT), heardAt: h.at, heardWithin: h.within, heardBasis: h.basis, what: humaniseRefs(e.moments?.[key]?.what ?? "") };
      })
    : [];
  return { file, moments };
}

// Accepts what was stored only if it is a 3.x assessment with the parts every reader relies on.
export function readStoredV3(raw: unknown): V3Assessment | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as V3Assessment;
  if (!isV3(v.methodologyVersion) || !Array.isArray(v.placements) || !Array.isArray(v.strategy) || !Array.isArray(v.findings) || typeof v.readiness !== "number") return null;
  // Technical states are read under today's rules (technical.ts reconcileStoredTechnical); they never changed the stored score.
  const placements = v.placements.map((p) => {
    const technical = reconcileStoredTechnical(p.placement, Array.isArray(p.technical) ? p.technical : []);
    return { ...p, technical, technicalStatus: technicalStatusOf(technical) };
  });
  return {
    ...v,
    placements,
    technical: {
      ready: placements.filter((p) => p.technicalStatus === "ready").map((p) => p.placement),
      notReady: placements.filter((p) => p.technicalStatus === "not_ready").map((p) => p.placement),
      unverified: placements.filter((p) => p.technicalStatus === "unverified").map((p) => p.placement),
    },
  };
}

// The stored transcript as every surface reads it. Segments are screened again on reading (speech-quality.ts): analyses made before the
// screen existed may hold text Whisper wrote over music, which is set aside here rather than quoted, used in a recommendation or timed.
// Screened text is returned apart (uncertainText) only so anything that quotes it can be withheld; it is never displayed.
export function transcriptOf(raw: unknown): { segments: SpeechSegment[]; note: string | null; uncertain: UncertainSpan[]; uncertainText: string[] } {
  const s = (raw as { speech?: { status?: string; segments?: unknown; reason?: string; uncertain?: unknown } } | null)?.speech;
  const stored = (Array.isArray(s?.uncertain) ? (s!.uncertain as UncertainSpan[]) : []).filter((u) => typeof u?.start === "number" && typeof u?.end === "number");
  const noteFor = (spans: UncertainSpan[]) => UNCERTAIN_NOTE(spans, formatClock);
  if (s?.status === "transcribed" && Array.isArray(s.segments)) {
    const all = (s.segments as SpeechSegment[]).filter((x) => typeof x?.start === "number" && typeof x?.end === "number" && typeof x?.text === "string");
    const { kept, uncertain } = screenSegments(all);
    const spans = [...stored, ...uncertain].sort((a, b) => a.start - b.start);
    const uncertainText = all.filter((x) => uncertain.some((u) => u.start === x.start && u.end === x.end)).map((x) => x.text);
    return { segments: kept, note: noteFor(spans), uncertain: spans, uncertainText };
  }
  if (s?.status === "no_speech") return { segments: [], note: stored.length ? noteFor(stored) : "No speech was detected.", uncertain: stored, uncertainText: [] };
  return { segments: [], note: typeof s?.reason === "string" ? s.reason : null, uncertain: [], uncertainText: [] };
}

// Where a 3.0.0 category sits among the 2.x display groups, so parts of the report that group by them keep working.
const DISPLAY_GROUP: Record<CategoryId, Category> = {
  opening_window: "Hook",
  framing_safe_zones: "Platform fit",
  text_legibility: "Craft",
  sound_experience: "Sound-off",
  pacing_duration: "Pacing",
  platform_native: "Platform fit",
  hook: "Hook",
  message_clarity: "Message",
  value_proposition: "Message",
  product_brand: "Product",
  audience_relevance: "Message",
  credibility: "Message",
  cta_objective: "Message",
  narrative: "Pacing",
};

function statusOf(k: CategoryResult): StrategicStatus {
  if (k.status === "not_applicable") return "na";
  if (k.status === "unverified" || k.level === null) return "unverified";
  return k.level >= 3 ? "strong" : k.level === 2 ? "opportunity" : "weak";
}

function evidenceLine(k: CategoryResult): string {
  if (k.status !== "assessed") return humaniseRefs(k.reason ?? "");
  return humaniseRefs(`${LEVEL_LABEL[k.level!]}. ${[k.observation, k.rationale].filter(Boolean).join(" ")}`.trim());
}

function asStrategic(k: CategoryResult): StrategicResult {
  const def = categoryDef(k.id);
  return {
    kind: "strategic",
    name: k.label,
    status: statusOf(k),
    category: DISPLAY_GROUP[k.id],
    evidence: evidenceLine(k),
    source: k.source === "rubric" ? "ai" : k.source === "measured" ? "measured" : "guideline",
    tier: def.component === "platform" ? 1 : 2,
    weight: k.effectiveWeight,
  };
}

// One Assessment per placement, in the order the asset lists its placements.
export function v3Assessments(v3: V3Assessment, platforms: Platform[]): Assessment[] {
  const order = platforms.filter((p) => v3.placements.some((x) => x.placement === p));
  const list = order.length ? order.map((p) => v3.placements.find((x) => x.placement === p)!) : v3.placements;
  return list.map((p) => {
    const strategic = [...p.platform, ...v3.strategy].map(asStrategic);
    const evaluated = p.technical.filter((t) => t.status === "pass" || t.status === "fail");
    const assessed = strategic.filter((r) => r.status === "strong" || r.status === "opportunity" || r.status === "weak").length;
    const unverified = strategic.filter((r) => r.status === "unverified").length;
    const reasons = [...p.reasons, ...v3.reasons.filter((r) => !p.reasons.includes(r))];
    return {
      platform: p.placement,
      objective: v3.objective,
      methodologyVersion: v3.methodologyVersion,
      technical: p.technical,
      strategic,
      strategicScore: v3.strategyScore ?? 0,
      technicalPassRate: evaluated.length ? Math.round((evaluated.filter((t) => t.status === "pass").length / evaluated.length) * 100) : null,
      readiness: p.readiness ?? v3.readiness,
      evidence: {
        assessed,
        unverified,
        notApplicable: strategic.filter((r) => r.status === "na").length,
        completeness: p.coverage,
        insufficient: reasons.length > 0,
        provisional: p.provisional || v3.provisional,
        reasons,
      },
    };
  });
}

// Model text up to its first full sentence (./text.ts), with its own closing punctuation.
// The first finished sentence, bounded by whole words (never a character cut: lib/signal/editorial.ts).
const firstSentence = (t: string) => boundText(firstSentenceOf(repairedText(t), /(?<=[.!?])\s+/), 180);

// The client summary, always finished. A summary stored before text bounds were sentence-safe may end mid-word: its finished sentences
// are kept and the main issue from the findings completes it; with no finished sentence it is rebuilt from the findings.
function execSummaryText(stored: string, mainIssue: string | null, strongest: string | null, fallback: string): string {
  if (!stored) return fallback;
  if (isFinished(stored)) return stored;
  const kept = finishedText(stored);
  const issue = mainIssue ? `The main thing holding it back: ${mainIssue.charAt(0).toLowerCase()}${mainIssue.slice(1).replace(/[.!?]*$/, ".")}` : null;
  if (kept) return issue && !kept.toLowerCase().includes(mainIssue!.slice(0, 30).toLowerCase()) ? `${kept} ${issue}` : kept;
  const lead = strongest ? `Its strongest area is ${strongest.toLowerCase()}.` : null;
  return [lead, issue].filter(Boolean).join(" ") || fallback;
}

export function v3Exec(v3: V3Assessment, storedScore: number): ExecSummary {
  const cats = [...v3.strategy, ...(v3.placements[0]?.platform ?? [])];
  const strengths = cats.filter((k) => k.status === "assessed" && (k.level ?? 0) >= 3).sort((a, b) => b.effectiveWeight * (b.points ?? 0) - a.effectiveWeight * (a.points ?? 0)).slice(0, 3).map((k) => ({ name: k.label, detail: firstSentence(humaniseRefs(k.rationale || k.observation)) }));
  const actionable = v3.findings.filter((f) => f.class !== "alternative");
  const mandatory = v3.findings.filter((f) => f.class === "mandatory").length;
  const tier = readinessTier(storedScore);
  const fallback = `${tier}. ${mandatory > 0 ? `${mandatory} mandatory publishing issue${mandatory === 1 ? "" : "s"} to resolve` : "No mandatory publishing issues"}${actionable.length > mandatory ? `, and ${actionable.length - mandatory} improvement${actionable.length - mandatory === 1 ? "" : "s"} to consider` : ""}.`;
  return {
    readiness: storedScore,
    tier,
    assessment: execSummaryText(humaniseRefs(v3.summary.trim()), actionable[0] ? firstSentence(actionable[0].problem) : null, strengths[0]?.name ?? null, fallback),
    strengths,
    priorities: actionable.slice(0, 3).map((f) => ({ name: f.title, detail: firstSentence(f.problem) })),
    highestImpact: actionable[0]?.title ?? "No changes needed",
    criticalIssues: mandatory,
    opportunities: actionable.length - mandatory,
    unverified: cats.filter((k) => k.status === "unverified").length + (v3.placements[0]?.technical.filter((t) => t.status === "unverified").length ?? 0),
    objective: v3.objective,
    methodologyVersion: v3.methodologyVersion,
    provisional: v3.provisional,
    evidenceNote: v3.provisional && v3.reasons.length ? `${v3.reasons.map((r, i) => (i === 0 ? r.charAt(0).toUpperCase() + r.slice(1) : r)).join("; ")}. The score is provisional and rests on too little evidence to be relied on.` : null,
  };
}

const SOURCE: Record<FindingV3["source"], EvidenceSource> = { model: "ai", measured: "measured", requirement: "requirement" };

// A measured finding's instruction, made specific from what its own evidence recorded (the text on screen, the moment, the
// placements). Nothing is added that the evidence does not hold; with no usable evidence the stored instruction is kept.
const CTA_WORDS = /\b(?:shop|buy|order|get|tap|swipe|link|code|now|learn more|sign up|subscribe|download|visit|try)\b/i;
const clock = (t: number) => formatClock(t);
function placementsPhrase(ps: Platform[]): string {
  const names = [...new Set(ps.map((p) => PLATFORM_LABEL[p]))];
  return names.length === 0 ? "" : names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
export function specificMeasured(f: Pick<FindingV3, "id" | "edit" | "title" | "evidence" | "timestamps" | "placements" | "durationAdvice"> & { problem?: string | null }): { title: string; edit: string } | null {
  // The measurement is recorded in the finding's problem ("Closest key content is 3% from the bottom", "1:18; Signal's guideline...")
  // and the frames in its evidence; both are read.
  const lines = [f.problem ?? "", ...f.evidence].filter(Boolean);
  const where = placementsPhrase(f.placements);
  const at = f.timestamps.length ? f.timestamps[0] : null;
  // The words on screen at the moment: recorded as on-screen text, or named in the sampled frame's description ("text overlay reads
  // 'I recommend trying'").
  const frameText = (() => {
    const when = at != null ? clock(at) : null;
    for (const ev of f.evidence) {
      const m = ev.match(/^Frame at (\d{1,2}:\d{2}):.*?\b(?:text|overlay|caption|headline)[^.]{0,30}?\breads\s+['‘“"]([^'’”"]{2,60})['’”"]/i);
      if (m && (!when || m[1] === when)) return [ev, m[1], m[2]] as RegExpMatchArray;
    }
    return null;
  })();
  const onScreen = f.evidence.map((ev) => ev.match(/^On-screen text(?: at (\d{1,2}:\d{2}))?: [“"](.+?)[”"]$/)).find(Boolean) ?? frameText;
  // "12% from the bottom" (3.0.0, 3.0.1) or "54px from the right, beside the buttons" (3.0.2's layouts).
  const side = lines.map((ev) => ev.match(/\b\d+(?:\.\d+)?(?:%|px) from the (top|bottom|left|right)\b/i)?.[1]?.toLowerCase()).find(Boolean);
  const besideButtons = lines.some((ev) => /from the right, beside the buttons/i.test(ev));
  if (/-safe_zone$/.test(f.id)) {
    // SIG-020 (owner decision, 17 Dec): every element under the interface, most important first, in one recommendation. The check lists
    // them ("Under the interface, most important first: the disclaimer “…” (bottom at 1:15); the call to action “…” (bottom at 1:14)").
    // The list ends where Signal's next sentence begins (a quoted disclaimer may contain full stops of its own).
    const listed = lines.map((ev) => ev.match(/Under the interface, most important first: (.+?)\. The safe-zone edges are exact/)?.[1]).find(Boolean);
    if (listed) {
      const items = listed.split(/;\s+/).map((x) => x.match(/^(the [^“"(]+?)(?:\s+[“"](.+?)[”"])?\s+\((top|bottom|left|right)(, beside the buttons)?(?: at (\d{1,2}:\d{2}))?\)$/)).filter((m): m is RegExpMatchArray => !!m);
      if (items.length) {
        const edgeOf = (m: RegExpMatchArray) => (m[4] ? "buttons" : m[3]);
        const lead = edgeOf(items[0]);
        const same = items.filter((m) => edgeOf(m) === lead);
        const others = items.filter((m) => edgeOf(m) !== lead);
        const toward = lead === "buttons" ? "away from the button column" : lead === "bottom" ? "above the bottom interface" : lead === "top" ? "below the top interface" : `in from the ${lead} edge`;
        const short = (m: RegExpMatchArray) => m[1].trim();
        const full = (m: RegExpMatchArray) => (m[2] && (m[2].length <= 60 || /disclaimer/.test(m[1])) ? `${m[1].trim()} “${m[2]}”` : m[1].trim());
        const names = [...new Set(same.map(short))];
        const titleNames = names.slice(0, 2);
        const title = `Move ${titleNames.length === 2 ? `${titleNames[0]} and ${titleNames[1]}` : titleNames[0]} ${toward}`;
        const listText = (ms: RegExpMatchArray[]) => { const xs = ms.map((m) => `${full(m)}${m[5] ? ` (at ${m[5]})` : ""}`); return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`; };
        const disclosure = items.some((m) => /disclaimer/.test(m[1]));
        const edit = `Move ${listText(same)} ${toward} so ${same.length > 1 ? "they sit" : "it sits"} inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's interface${disclosure ? ", keeping the disclaimer's wording complete and legible" : ""}.${others.length ? ` Also move ${listText(others)} clear of the ${edgeOf(others[0]) === "buttons" ? "button column" : `${edgeOf(others[0])} margin`}.` : ""} The safe-zone edges are exact; the elements' positions are estimated from sampled frames, so check the final framing against the guide.`;
        return { title: title.length <= 80 ? title : `Move ${titleNames[0]} ${toward}`, edit };
      }
    }
    // SIG-003: the element the measurement itself names is the one to move ("The disclaimer “Money back guarantee…” sits 77px from the
    // bottom at 1:15"). Another caption sampled in the same frame ("it actually makes.") is not: following an edit that names it would
    // leave the measured problem in place. The measurement sentence is Signal's own (v3/score.ts safeZoneCheck*), so it is read exactly.
    const measured = lines.map((ev) => ev.match(/^The (.+?)(?: [“"](.+?)[”"])? sits \d+(?:\.\d+)?(?:px|%) from the (top|bottom|left|right)(, beside the buttons)?(?: at (\d{1,2}:\d{2}))?/)).find(Boolean);
    if (measured) {
      const [, role, quoted, edge, buttons, when] = measured;
      const words = quoted?.trim() ?? "";
      const time = when ? ` at ${when}` : at != null ? ` at ${clock(at)}` : "";
      const away = buttons ? "to the left" : edge === "bottom" ? "up" : edge === "top" ? "down" : "inward";
      const isCta = /^call to action$/i.test(role) || CTA_WORDS.test(words);
      const isDisclosure = /^(?:disclaimer|legal|disclosure)$/i.test(role);
      const named = isCta ? "the call to action" : isDisclosure ? "the disclaimer" : `the ${role}`;
      const clearOf = buttons ? "clear of the button column" : !words ? `clear of the ${edge} interface margin` : "inside the safe zone";
      const full = words && words.length <= 24 && !isCta && !isDisclosure ? `Move “${words}” ${clearOf}` : `Move ${named} ${clearOf}`;
      // A long element name ("the Hismile whitening strips box") keeps the title to the direction rather than overrunning it.
      const title = full.length <= 70 ? full : `Move ${named} ${away}`;
      const object = words && (isDisclosure || words.length <= 60) ? `${named} “${words}”` : named;
      const keep = isDisclosure ? ", keeping its wording complete and legible" : "";
      return { title, edit: `Move ${object}${time} ${away} so it sits inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's ${buttons ? "buttons" : "interface"}${keep}.` };
    }
    // No element named: on-screen text is the target only when it is the only text recorded at that moment.
    const textsAt = f.evidence.filter((ev) => /^On-screen text(?: at (\d{1,2}:\d{2}))?: /.test(ev) && (at == null || !/ at \d/.test(ev.split(":")[0] + ":") || ev.includes(`at ${clock(at)}:`)));
    if (onScreen && textsAt.length <= 1) {
      const words = onScreen[2].trim();
      const time = onScreen[1] ? ` at ${onScreen[1]}` : at != null ? ` at ${clock(at)}` : "";
      const isCta = CTA_WORDS.test(words);
      const what = isCta ? `the call to action “${words}”` : words.length <= 40 ? `the on-screen text “${words}”` : "the on-screen text";
      return {
        title: isCta ? `Move the call to action inside the safe zone` : words.length <= 24 ? `Move “${words}” inside the safe zone` : "Move the on-screen text inside the safe zone",
        edit: `Move ${what}${time} up and inward so it sits inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's interface.`,
      };
    }
    if (at != null && side === "right" && besideButtons) {
      return { title: "Move content clear of the button column", edit: `Move the content beside the button column at ${clock(at)} to the left so it sits inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's buttons.` };
    }
    if (at != null && side) {
      const away = side === "bottom" ? "up" : side === "top" ? "down" : "inward";
      return { title: `Move content clear of the ${side} interface margin`, edit: `Move the content closest to the ${side} edge at ${clock(at)} ${away} so it sits inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's interface.` };
    }
    if (at != null) return { title: "Move key content inside the safe zone", edit: `Move the text, logo or product at ${clock(at)} up and inward so it sits inside the ${where ? `${where} ` : ""}safe zone, clear of the placement's interface.` };
    return null;
  }
  if (/-hook_timing$/.test(f.id) && at != null && at > 0) return { title: `Bring the hook at ${clock(at)} into the opening`, edit: `Open on the moment at ${clock(at)}, or move it forward, so the hook lands inside the opening window${where ? ` for ${where}` : ""}.` };
  // Placements are listed in their own field, so the sentence does not end on them (a list removed later would leave ",.").
  if (/-message_timing$/.test(f.id) && at != null && at > 0) return { title: "State the main message in the opening seconds", edit: `The main message first appears at ${clock(at)}. State it in the opening seconds, on screen or in the first spoken line.` };
  // A length finding already written per placement (duration-advice.ts) is used as it is.
  if (/-duration$/.test(f.id) && f.durationAdvice) return { title: f.title, edit: f.edit };
  if (/-duration$/.test(f.id)) {
    // "1:18; Signal's guideline for Meta Stories is 15s or less, and up to 60s is workable."
    const g = lines.map((ev) => ev.match(/^(\d{1,2}:\d{2});.*?guideline for (.+?) is (\d+)s or less(?:, and up to (\d+)s is workable)?/i)).find(Boolean);
    if (g) {
      const [, length, placement, ideal, workable] = g;
      const target = workable ? Number(workable) : Number(ideal);
      const guide = workable ? `works best at ${ideal} seconds or less, and up to ${workable} is workable` : `works best at ${ideal} seconds or less`;
      return {
        title: `Cut a version of ${target} seconds or less`,
        edit: `The creative runs ${length}; ${placement} ${guide}. Cut a version of ${target} seconds or less by shortening the middle, keeping the opening hook, the core message and the closing call to action.`,
      };
    }
    if (where) return { title: "Cut a shorter version", edit: `Cut a shorter version, shortening the middle while keeping the opening hook, the core message and the closing call to action.` };
  }
  return null;
}

// What was found, repaired; when the repair leaves only a fragment of a few words ("Disclaimer text."), it is not shown: the frames and
// lines recorded with the recommendation still are.
function findingText(t: string | null | undefined): string {
  const r = repairedText(t);
  return r && r !== (t ?? "").trim() && r.split(/\s+/).length < 4 ? "" : r;
}

export type BoxLookup = (evidenceId: string) => { top: number; left: number; width: number; height: number; label: string } | null;
export function v3Recommendations(v3: V3Assessment, objective: Objective | null, frameTimes: number[] = [], boxOf?: BoxLookup): Recommendation[] {
  const nearest = (t: number | undefined) => (t == null || frameTimes.length === 0 ? null : frameTimes.reduce((best, x) => (Math.abs(x - t) < Math.abs(best - t) ? x : best), frameTimes[0]));
  return v3.findings
    .filter((f) => f.class !== "alternative")
    .map((f, i) => {
      const label = f.category ? categoryDef(f.category).label : (f.requirement ?? "Technical requirement");
      const specific = f.source === "measured" ? specificMeasured(f) : null;
      const editText = specific?.edit ?? repairedText(f.edit);
      return {
        id: `v3-${f.id}`,
        type: f.category || f.requirement ? "scored" : "refinement",
        kind: f.class === "mandatory" ? "technical" : i === 0 ? "top" : "edit",
        title: specific?.title ?? f.title,
        ...(f.modelHeading && !specific ? { modelHeading: f.modelHeading } : {}),
        ...(f.preserve ? { preserve: f.preserve } : {}),
        priority: f.priority,
        timestamps: f.timestamps,
        frameT: nearest(f.timestamps[0]),
        primaryTimestamps: f.timestamps.slice(0, 1),
        supportingTimestamps: f.timestamps.slice(1),
        summary: findingText(f.problem),
        issue: findingText(f.problem),
        actions: [{ id: `v3-${f.id}-a`, text: editText, timestamps: f.timestamps, criteria: [label], source: f.source === "model" ? "model" : "standard" }],
        edit: editText,
        benefit: "",
        criteria: [label],
        criteriaRaw: [label],
        // Element positions in the safe-zone check are read from sampled frames, not measured from the file (17 Dec audit).
        evidence: [f.source === "measured" && f.category === "framing_safe_zones" ? "sampled" : SOURCE[f.source]],
        evidenceRefs: f.evidence.map((ev) => ({ criterion: label, label, evidence: ev })),
        placements: f.placements,
        objective: objective ?? null,
        review: [],
        findingClass: f.class,
        failedCheck: f.source === "measured",
        impact: f.impact,
        region: boxOf ? (f.evidenceIds.map(boxOf).find(Boolean) ?? null) : null,
      } satisfies Recommendation;
    });
}

export function v3TestIdeas(v3: V3Assessment): string[] {
  return v3.findings.filter((f) => f.class === "alternative").map((f) => repairedText(f.edit));
}

// The headline numbers as a reader shows them: creative readiness and its two components, and the technical gate.
export type V3Headline = {
  readiness: number;
  platformScore: number | null;
  strategyScore: number | null;
  technical: { ready: number; notReady: number; unverified: number; total: number };
  range: V3Assessment["range"];
  provisional: boolean;
};
export function v3Headline(v3: V3Assessment, storedScore?: number): V3Headline {
  return {
    readiness: storedScore ?? v3.readiness,
    platformScore: v3.platformScore,
    strategyScore: v3.strategyScore,
    technical: { ready: v3.technical.ready.length, notReady: v3.technical.notReady.length, unverified: v3.technical.unverified.length, total: v3.placements.length },
    range: v3.range,
    provisional: v3.provisional,
  };
}
