import { boundWords, sentencesOf } from "./editorial";
import { isV3 } from "./v3/config";
import fs from "node:fs";
import path from "node:path";
import { placementStatus, readySummary, type PlacementTone } from "@/lib/signal/report-facts";
import { timestampLabel } from "@/app/signal/presentation";
import type { ReportModel } from "./report-data";
import { SAFE_ZONE_SIDES, SAFE_ZONE_THRESHOLDS } from "@/app/signal/data";
import { fitInPlacement } from "@/app/signal/placements";
import { guideForPlatform, guideSvg, SAFE_ZONE_GUIDES } from "@/app/signal/safe-zone-guides";
import { displayName } from "@/app/signal/labels";

const FIT = ["Aspect ratio fit", "Safe-zone overlap across full runtime", "Safe-zone overlap", "Duration", "Placement framing and safe zones", "Pacing and duration suitability", "Opening window and timing"];

// The PDF as drawn in the Signal Design File: three A4 pages (Executive summary, Creative findings, Technical & platform checks), each
// with the dark masthead, the yellow rule and the footer. The file draws each page at 595 x 842; the pages are laid out at that size and
// scaled up to A4. One self-contained document (inline SVG and CSS, system fonts, images as data: URLs) so the headless browser fetches
// nothing. Every string from the database or the model is escaped.

const esc = (s: string | number | null | undefined): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const MARK = [
  "M9.60372 0V7.87402L2.78354 3.9383",
  "M0.453183 7.97241L7.27336 11.9107L0.453183 15.849",
  "M2.78354 19.8831L9.60372 15.9474V23.8214",
  "M14.2644 23.8214V15.9474L21.0846 19.8831",
  "M23.415 15.849L16.5948 11.9107L23.415 7.97241",
  "M21.0846 3.9383L14.2644 7.87402V0",
];

function markSvg(): string {
  const g = (clip: string, colour: string) => `<g clip-path="url(#${clip})" stroke="${colour}" stroke-width="1.8125" stroke-miterlimit="8" fill="none">${MARK.map((d) => `<path d="${d}"/>`).join("")}</g>`;
  return `<svg width="29" height="29" viewBox="-2.566 -2.589 29 29" aria-hidden="true"><defs><clipPath id="t"><rect x="-4" y="-4" width="32" height="15.91"/></clipPath><clipPath id="b"><rect x="-4" y="11.91" width="32" height="16"/></clipPath></defs>${g("t", "#ECEBE7")}${g("b", "#F5C400")}</svg>`;
}

let wordmark: string | null | undefined;
function wordmarkUri(): string | null {
  if (wordmark !== undefined) return wordmark;
  try {
    wordmark = `data:image/png;base64,${fs.readFileSync(path.join(process.cwd(), "public/brand/signal/creos-labs-wordmark.png")).toString("base64")}`;
  } catch {
    wordmark = null;
  }
  return wordmark;
}

// A recommendation's badge says what it is, from the same tiers as the report (lib/signal/rec-refine.ts): an optional refinement is never
// shown as a high-impact correction. Older briefs without tiers fall back to priority.
const TIER_BADGE: Record<number, [string, string, string]> = {
  1: ["TECHNICAL BLOCKER", "#fbe9e7", "#8a2c1d"],
  2: ["MATERIAL WEAKNESS", "#faf7e9", "#675509"],
  3: ["PLACEMENT", "#faf7e9", "#675509"],
  4: ["REFINEMENT", "#f6f7f9", "#384550"],
  5: ["OPTIONAL", "#f6f7f9", "#53616c"],
};
const PRIORITY_BADGE = { high: ["HIGH PRIORITY", "#faf7e9", "#675509"], medium: ["MEDIUM PRIORITY", "#f6f7f9", "#384550"], low: ["LOW PRIORITY", "#f6f7f9", "#384550"] } as const;
const badgeOf = (r: ReportModel["recs"][number]): readonly [string, string, string] => (r.optional ? TIER_BADGE[5] : r.tier ? TIER_BADGE[r.tier] : PRIORITY_BADGE[r.priority]);
// A long name gets a smaller heading and wraps between words (never a lone character on its own line).
// The creative's full name, never clamped or cut: a longer name is set smaller instead.
const titleSize = (t: string) => (t.length <= 26 ? 37 : t.length <= 40 ? 30 : t.length <= 60 ? 24 : t.length <= 100 ? 20 : 17);
// White-label: no product name in any sentence the analysis wrote (evidence lines can mention it), applied to text only.
// White label: Signal and Creos Labs are named nowhere. A phrase that credits them goes with them ("by Creos Labs"); a sentence that
// began with the name begins with a capital ("The assessment's guideline"), and no double space or empty separator is left.
export function neutraliseText(txt: string): string {
  const at = (s: string, i: number) => i === 0 ? /^\s*$/.test(s.slice(0, i)) : /(?:^|[.!?:]\s+|^\s+)$/.test(s.slice(0, i));
  let s = txt.replace(/\s*(?:\b(?:by|from|with|powered by|made by|built by)\s+)?(?:Signal by\s+)?Creos Labs\b/g, "");
  s = s.replace(/\bSignal(?:'s|’s)\b/g, (m, i: number, all: string) => (at(all, i) ? "The assessment's" : "the assessment's"));
  s = s.replace(/\bSignal\b/g, (m, i: number, all: string) => (at(all, i) ? "The assessment" : "the assessment"));
  return s.replace(/\s*·\s*(?=·|$)/g, "").replace(/ {2,}/g, " ").replace(/\s+([,.;:])/g, "$1");
}
// Only the words a reader sees are rewritten: the stylesheet and the pagination script are left exactly as written (their spacing is
// syntax, e.g. ".card .timeLink" is not ".card.timeLink").
const neutralise = (html: string) =>
  html.split(/(<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>)/).map((part) => (/^<(?:style|script)/.test(part) ? part : part.replace(/>([^<]+)</g, (_m, txt: string) => `>${neutraliseText(txt)}<`))).join("");

function arc(value: number): string {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const d = "M11 53A43 43 0 0 1 97 53";
  return `<svg width="108" height="58" viewBox="0 0 108 58" fill="none" aria-hidden="true"><path d="${d}" stroke="#515960" stroke-width="6" stroke-linecap="round"/>${v > 0 ? `<path d="${d}" stroke="#F2DD55" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="${v} 100"/>` : ""}</svg>`;
}

function mastheadHtml(m: ReportModel): string {
  // Signal's own mark; or the agency's logo and name, with "Powered by Signal" under it when co-branded (that mode had shown Signal's
  // mark alone, so choosing it changed nothing in the file), and nothing of Signal when white-labelled.
  const coBranded = m.brand.mode === "co_branded";
  const mark = m.brand.showSignal && !coBranded
    ? `<div class="lock">${markSvg()}<div class="lockText"><span class="lockName">Signal</span>${wordmarkUri() ? `<img class="wm" src="${wordmarkUri()}" alt="">` : ""}</div></div>`
    : `<div class="lock">${m.brand.logoDataUrl ? `<img class="logo" src="${esc(m.brand.logoDataUrl)}" alt="">` : ""}<div class="lockText"><span class="lockName">${esc(m.brand.displayName)}</span>${coBranded ? `<span class="identName">Powered by Signal</span>` : ""}</div></div>`;
  const who = m.brand.clientName ?? m.brand.displayName;
  return `<header class="mast">${mark}<div class="ident"><span class="identKicker">CREATIVE ANALYSIS REPORT</span><span class="identName">${esc(who)}</span></div></header><div class="rule"></div>`;
}

// The page number is filled in after the pages are laid out (PAGINATE below), so it is the real count: never "01 / 03" on a six-page file.
// The running footer names the creative in whole parts that fit on one line ("Teeth whitening kit · UGC reaction compilation"), never
// with an ellipsis; the cover carries the full name.
export function footerName(title: string, max = 80): string {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const parts = t.split(" · ");
  let out = parts[0];
  for (const p of parts.slice(1)) {
    if (`${out} · ${p}`.length > max) break;
    out = `${out} · ${p}`;
  }
  return out.length <= max ? out : boundWords(out, max);
}
function footerHtml(m: ReportModel, n: number): string {
  return `<footer class="foot"><div class="footRule"></div><div class="footRow"><span class="footTitle">${esc(footerName(m.title))}</span><b class="footNum">${String(n).padStart(2, "0")}</b></div></footer>`;
}

const page = (m: ReportModel, n: number, body: string, kicker: string) => `<section class="page" id="p${n}" data-kicker="${esc(kicker)}">${mastheadHtml(m)}<div class="body">${body}</div>${footerHtml(m, n)}</section>`;

function intro(kicker: string, title: string, size: number, sub?: string, extra = ""): string {
  return `<div class="intro" data-stay><p class="kick">${esc(kicker)}</p>${extra ? `<div class="introRow"><h1 style="font-size:${size}px;line-height:${size + 6}px">${esc(title)}</h1>${extra}</div>` : `<h1 style="font-size:${size}px;line-height:${size + 6}px">${esc(title)}</h1>`}${sub ? `<p class="lede">${esc(sub)}</p>` : ""}</div>`;
}

// Content-aware pagination, run in the page before it is printed. Each sheet is exactly one A4 page. When a page's body overflows, its
// last blocks move on: the executive summary's onto the creative findings page (so one step never gets a page of its own), every
// other section's onto a continuation page of that section. A list moves item by item, a heading never stays alone at the foot of a page, and every footer is
// numbered from the real count. The printed file has exactly as many pages as were laid out.
// Where one section ends on a continuation page and the next section starts, the two are laid out both ways (joined on one page, or the
// next section on its own page) and the better layout is printed (SIG-026): fewer pages; then no page holding a single finding or card;
// then sections kept whole (the safe-areas card is not pushed off a Technical page that would hold all of its section); then more of
// the report kept; then the earlier rule (a mostly empty continuation page joins the next section). Before a block is pushed to a new
// page, details inside it that the report says elsewhere give way (data-drop inside it); closing notes left out of a full page go on
// that section's continuation page when it has one.

// A priority step on page 1 says what the change is for, never the same paragraph the change itself prints in full on page 2 (its edit
// always, its summary when frames and findings are included): the summary's first sentence only when it is an excerpt of something
// longer that does not repeat the title or the edit; otherwise the title and the pointer to the full change.
export function stepSummary(r: { title: string; summary: string; edit: string }, evidence: boolean, changeNo: string | null): string {
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const why = r.summary ? firstSentenceOf(r.summary) : "";
  const excerpt = !!why && (!evidence || norm(why) !== norm(r.summary));
  const repeats = !why || norm(why) === norm(r.title) || norm(r.edit).includes(norm(why)) || norm(why).includes(norm(r.edit));
  return [excerpt && !repeats ? why : "", changeNo ? `See change ${changeNo}.` : ""].filter(Boolean).join(" ");
}

// "The other placement is previewed" / "The other 2 placements are previewed": the verb agrees with the count (audit: "The other 1
// placement are previewed in the report.").
export function othersPreviewed(rest: number): string {
  if (rest <= 0) return "";
  return rest === 1 ? " The other placement is previewed in the report." : ` The other ${rest} placements are previewed in the report.`;
}

const PAGINATE = `(function () {
  function over(b) { return b.scrollHeight > b.clientHeight + 1; }
  // How much of a page's body its content fills, 0 to 1.
  function fill(b) { var l = b.lastElementChild; if (!l) return 0; var r = b.getBoundingClientRect(); return (l.getBoundingClientRect().bottom - r.top) / r.height; }
  function cont(page) {
    var next = page.nextElementSibling;
    if (next && next.getAttribute('data-cont-of') === page.id) return next;
    var p = page.cloneNode(true);
    p.id = page.id + 'c';
    p.setAttribute('data-cont-of', page.id);
    var b = p.querySelector('.body');
    b.innerHTML = '<p class="kick contKick" data-stay>' + (page.getAttribute('data-kicker') || '') + ' (continued)</p>';
    page.after(p);
    return p;
  }
  // The first block after the page's fixed heading (its intro, or a continuation kicker): moved blocks go there, in order.
  function flowStart(nb) { var c = nb.firstElementChild; while (c && c.hasAttribute('data-stay')) c = c.nextElementSibling; return c; }
  function moveInto(nb, el) {
    // A section's own heading arriving at the top of a continuation page replaces that page's "(continued)" kicker.
    if (el.classList.contains('intro')) { var k = nb.querySelector('.contKick'); if (k && k === nb.firstElementChild) k.remove(); nb.insertBefore(el, nb.firstElementChild); return; }
    nb.insertBefore(el, flowStart(nb));
  }
  function isHeading(el) { return /^H[1-3]$/.test(el.tagName) || el.classList.contains('intro') || (el.hasAttribute('data-split') && Array.prototype.every.call(el.children, function (c) { return c.hasAttribute('data-keep'); })); }
  function kids(el, keep) { return Array.prototype.filter.call(el.children, keep); }
  // Before a block is pushed to a new page, what the report gives elsewhere makes room for it: details inside it (data-drop inside it),
  // then closing notes that arrived earlier on this page, last first. If it still does not fit, everything goes back and the block
  // moves whole, to a page with room for all of it.
  function shrink(body, block) {
    var gone = [], drops = Array.prototype.slice.call(block.querySelectorAll('[data-drop]')).reverse().concat(kids(body, function (x) { return x !== block && x.hasAttribute('data-drop'); }).reverse());
    for (var d = 0; d < drops.length && over(body); d++) { gone.push([drops[d], drops[d].parentNode, drops[d].nextSibling]); drops[d].remove(); }
    if (!over(body)) return true;
    for (var g = gone.length - 1; g >= 0; g--) gone[g][1].insertBefore(gone[g][0], gone[g][2]);
    return false;
  }
  var pages;
  function settle(i) {
    // Closing details left out of this page (page._trail) are kept aside, in order, in case the section later gets a continuation page.
    var page = pages[i], body = page.querySelector('.body'), guard = 0, trailing = page._trail || (page._trail = []);
    while (over(body) && guard++ < 300) {
      var last = body.lastElementChild;
      // The page's own heading never leaves it; a later section's heading on this page can move with its section.
      if (!last || (last.hasAttribute('data-stay') && last === body.firstElementChild)) break;
      // Something said elsewhere in the report (a summary step repeated on page 2, closing notes) is left out rather than given a page.
      if (last.hasAttribute('data-drop')) { if (!page._moved) trailing.unshift(last); last.remove(); continue; }
      if (last.hasAttribute('data-split')) {
        var droppable = kids(last, function (c) { return c.hasAttribute('data-drop'); });
        if (droppable.length) { droppable[droppable.length - 1].remove(); continue; }
      }
      var items = last.hasAttribute('data-split') ? kids(last, function (c) { return !c.hasAttribute('data-keep'); }) : [];
      if (items.length < 2 && shrink(body, last)) break;
      // The executive summary's overflow (its next steps, which are creative findings) flows onto the creative findings page, under
      // that page's heading, instead of taking a page of its own. Every other section continues on a continuation page.
      var next = (i === 0 && pages[1] && !pages[1].hasAttribute('data-cont-of')) ? pages[1] : cont(page); var nb = next.querySelector('.body');
      if (pages.indexOf(next) < 0) pages.splice(i + 1, 0, next);
      if (items.length > 1) {
        var target = flowStart(nb);
        if (!target || target.getAttribute('data-split-of') !== last.id) {
          target = last.cloneNode(false); target.removeAttribute('id'); target.setAttribute('data-split-of', last.id); target.setAttribute('data-split', '');
          moveInto(nb, target);
        }
        target.insertBefore(items[items.length - 1], target.firstChild);
      } else {
        moveInto(nb, last);
      }
      page._moved = true;
      // A heading (or a section's intro, or a list left with only its heading) never stays alone at the foot of a page.
      var tail = body.lastElementChild;
      if (tail && tail !== body.firstElementChild && isHeading(tail)) moveInto(nb, tail);
    }
    // Closing details that came after everything moved (the Technical page's notes and scoring method) follow the section onto its
    // continuation page, at the end, rather than leaving a card alone there; if that page is full they give way again.
    var c = page.nextElementSibling;
    if (page._moved && trailing.length && c && c.getAttribute('data-cont-of') === page.id) { var cbody = c.querySelector('.body'); trailing.splice(0).forEach(function (el) { cbody.appendChild(el); }); }
  }
  // One complete layout from the pages as written. A section's last continuation page joins the top of the next section's page (which
  // then reflows, each part still under its own section's heading) only where joins[id] says so; the first boundary not yet decided is
  // returned in pending, laid out unjoined. Every block is tagged with the section it was written in, so a layout can say which
  // sections it splits across pages.
  Array.prototype.forEach.call(document.querySelectorAll('.page'), function (p) { kids(p.querySelector('.body'), function () { return true; }).forEach(function (x) { x.setAttribute('data-sec', p.id); }); });
  var originals = Array.prototype.map.call(document.querySelectorAll('.page'), function (p) { return p.cloneNode(true); });
  var joins = {}, pending = null;
  function layout() {
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (p) { p.remove(); });
    var at = document.body.firstChild;
    originals.forEach(function (p) { document.body.insertBefore(p.cloneNode(true), at); });
    pages = Array.prototype.slice.call(document.querySelectorAll('.page'));
    for (var i = 0; i < pages.length; i++) settle(i);
    pending = null;
    for (var j = 0; j < pages.length - 1; j++) {
      var c = pages[j], n = pages[j + 1];
      if (!c.hasAttribute('data-cont-of') || n.hasAttribute('data-cont-of')) continue;
      if (!(c.id in joins)) { if (!pending) pending = c.id; continue; }
      if (!joins[c.id]) continue;
      var cb = c.querySelector('.body'), nbody = n.querySelector('.body');
      var moving = Array.prototype.slice.call(cb.children);
      for (var m = moving.length - 1; m >= 0; m--) nbody.insertBefore(moving[m], nbody.firstElementChild);
      c.remove(); pages.splice(j, 1);
      for (var k = j; k < pages.length; k++) settle(k);
    }
    // What the layout is judged on: pages still too full (never expected), pages printed, continuation pages holding one card or finding
    // and nothing else, how many extra pages the sections run onto (a section that fits on one page is not split), and how many of the
    // details that may be left out are still in.
    var clipped = 0, split = 0, lone = 0, spans = {};
    pages.forEach(function (p, at) {
      var b = p.querySelector('.body'), units = 0, intro = false;
      if (over(b)) clipped++;
      kids(b, function (x) { return !x.classList.contains('contKick'); }).forEach(function (x) {
        var sec = x.getAttribute('data-sec');
        if (sec) (spans[sec] = spans[sec] || {})[at] = true;
        if (x.classList.contains('intro')) intro = true;
        units += x.hasAttribute('data-split') ? kids(x, function (y) { return !y.hasAttribute('data-keep'); }).length : 1;
      });
      if (p.hasAttribute('data-cont-of') && !intro && units < 2) lone++;
    });
    for (var sec in spans) split += Object.keys(spans[sec]).length - 1;
    return { clipped: clipped, pages: pages.length, split: split, lone: lone, kept: document.querySelectorAll('.page [data-drop]').length };
  }
  function better(a, b, mostlyEmpty) {
    var keys = ['clipped', 'pages', 'lone', 'split'];
    for (var q = 0; q < keys.length; q++) if (a[keys[q]] !== b[keys[q]]) return a[keys[q]] < b[keys[q]];
    if (a.kept !== b.kept) return a.kept > b.kept;
    return mostlyEmpty;
  }
  var best = layout();
  for (var round = 0; pending && round < 6; round++) {
    var id = pending, apart = best, mostlyEmpty = fill(document.getElementById(id).querySelector('.body')) < 0.5;
    joins[id] = true;
    var joined = layout();
    if (better(joined, apart, mostlyEmpty)) best = joined;
    else { joins[id] = false; best = layout(); }
  }
  pages = Array.prototype.slice.call(document.querySelectorAll('.page'));
  pages.forEach(function (p, k) { var n = p.querySelector('.footNum'); if (n) n.textContent = String(k + 1).padStart(2, '0') + ' / ' + String(pages.length).padStart(2, '0'); });
  document.body.setAttribute('data-paginated', String(pages.length));
})();`;

// The same state, in the same words, as the report on screen and the client page (lib/signal/report-facts.ts).
const TONE: Record<PlacementTone, { bg: string; ink: string }> = {
  good: { bg: "#e6f4ec", ink: "#17614a" },
  review: { bg: "#faf7e9", ink: "#675509" },
  info: { bg: "#eef1f5", ink: "#384550" },
  risk: { bg: "#fbe9e7", ink: "#8a2c1d" },
};
function statusOf(a: ReportModel["platforms"][number]): { word: string; bg: string; ink: string; reason: string } {
  const s = placementStatus(a.assessment);
  return { word: s.word, ...TONE[s.tone], reason: s.reason };
}

// One whole sentence, for the summary's short form of a change.
const firstSentenceOf = (t: string) => sentencesOf(t)[0] ?? t;

export function renderFigmaReportHtml(m: ReportModel): string {
  const readiness = Math.round(m.exec.readiness);
  const limited = m.completeness?.state === "limited";
  const component = (key: string) => (m.components ?? []).find((c) => c.key === key)?.score ?? null;
  const creativeScore = component("strategy") ?? component("best_practice");
  const creative = m.recs.filter((r) => r.kind !== "technical");
  const technical = m.recs.filter((r) => r.kind === "technical");
  const cover = m.hero?.dataUrl ?? m.cover?.dataUrl ?? null;
  // The creative at its own shape on a dark ground, never cropped: a tall one keeps the narrow column, a wide or square one is as wide as its
  // shape allows at the page's height, up to a limit that leaves the score card room.
  const ratio = m.cover?.ratio && m.cover.ratio > 0 ? m.cover.ratio : 0.5625;
  const stillWidth = Math.round(Math.max(124, Math.min(150, 220 * ratio)));
  // The same wording as the report (report-facts.ts benchmarkOf); a model built without one shows no ranking rather than a percentage.
  const bench = m.comparison?.benchmark ?? null;

  // ---- 1. Executive summary ----
  // Scores are never drawn from a missing value: a bar whose score was not assessed is left out (report-data filters them).
  // Every bar: the two components and each placement that counts towards the score (the row wraps beyond five).
  const placementBars = isV3(m.exec.methodologyVersion ?? m.file.methodologyVersion);
  const bars = m.bars.filter((b) => Number.isFinite(b.score)).slice(0, placementBars ? undefined : 4);
  // "Include frames and findings" off: the summary, the changes and the checks stay; frame pictures, findings and evidence go.
  const evidence = m.options?.includeEvidence !== false;
  // Up to three priority changes, never an optional one.
  const fixes = m.recs.filter((r) => !r.optional);
  const steps = fixes.slice(0, 3);
  const label = (r: ReportModel["recs"][number]) => {
    const what = (r.criteria[0] ?? "Full creative").toUpperCase();
    return m.file.kind === "video" && r.timestamps.length ? `${what} · ${timestampLabel(r.timestamps)}` : what;
  };
  // The changes are numbered once, in the Recommended changes list; the summary's steps point to them instead of repeating them.
  const corrList = creative.filter((r) => !r.optional);
  const corrNo = (r: ReportModel["recs"][number]) => { const i = corrList.indexOf(r); return i < 0 ? null : String(i + 1).padStart(2, "0"); };
  const p1 = page(
    m,
    1,
    `${intro("01 / EXECUTIVE SUMMARY", m.title, titleSize(m.title), undefined)}
    <p class="line1">${esc([m.file.platforms, m.file.summaryLine].filter(Boolean).join("  ·  "))}</p>
    <p class="line2">Platform guidance verified ${esc(m.specsVerifiedOn)}</p>
    <div class="summary">
      <div class="still" style="width:${stillWidth}px">${cover ? `<img src="${esc(cover)}" alt="">` : ""}<span class="stillShade"></span></div>
      <div class="score">
        <p class="scoreKick">${isV3(m.exec.methodologyVersion ?? m.file.methodologyVersion) ? "CREATIVE READINESS" : "OVERALL READINESS"}</p>
        <div class="scoreRow"><div class="arc">${arc(readiness)}<b>${readiness}</b><i>/ 100</i></div><div class="assess"><p class="tier">${esc(m.exec.tier)}</p>${m.exec.assessment ? `<p class="assessText">${esc(m.exec.assessment)}</p>` : ""}${m.overall?.note ? `<p class="assessText">${esc(m.overall.note)}.</p>` : ""}</div></div>
        <div class="hr"></div>
        ${bench ? `<div class="bench"><div class="benchRow"><b>Readiness within this workspace</b>${bench.short ? `<span class="top">${esc(bench.short)}</span>` : ""}</div><p>${esc(bench.text)}. A rating, not a prediction of results.</p></div>` : `<div class="bench"><p>${esc(m.file.objective)}</p></div>`}
      </div>
    </div>
    ${limited && m.completeness ? `<div class="limit"><b>Limited assessment</b><span>${esc(m.completeness.reasons.map((r) => r.text).join(" "))} The score covers what could be assessed.</span></div>` : ""}
    ${bars.length ? `<div class="cats"><p class="kick">CATEGORY SCORES</p><div class="catRow">${bars.map((b) => `<div class="cat"><b>${esc(b.label)}</b><strong>${Math.round(b.score)}</strong><span>${esc(b.note)}</span></div>`).join("")}</div></div>` : ""}
    <div class="steps" id="steps1" data-split><div data-keep><p class="kick">NEXT STEPS</p><h2>What to change first</h2></div>${
      steps.length
        ? steps.map((r, i) => `<div class="step"${i > 0 ? " data-drop" : ""}><span class="stepNum">0${i + 1}</span><div><p class="kick small">${esc(label(r))}</p><p class="stepTitle">${esc(r.title)}</p>${((b) => (b ? `<p class="stepBody">${esc(b)}</p>` : ""))(stepSummary(r, evidence, corrNo(r)))}</div></div>`).join("")
        : `<p class="lede">No scored weakness needs changing before launch.</p>`
    }</div>`,
    "01 / EXECUTIVE SUMMARY",
  );

  // ---- 2. Creative findings ----
  const frames = m.frames;
  const duration = frames.length > 1 ? frames[frames.length - 1].t + (frames[1].t - frames[0].t) : 0;
  const x = (t: number) => 10 + (duration ? Math.max(0, Math.min(1, t / duration)) * 468 : 0);
  const edit = creative.find((r) => r.timestamps.length > 0);
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
  const timeline =
    m.file.kind === "video" && duration
      ? `<div class="timeline"><div class="tlHead"><b>Attention timeline</b><span>${Math.round(duration)} SEC</span></div><div class="chart"><i class="track"></i>${edit ? `<i class="range" style="left:${x(Math.min(...edit.timestamps))}px;width:${Math.max(6, x(Math.max(...edit.timestamps)) - x(Math.min(...edit.timestamps)))}px"></i>` : ""}${[0, duration / 3, (2 * duration) / 3, duration].map((t, i) => `<i class="tick" style="left:${x(t)}px"></i><span class="tickLabel" style="left:${x(t) - (i === 3 ? 18 : 0)}px">${fmt(t)}</span>`).join("")}</div>${edit ? `<div class="callouts"><div class="callout amber"><b>${esc(timestampLabel(edit.timestamps))}</b><span>Suggested edit range</span></div></div>` : ""}</div>`
      : "";
  // A carousel has no timeline: its slides, in order, take that place, each labelled with its number and the findings that name it.
  const slideStrip =
    evidence && m.file.kind === "carousel" && m.slides.length > 0
      ? `<div class="slideStrip"><div class="tlHead"><b>Slides in order</b><span>${m.slides.length} SLIDES</span></div><div class="slideRow">${m.slides
          .map((s) => {
            const n = m.findings.filter((f) => f.failure && f.timestamp === `Slide ${s.position}`).length;
            return `<figure class="slideFig"><img src="${esc(s.dataUrl)}" alt=""><figcaption>${String(s.position).padStart(2, "0")}${n ? ` · ${n} to fix` : ""}</figcaption></figure>`;
          })
          .join("")}</div></div>`
      : "";
  const strengths = m.exec.strengths.slice(0, 2);
  const corrections = corrList;
  const optional = creative.filter((r) => r.optional);
  const recRow = (r: ReportModel["recs"][number]) => {
    const [w, bg, ink] = badgeOf(r);
    const when = m.file.kind === "video" && r.timestamps.length ? ` · ${timestampLabel(r.timestamps)}` : "";
    const proof = evidence ? r.evidenceRefs.find((e) => e.evidence && e.evidence !== r.summary)?.evidence : undefined;
    const no = corrNo(r);
    // With findings: what was found, the edit and its evidence. Without: the edit alone.
    return `<div class="rec"><span class="badge" style="background:${bg};color:${ink}">${w}</span><div class="recText"><p class="recTitle">${no ? `<span class="recNo">${no}</span> ` : ""}${esc(r.title)}<span class="recWhen">${esc(when)}</span></p>${evidence && r.summary ? `<p class="recBody">${esc(r.summary)}</p>` : ""}${r.edit && (!evidence || r.edit !== r.summary) ? `<p class="recBody"><b>Edit:</b> ${esc(r.edit)}</p>` : ""}${proof ? `<p class="recEvidence">Evidence: ${esc(proof)}</p>` : ""}</div></div>`;
  };
  const p2 = page(
    m,
    2,
    `${intro("02 / CREATIVE REVIEW", "Creative findings", 34, m.file.kind === "video" ? "The opening, the strongest moment and the edits that matter most." : "Visual hierarchy, message clarity and how clearly the creative communicates its offer.", creativeScore !== null ? `<span class="pill"><i>CREATIVE</i><b>${Math.round(creativeScore)} / 100</b></span>` : "")}
    ${timeline}${slideStrip}
    <div class="recs" id="recs2" data-split><h2 class="h2b" data-keep>Recommended changes</h2>${
      corrections.length ? corrections.map(recRow).join("") : `<p class="lede">No creative change addresses a scored weakness.</p>`
    }</div>
    ${strengths.length ? `<div class="recs" id="keep2" data-split><h2 class="h2b" data-keep>Working well</h2>${strengths.map((x, i) => `<div class="rec"${i > 0 ? " data-drop" : ""}><span class="badge" style="background:#e6f4ec;color:#17614a">KEEP</span><div class="recText"><p class="recTitle">${esc(x.name)}</p>${evidence ? `<p class="recBody">${esc(x.detail)}</p>` : ""}</div></div>`).join("")}</div>` : ""}
    ${optional.length ? `<div class="recs" id="opt2" data-split><h2 class="h2b" data-keep>Optional refinements <span class="h2note">Not tied to a scored weakness</span></h2>${optional.map(recRow).join("")}</div>` : ""}
    ${(m.testIdeas ?? []).length ? `<div class="test" id="tests2" data-split data-drop><p class="kick" style="color:#675509" data-keep>CREATIVE EXPERIMENTS TO TEST</p>${(m.testIdeas ?? []).slice(0, 3).map((t) => `<p class="recBody testIdea">${esc(t)}</p>`).join("")}<p class="recEvidence" data-keep>Separate versions to test. Not corrections, and never counted in the score.</p></div>` : ""}`,
    "02 / CREATIVE REVIEW",
  );

  // ---- 3. Technical & platform checks ----
  const readyLine = readySummary(m.platforms.map((p) => p.assessment));
  const allReady = m.platforms.length > 0 && m.platforms.every((p) => statusOf(p).word === "Ready");
  const techFirst = m.techByPlatform[0];
  const rows = m.platforms.map((p) => {
    const st = statusOf(p);
    const a = p.assessment;
    // The same rule as the on-screen report: a requirement not met, then how well the creative fits this placement, then one that could not be checked.
    const fit = a.strategic.filter((x) => FIT.includes(x.name) && (x.status === "weak" || x.status === "opportunity")).sort((x, y) => (x.status === y.status ? 0 : x.status === "weak" ? -1 : 1))[0];
    const issue = a.technical.find((t) => t.status === "fail") ?? fit ?? a.technical.find((t) => t.status === "unverified");
    // The first sentence of the finding (its rating and what was seen); the full evidence is in the report.
    const said = issue ? (issue.evidence.match(/^.*?[.!?](?:\s|$)(?:.*?[.!?](?:\s|$))?/)?.[0] ?? issue.evidence).trim() : "Meets the requirements that could be checked.";
    return `<div class="trow"><b class="tname">${esc(p.label)}</b><div class="tguide"><b>${esc(issue ? displayName(issue.name) : "Requirements met")}</b>${evidence ? `<span>${esc(said)}</span>` : ""}</div><span class="status" style="background:${st.bg};color:${st.ink}">${st.word}</span></div>`;
  });
  // The placement preview shows this creative itself (a carousel's first slide), never a stock picture. With no picture there is a plain dark screen.
  // The safe-zone picture is the evidence frame: the sampled frame nearest the safe-zone finding's own moment, with its time, never the
  // opening thumbnail standing in for a later problem.
  const safeRec = m.recs.find((r) => /safe[- ]?zone|framing/i.test(`${r.criteria.join(" ")} ${r.title}`) && r.timestamps.length > 0);
  const safeT = m.file.kind === "video" && safeRec ? safeRec.primaryTimestamps[0] ?? safeRec.timestamps[0] : null;
  const safeFrame = safeT != null && m.frames.length ? m.frames.reduce((b, f) => (Math.abs(f.t - safeT) < Math.abs(b.t - safeT) ? f : b), m.frames[0]) : null;
  const illo = safeFrame?.dataUrl ?? m.cover?.dataUrl ?? m.hero?.dataUrl ?? m.frames[0]?.dataUrl ?? null;
  const readings = (techFirst?.rows ?? []).slice(0, 3);
  // Two notes at most, never the same one twice (a technical change and the summary's priority can carry the same title).
  const notes = [...technical.slice(0, 2).map((r) => ({ t: r.title, b: r.summary })), ...m.exec.priorities.slice(0, 2).map((r) => ({ t: r.name, b: r.detail }))].filter((n, i, all) => all.findIndex((x) => x.t.trim().toLowerCase() === n.t.trim().toLowerCase()) === i).slice(0, 2);
  // The first assessed placement's frame with the creative drawn whole inside it (never cropped) and that placement's margins shaded:
  // the same geometry as the report's placement preview.
  const firstPlatform = (safeRec?.placements[0] && m.platforms.some((p) => p.assessment.platform === safeRec.placements[0]) ? safeRec.placements[0] : null) ?? m.platforms[0]?.assessment.platform;
  const diagram = (() => {
    if (!firstPlatform || !evidence) return "";
    const fit = m.size ? fitInPlacement(firstPlatform, m.size.width, m.size.height) : null;
    const frameRatio = fit?.frameRatio ?? 9 / 16;
    const [bw, bh] = [91, 162];
    const [fw, fh] = frameRatio >= bw / bh ? [bw, bw / frameRatio] : [bh * frameRatio, bh];
    const sz = SAFE_ZONE_THRESHOLDS[firstPlatform];
    // Meta's Stories and Reels keep a margin at each side too (2.4.0); drawn between the top and bottom bands.
    const side = SAFE_ZONE_SIDES[firstPlatform] ?? 0;
    const sideBands = side ? `<i style="left:0;width:${side}%;top:${sz.topPct}%;bottom:${sz.bottomPct}%;background:rgba(18,14,10,.45)"></i><i style="right:0;width:${side}%;top:${sz.topPct}%;bottom:${sz.bottomPct}%;background:rgba(18,14,10,.45)"></i>` : "";
    const covered = side ? `the top ${sz.topPct}%, the bottom ${sz.bottomPct}% and ${side}% at each side, which` : `the top ${sz.topPct}% and bottom ${sz.bottomPct}%`;
    // Meta's Reels and Stories and TikTok: the same stepped guide as the report (safe-zone-guides.ts), in the PDF's own palette.
    const guide = guideForPlatform(firstPlatform);
    const guideMarkup = guide ? guideSvg(SAFE_ZONE_GUIDES[guide], { shade: "rgba(18,14,10,.45)", line: "#8eddb0" }) : ""; /* sg-literal: the PDF diagram's existing shade and line colours */
    const pic = illo ? (fit ? `<img src="${esc(illo)}" alt="" style="position:absolute;top:${fit.contentTopPct}%;left:${fit.contentLeftPct}%;width:${fit.contentWidthPct}%;height:${fit.contentHeightPct}%;object-fit:contain">` : `<img src="${esc(illo)}" alt="">`) : "";
    const others = othersPreviewed(m.platforms.length - 1);
    const shown = m.platforms.find((p) => p.assessment.platform === firstPlatform) ?? m.platforms[0];
    const frameNote = safeFrame ? `Sampled frame at ${fmt(safeFrame.t)}${safeT != null && Math.abs(safeFrame.t - safeT) >= 0.5 ? ` (nearest to ${fmt(safeT)})` : ""}. Positions are estimated from sampled frames.` : m.file.kind === "video" ? "Opening frame." : "";
    const bands = guide ? guideMarkup : `<i style="left:0;right:0;top:0;height:${sz.topPct}%;background:rgba(18,14,10,.45)"></i><i style="left:0;right:0;bottom:0;height:${sz.bottomPct}%;background:rgba(18,14,10,.45)"></i>${sideBands}<i style="left:${side}%;right:${side}%;top:${sz.topPct}%;bottom:${sz.bottomPct}%;border:.6px dashed #8eddb0"></i>`;
    const caption = guide ? `Safe zone guide: ${SAFE_ZONE_GUIDES[guide].short}.` : `Shaded: ${covered} the interface may cover (${m.brand.showSignal ? "Signal's guideline" : "published guidance"}).`;
    // The pointer to the other placements is said by the report itself: it gives way before the card would be pushed off the page.
    return `<div class="diagram"><div class="phone" style="width:${fw.toFixed(1)}px;height:${fh.toFixed(1)}px">${pic}${bands}</div><div class="diagText"><b>${esc(shown.label)}</b><span>${esc(caption)}${others ? `<span data-drop>${esc(others)}</span>` : ""}</span>${frameNote ? `<em>${esc(frameNote)}</em>` : ""}${fit?.note ? `<em>${esc(fit.note)}</em>` : ""}</div></div>`;
  })();
  const p3 = page(
    m,
    3,
    `${intro("03 / PUBLISHING REVIEW", "Technical & platform checks", 33, "Check cropping, overlays, and export settings before publishing.")}
    <div class="block"><div class="blockHead"><h2 class="h2b">Placement readiness</h2><span class="pill2" style="${allReady ? "background:#e6f4ec;color:#17614a" : "background:#faf7e9;color:#675509"}">${esc(readyLine)}</span></div>
      <div class="table"><div class="thead"><span style="width:115px">PLACEMENT</span><span style="width:277px">FORMAT / GUIDANCE</span><span style="width:70px">STATUS</span></div>${rows.join('<div class="trule"></div>').replace(/^/, '<div class="trule"></div>')}</div></div>
    <div class="block"><h2 class="h2b" style="font-size:19px">Safe areas &amp; export details</h2>
      <div class="two">
        ${diagram}
        <div class="readings">${
          readings.length
            ? readings.map((r) => `<div class="reading"><div class="readingTop"><b>${esc(r.name)}</b><span>${esc(r.word)}</span></div><p>${esc(r.evidence)}</p></div>`).join('<div class="trule"></div>')
            : `<div class="reading"><p>No technical readings were recorded.</p></div>`
        }</div>
      </div></div>
    ${notes.length ? `<div class="notes" data-drop>${notes.map((n) => `<div class="note"><b>${esc(n.t)}</b><span>${esc(n.b)}</span></div>`).join("")}</div>` : ""}
    <p class="method" data-drop>Scoring method v${esc(m.file.methodologyVersion)}. A readiness score describes the creative against published platform requirements and creative best practice; it is not a prediction of advertising results or an approval.</p>`,
    "03 / PUBLISHING REVIEW",
  );

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(m.title)}</title><style>${CSS}</style></head><body>${p1}${p2}${p3}<script>window.addEventListener('load', function () { ${PAGINATE} });</script></body></html>`;
  return m.brand.showSignal ? html : neutralise(html);
}

const CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #171a1e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
p, h1, h2 { margin: 0; }
/* A page is at least one A4 page and grows with what it holds, so nothing is cut off: content that does not fit continues on the next sheet. */
/* One sheet per page, exactly: 841.5px at 1.3333 is 1121.99px, just inside A4's 1122.5px (842px would be 1122.66px and spill onto a blank
   sheet). What does not fit is moved to a continuation page by PAGINATE, never cut off or left to overflow. */
.page { width: 595px; height: 841.5px; zoom: 1.3333; background: #fff; display: flex; flex-direction: column; break-after: page; page-break-after: always; overflow: hidden; }
.page:last-child { break-after: auto; page-break-after: auto; }
.mast { height: 74px; background: #171a1e; display: flex; align-items: center; justify-content: space-between; padding: 0 36px; flex: none; }
.lock { display: flex; align-items: center; gap: 7px; }
.lockText { display: flex; flex-direction: column; gap: 1px; }
.lockName { font-size: 20px; font-weight: 700; color: #f4f5f7; line-height: normal; }
.wm { width: 70px; height: auto; opacity: .7; display: block; }
.logo { max-height: 29px; max-width: 120px; }
.ident { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
.identKicker { font-size: 10px; line-height: 14px; font-weight: 700; letter-spacing: 1px; color: #f2dd55; }
.identName { font-size: 11px; line-height: 15px; font-weight: 500; color: #dfe3e8; }
.rule { height: 3px; background: #f2dd55; flex: none; }
.body { flex: 1; min-height: 0; overflow: hidden; padding: 26px 36px 17px; display: flex; flex-direction: column; gap: 14px; }
/* Blocks keep their own height: in a fixed-height page a shrinking block would overlap its neighbour instead of moving on. */
.body > * { flex-shrink: 0; }
.contKick { margin-bottom: 2px; }
.limit { break-inside: avoid; background: #faf7e9; border: 1px solid #e6dfc9; border-radius: 6px; padding: 9px 11px; display: flex; flex-direction: column; gap: 3px; }
.limit b { font-size: 12px; line-height: 16px; color: #675509; }
.limit span { font-size: 11px; line-height: 15px; color: #384550; }
.recText { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.recWhen { font-weight: 500; color: #53616c; }
.recNo { font-weight: 700; color: #675509; margin-right: 2px; }
.recEvidence { font-size: 10px; line-height: 14px; color: #53616c; }
.h2note { font-size: 11px; line-height: 14px; font-weight: 500; color: #53616c; margin-left: 6px; }
.testIdea { padding-top: 2px; }
.method { font-size: 9px; line-height: 13px; color: #53616c; margin-top: auto; }
.footTitle { min-width: 0; overflow: hidden; white-space: nowrap; padding-right: 12px; }
.footNum { flex: none; white-space: nowrap; }
.step, .rec, .trow, .reading, .note, .cat, .test, .diagram, .limit { break-inside: avoid; page-break-inside: avoid; }
.foot { height: 54px; padding: 0 36px; flex: none; display: flex; flex-direction: column; gap: 10px; }
.footRule { height: 1px; background: #dadee4; }
.footRow { display: flex; justify-content: space-between; align-items: center; font-size: 10px; line-height: 14px; color: #4c5762; }
.footRow span { font-weight: 500; }
.intro { display: flex; flex-direction: column; gap: 5px; }
.kick { font-size: 10px; line-height: 14px; font-weight: 700; letter-spacing: .85px; color: #53616c; }
.kick.small { margin-bottom: 0; }
h1 { font-weight: 700; color: #171a1e; overflow-wrap: anywhere; word-break: normal; hyphens: none; text-wrap: balance; }
.introRow { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.lede { font-size: 13px; line-height: 18px; color: #384550; }
.line1 { font-size: 13px; line-height: 18px; font-weight: 500; color: #384550; margin-top: -9px; }
.line2 { font-size: 11px; line-height: 15px; color: #53616c; margin-top: -11px; }
.pill { display: inline-flex; align-items: center; gap: 5px; background: #faf7e9; padding: 6px 10px; border-radius: 5px; flex: none; }
.pill i { font-style: normal; font-size: 9px; line-height: 12px; font-weight: 700; color: #675509; }
.pill b { font-size: 13px; line-height: 17px; font-weight: 700; color: #171a1e; }
.summary { display: flex; gap: 15px; min-height: 196px; }
.still { position: relative; width: 124px; height: 196px; flex: none; border-radius: 8px; overflow: hidden; background: #171a1e; display: flex; align-items: center; justify-content: center; }
.still img { max-width: 100%; max-height: 100%; width: auto; height: auto; display: block; }
.slideStrip { display: flex; flex-direction: column; gap: 8px; }
.slideRow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.slideFig { margin: 0; display: flex; flex-direction: column; gap: 3px; }
.slideFig img { width: 100%; height: 64px; object-fit: contain; background: #171a1e; border-radius: 5px; display: block; }
.slideFig figcaption { font-size: 9px; line-height: 12px; font-weight: 700; color: #53616c; text-align: center; }
.stillShade { display: none; }
.score { flex: 1; min-width: 0; gap: 12px; background: #faf7e9; border: 1px solid #e6dfc9; border-radius: 8px; padding: 17px 18px; display: flex; flex-direction: column; justify-content: space-between; }
.scoreKick { font-size: 10px; line-height: 14px; font-weight: 700; letter-spacing: .85px; color: #675509; }
.scoreRow { display: flex; align-items: center; gap: 15px; }
.arc { position: relative; width: 116px; height: 82px; flex: none; background: #171a1e; border-radius: 8px; }
.arc svg { position: absolute; left: 4px; top: 3px; }
.arc b { position: absolute; left: 0; right: 0; top: 25px; text-align: center; font-size: 30px; line-height: 34px; font-weight: 700; color: #fff; }
.arc i { position: absolute; left: 0; right: 0; top: 60px; text-align: center; font-style: normal; font-size: 10px; line-height: 13px; font-weight: 500; color: #d3d9e0; }
.assess { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.tier { font-size: 18px; line-height: 22px; font-weight: 700; }
.assessText { font-size: 12px; line-height: 16px; color: #384550; }
.hr { height: 1px; background: #dde2e7; }
.bench { display: flex; flex-direction: column; gap: 5px; }
.benchRow { display: flex; align-items: center; justify-content: space-between; }
.benchRow b { font-size: 12px; line-height: 16px; }
.top { background: #f2dd55; padding: 3px 8px; border-radius: 4px; font-size: 11px; line-height: 14px; font-weight: 700; }
.bench p { font-size: 11px; line-height: 15px; color: #53616c; }
.cats { display: flex; flex-direction: column; gap: 8px; }
.catRow { display: flex; flex-wrap: wrap; gap: 8px; }
.cat { flex: 1 1 88px; min-width: 0; background: #f6f7f9; border: 1px solid #dde2e7; border-radius: 5px; padding: 10px; display: flex; flex-direction: column; gap: 3px; }
.cat b { font-size: 11px; line-height: 14px; color: #384550; }
.cat strong { font-size: 23px; line-height: 24px; }
.cat span { font-size: 10px; line-height: 13px; color: #53616c; }
.steps { display: flex; flex-direction: column; gap: 9px; }
.steps h2 { font-size: 21px; line-height: 25px; font-weight: 700; margin-top: 4px; }
.step { display: flex; gap: 10px; background: #f6f7f9; border-radius: 5px; padding: 9px 10px; }
.stepNum { width: 28px; height: 26px; flex: none; display: grid; place-items: center; background: #f2dd55; border-radius: 4px; font-size: 11px; line-height: 14px; font-weight: 700; }
.stepTitle { font-size: 13px; line-height: 16px; font-weight: 700; }
.stepBody { font-size: 11px; line-height: 15px; color: #384550; }
.timeline { background: #f6f7f9; border: 1px solid #dde2e7; border-radius: 7px; padding: 13px 15px; display: flex; flex-direction: column; gap: 8px; }
.tlHead { display: flex; justify-content: space-between; align-items: center; }
.tlHead b { font-size: 16px; line-height: 21px; }
.tlHead span { font-size: 10px; line-height: 14px; font-weight: 700; letter-spacing: .85px; color: #53616c; }
.chart { position: relative; height: 55px; }
.chart .track { position: absolute; left: 10px; top: 19px; width: 468px; height: 3px; border-radius: 1.5px; background: #c9d0d7; }
.chart .range { position: absolute; top: 18px; height: 5px; border-radius: 2.5px; background: #c4a91c; }
.chart .tick { position: absolute; top: 24px; width: 1px; height: 5px; background: #9ba7b3; }
.tickLabel { position: absolute; top: 34px; font-size: 10px; line-height: 14px; font-weight: 500; color: #53616c; }
.callouts { display: flex; gap: 10px; }
.callout { flex: 1; display: flex; gap: 7px; align-items: center; padding: 5px 8px; border-radius: 4px; font-size: 10px; line-height: 14px; }
.callout b { font-weight: 700; }
.callout span { font-weight: 500; color: #384550; }
.callout.amber { background: #faf7e9; } .callout.amber b { color: #675509; }
.recs { display: flex; flex-direction: column; gap: 8px; }
.h2b { font-size: 20px; line-height: 25px; font-weight: 700; }
.rec { display: flex; gap: 12px; border: 1px solid #dde2e7; border-radius: 5px; padding: 10px 12px; }
.badge { width: 105px; height: 22px; flex: none; display: grid; place-items: center; border-radius: 4px; font-size: 9px; line-height: 12px; font-weight: 700; }
.recTitle { font-size: 13px; line-height: 17px; font-weight: 700; }
.recBody { font-size: 11px; line-height: 15px; color: #384550; }
.test { background: #faf7e9; border: 1px solid #e6dfc9; border-radius: 6px; padding: 12px 13px; display: flex; flex-direction: column; gap: 4px; }
.testTitle { font-size: 15px; line-height: 19px; font-weight: 700; }
.block { display: flex; flex-direction: column; gap: 8px; }
.blockHead { display: flex; align-items: center; justify-content: space-between; }
.pill2 { padding: 4px 8px; border-radius: 4px; font-size: 11px; line-height: 15px; font-weight: 700; }
.table { background: #f6f7f9; border: 1px solid #dde2e7; border-radius: 7px; overflow: hidden; }
.thead { display: flex; gap: 10px; padding: 8px 12px; font-size: 10px; line-height: 14px; font-weight: 700; letter-spacing: .85px; color: #53616c; }
.trule { height: 1px; background: #dde2e7; }
.trow { display: flex; gap: 10px; align-items: center; padding: 8px 12px; }
.tname { width: 115px; font-size: 12px; line-height: 16px; }
.tguide { width: 277px; display: flex; flex-direction: column; gap: 2px; font-size: 11px; line-height: 14px; }
.tguide b { font-weight: 500; }
.tguide span { color: #384550; }
.status { width: 70px; flex: none; padding: 3px 7px; border-radius: 4px; font-size: 10px; line-height: 13px; font-weight: 700; width: auto; }
.two { display: flex; gap: 10px; }
/* The phone diagram sets the row's height; without it (frames and findings off) the readings keep their own height. */
.two:has(.diagram) { min-height: 180px; }
.diagram { width: 205px; height: 100%; flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: #f6f7f9; border: 1px solid #dde2e7; border-radius: 6px; }
.phone { position: relative; width: 91px; height: 161.84px; flex: none; border-radius: 5.18px; overflow: hidden; background: #171a1e; }
.phone img { width: 100%; height: 100%; object-fit: contain; display: block; }
.phone i { position: absolute; }
.pShade { inset: 0; background: rgba(18,14,10,.26); }
.pSafe { left: 5.18px; top: 12.67px; width: 68.54px; height: 115.77px; border: .576px dashed #8eddb0; border-radius: 1.73px; }
.pSide { left: 76.03px; top: 0; width: 14.98px; height: 134.77px; background: rgba(15,21,28,.58); }
.pBottom { left: 0; top: 132.47px; width: 91px; height: 29.37px; background: rgba(35,21,17,.77); }
.pEdge { left: 0; top: 132.47px; width: 91px; height: .576px; background: rgba(255,193,162,.8); }
.diagText { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.diagText b { font-size: 13px; line-height: 17px; }
.diagText span { font-size: 11px; line-height: 15px; color: #384550; }
.diagText em { font-style: normal; font-size: 9px; line-height: 12px; font-weight: 500; color: #53616c; }
.readings { flex: 1; min-width: 0; height: 100%; background: #f6f7f9; border: 1px solid #dde2e7; border-radius: 6px; padding: 9px 11px; display: flex; flex-direction: column; justify-content: space-between; gap: 6px; }
.reading { display: flex; flex-direction: column; gap: 1px; }
.readingTop { display: flex; justify-content: space-between; gap: 8px; line-height: 14px; }
.readingTop b { font-size: 11px; }
.readingTop span { font-size: 10px; font-weight: 500; color: #53616c; }
.reading p { font-size: 10px; line-height: 14px; color: #384550; }
.notes { display: flex; gap: 10px; }
.note { flex: 1; min-width: 0; background: #faf7e9; border: 1px solid #e6dfc9; border-radius: 5px; padding: 9px 10px; display: flex; flex-direction: column; gap: 3px; }
.note b { font-size: 11px; line-height: 15px; }
.note span { font-size: 10px; line-height: 14px; color: #384550; }
`;
