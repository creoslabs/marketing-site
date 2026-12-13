import { documentTitle, preparedBy } from "@/lib/signal/report-meta";
import { CATEGORIES, PROVENANCE_LABEL, OBJECTIVE_WEIGHTS, type Objective, type StrategicStatus } from "@/app/signal/methodology";
import { reportAnswers } from "./report-answers";
import { countChips } from "@/app/signal/presentation";
import { categoryLabel, displayName, STRAT_WORD, timestampLabel } from "@/app/signal/presentation";
import { PRACTICES_READ_ON, practicesFor } from "@/app/signal/practices";
import { unbrand } from "@/app/signal/report-branding";
import type { ReportModel } from "./report-data";

// The PDF's markup. A4, one self-contained document (inline SVG and CSS, system
// fonts, images as data: URLs) so the headless browser fetches nothing.
//
// Light by default, built to be read and printed: graphite text on white, one
// brand accent used for rules and highlights, muted green, amber and red for
// status. Dark is an alternative theme. A custom accent never carries text on
// its own: it is a fill with whichever of graphite or white reads best on it,
// and text only when its contrast allows.
//
// Pagination is CSS: nothing that belongs together is split across a page, a
// heading never sits alone at the foot of one, and the running header, footer
// and page numbers come from the @page margin boxes on every page.
//
// Every string from the database or the model is escaped, and the accent is
// only ever a validated #rrggbb.

// Set for the duration of one (synchronous) render.
let neutral = false;
const esc = (s: string | number): string =>
  (neutral ? unbrand(String(s)) : String(s)).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// ---------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

type Palette = {
  bg: string; ink: string; muted: string; hairline: string; card: string; cardBorder: string;
  good: string; goodBg: string; warn: string; warnBg: string; bad: string; badBg: string; neutralBg: string; track: string;
};

const LIGHT: Palette = {
  bg: "#ffffff", ink: "#1c1c1a", muted: "#66645e", hairline: "#e4e1d9", card: "#faf9f5", cardBorder: "#e4e1d9",
  good: "#1d6b43", goodBg: "#e5f3ea", warn: "#8a5a00", warnBg: "#fbf0d9", bad: "#a8231b", badBg: "#fbe6e4", neutralBg: "#efede6", track: "#ebe8df",
};
const DARK: Palette = {
  bg: "#050506", ink: "#f0f0f2", muted: "#9ca0aa", hairline: "rgba(255,255,255,0.14)", card: "#101014", cardBorder: "rgba(255,255,255,0.14)",
  good: "#7fd1a0", goodBg: "rgba(80,200,130,0.14)", warn: "#ffb84d", warnBg: "rgba(255,159,10,0.14)", bad: "#ff8a80", badBg: "rgba(255,69,58,0.14)", neutralBg: "rgba(255,255,255,0.07)", track: "rgba(255,255,255,0.12)",
};

// The palette and accent for the render in progress.
let P: Palette = LIGHT;
let ACCENT = "#ffd60a";

type Tone = "good" | "warn" | "bad" | "neutral";

function pill(label: string, tone: Tone): string {
  const [fg, bg] = tone === "good" ? [P.good, P.goodBg] : tone === "warn" ? [P.warn, P.warnBg] : tone === "bad" ? [P.bad, P.badBg] : [P.muted, P.neutralBg];
  return `<span class="pill" style="color:${fg};background:${bg}">${esc(label)}</span>`;
}

const STRAT_TONE: Record<StrategicStatus, Tone> = { strong: "good", opportunity: "warn", weak: "bad", na: "neutral", unverified: "neutral" };
const clock = (t: number) => `${Math.floor(Math.round(t) / 60)}:${String(Math.round(t) % 60).padStart(2, "0")}`;

function brandMark(m: ReportModel): string {
  const b = m.brand;
  if (b.logoDataUrl) return `<img class="logo" src="${esc(b.logoDataUrl)}" alt="${esc(b.displayName)}">`;
  // A white-label report with no logo and no name shows nothing rather than borrowing Signal's.
  if (b.mode === "signal") return `<span class="wordmark">Signal</span>`;
  return b.displayName ? `<span class="wordmark">${esc(b.displayName)}</span>` : "";
}

function ring(score: number): string {
  const R = 44;
  const C = 2 * Math.PI * R;
  const arc = (Math.max(0, Math.min(100, score)) / 100) * C;
  return `<svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true"><circle cx="52" cy="52" r="${R}" fill="none" stroke="${P.track}" stroke-width="9"/><circle cx="52" cy="52" r="${R}" fill="none" stroke="${ACCENT}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 52 52)"/><text x="52" y="59" text-anchor="middle" font-size="31" font-weight="800" fill="${P.ink}" font-family="'Helvetica Neue',Helvetica,Arial,sans-serif" letter-spacing="-1.5">${esc(score)}</text></svg>`;
}

// ---------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------

function cover(m: ReportModel): string {
  const e = m.exec;
  const thumb = m.cover
    ? `<div class="thumb" style="aspect-ratio:${m.cover.ratio.toFixed(4)};width:${m.cover.ratio >= 1 ? 62 : 40}mm"><img src="${esc(m.cover.dataUrl)}" alt=""></div>`
    : "";
  const list = (items: { name: string; detail: string }[], empty: string) =>
    items.length === 0 ? `<p class="muted small">${esc(empty)}</p>` : items.map((i) => `<div class="li avoid"><b>${esc(i.name)}</b><span class="muted">${esc(i.detail)}</span></div>`).join("");
  const top = m.recs.find((r) => r.kind === "top") ?? m.recs[0];
  // The first of the three questions a report answers, from the same stored results as the app.
  const primary = m.platforms[0]?.assessment;
  const answers = primary ? reportAnswers({ exec: e, assessment: primary, recs: m.recs }) : null;
  const by = preparedBy({ agencyName: m.brand.displayName || null, showSignal: m.brand.showSignal });
  const prepared = m.brand.clientName
    ? `<div class="prepared">${m.brand.clientLogoDataUrl ? `<img class="logo small-logo" src="${esc(m.brand.clientLogoDataUrl)}" alt="">` : ""}<span><span class="muted tiny">Prepared for</span><br><b>${esc(m.brand.clientName)}</b>${by ? `<br><span class="muted tiny">Prepared by ${esc(by)}</span>` : ""}</span></div>`
    : "";
  return `<header><div class="brandrow">${brandMark(m)}${prepared}</div>
  <div class="kicker">Creative assessment</div>
  <h1>${esc(m.title)}</h1>
  <div class="meta">${esc(m.file.summaryLine)} · ${esc(m.file.platforms)} · ${esc(m.file.objective)} · ${esc(m.file.date)}</div></header>
  <section class="top avoid">
    ${thumb}
    <div class="top-main">
      <div class="score-row">${ring(e.readiness)}<div><div class="tier">${esc(e.provisional ? `Provisional · ${e.tier}` : e.tier)}</div><div class="muted small">Creative readiness · out of 100</div></div></div>
      <h2 class="headline">${esc(m.summary.headline.headline)}</h2>
      <p class="assessment">${esc(m.summary.headline.summary)} ${esc(e.assessment)}</p>
      ${answers ? `<p class="small avoid"><b>Is it ready to test?</b> ${esc(answers.ready.headline)} <span class="muted">${esc(answers.ready.detail[0] ?? "")}</span></p>` : ""}
      ${e.evidenceNote ? `<p class="small"><b>Limited evidence.</b> <span class="muted">${esc(e.evidenceNote)}</span></p>` : ""}
      <div class="counts">${countChips(m.counts).map((c) => pill(c.text, c.tone === "fail" ? "bad" : c.text.includes("editing task") ? "warn" : "neutral")).join("")}</div>
    </div>
  </section>
  <section class="cols avoid"><div><div class="label">What&rsquo;s working</div>${list(e.strengths, "Nothing stands out yet.")}</div><div><div class="label">Priority improvements</div>${list(e.priorities, "No improvements needed.")}</div></section>
  ${
    top
      ? `<section class="impact avoid"><div class="label">Highest-impact change</div><div class="impact-title">${esc(top.title)}</div>${top.issue ? `<p>${esc(top.issue)}</p>` : ""}<p class="small muted">${[top.timestamps.length ? `Where: ${esc(timestampLabel(top.timestamps))}` : "", top.criteria.length ? `Addresses ${esc(top.criteria.length)} check${top.criteria.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</p></section>`
      : ""
  }
  ${placementsSection(m)}`;
}

// Placements, how the creative was read, and ideas to test: all from the same summary the on-screen report reads, never recomputed here.
function placementsSection(m: ReportModel): string {
  const s = m.summary;
  return s.placements.length > 1
    ? `<section class="avoid"><div class="label">Placements</div><table class="matrix"><thead><tr><th>Placement</th><th>Readiness</th><th>Technical requirements</th></tr></thead><tbody>${s.placements
        .map((p) => `<tr><td>${esc(p.label)}${p.isPrimary ? " (primary)" : ""}</td><td>${esc(p.readiness)}</td><td>${esc(p.technical.label)}${p.technical.applicable > 0 ? ` · ${esc(p.technical.verified)} of ${esc(p.technical.applicable)} verified` : ""}</td></tr>`)
        .join("")}</tbody></table><p class="small muted">Placements are scored on the same strategic criteria. How many technical requirements could be verified differs by placement, so read each score with its technical status.</p></section>`
    : "";
}

// How the creative was read, and ideas for separate versions: after the action plan, which comes first.
function contextSection(m: ReportModel): string {
  const s = m.summary;
  const ctx = s.context
    ? `<section class="avoid"><div class="label">Creative context</div><p class="small">${s.context.rows.map((r) => `<b>${esc(r.label)}:</b> ${esc(r.value)}${r.label !== "Objective" ? ` <span class="muted">(${r.how})</span>` : ""}`).join(" · ")}</p>${s.context.note ? `<p class="small muted">${esc(s.context.note)}</p>` : ""}</section>`
    : "";
  const ideas = s.testIdeas.length > 0
    ? `<section class="avoid"><div class="label">Alternative concepts to test</div><p class="small muted">Ideas for separate versions. They are not corrections and do not affect this creative&rsquo;s readiness.</p><ul class="small">${s.testIdeas.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>`
    : "";
  return ctx + ideas;
}

function recBlock(r: ReportModel["recs"][number], i: number): string {
  return `<div class="rec avoid">
  ${r.frame ? `<img class="rec-frame" src="${esc(r.frame.dataUrl)}" alt="">` : `<div class="rec-num">${String(i + 1).padStart(2, "0")}</div>`}
  <div class="rec-body">
    <div class="rec-title">${esc(r.title)}</div>
    <div class="chips">${pill(`${r.priority} priority`, r.priority === "high" ? "bad" : r.priority === "medium" ? "warn" : "neutral")}${r.timestamps.length ? pill(timestampLabel(r.timestamps), "neutral") : ""}${r.kind === "technical" ? pill("Technical requirement", "bad") : ""}</div>
    ${r.issue ? `<p><b>Issue.</b> <span class="muted">${esc(r.issue)}</span></p>` : ""}
    ${r.actions.length > 1 ? `<p><b>Recommended edits.</b></p><ol class="acts">${r.actions.map((a) => `<li>${esc(a.text)}${a.source === "standard" ? ` <span class="muted small">(standard guidance)</span>` : ""}</li>`).join("")}</ol>` : r.edit && r.edit.replace(/[.\s]+$/, "").toLowerCase() !== r.title.replace(/[.\s]+$/, "").toLowerCase() ? `<p><b>Recommended edit.</b> ${esc(r.edit)}</p>` : ""}
    ${r.benefit ? `<p><b>Why it helps.</b> <span class="muted">${esc(r.benefit)}</span></p>` : ""}
    ${r.criteria.length ? `<p class="small muted">Addresses: ${r.criteria.map((c) => esc(c)).join(", ")}</p>` : ""}
  </div></div>`;
}

function revisionPlan(m: ReportModel): string {
  if (m.recs.length === 0) return `<section><h2>Creative revision plan</h2><p class="muted">No changes recommended. This creative meets every check it was assessed against.</p></section>`;
  const quote = (ls: string[]) => ls.map((l) => `&ldquo;${esc(l)}&rdquo;`).join(" &nbsp;·&nbsp; ");
  const hook = m.hookLines.length > 0 ? `<div class="label keep">${m.file.kind === "video" ? "Opening lines" : "Headlines"} to test</div><p>${quote(m.hookLines)}</p>` : "";
  // Calls to action only when the campaign is about getting someone to act.
  const cta = m.showCta && m.ctaLines.length > 0 ? `<div class="label keep">Calls to action to test</div><p>${quote(m.ctaLines)}</p>` : "";
  return `<section>
  <h2>Creative revision plan</h2>
  <p class="muted small avoid">${m.recs.length} editing task${m.recs.length === 1 ? "" : "s"}, most important first.${m.resolvedCount > 0 ? ` ${m.resolvedCount} already resolved or dismissed.` : ""}${m.estimate ? ` Estimated readiness ${esc(m.estimate.from)} → about ${esc(m.estimate.to)} if all are completed (an estimate, not a revised score or a prediction of results).` : ""}</p>
  ${m.recs.map((r, i) => recBlock(r, i)).join("")}
  ${hook}${cta}
</section>`;
}

function bars(m: ReportModel): string {
  if (m.bars.length === 0) return "";
  return `<div class="avoid"><div class="label keep">How each part is doing</div><div class="bars">${m.bars
    .map((b) => `<div class="bar"><span class="bar-l">${esc(b.label)}</span><span class="bar-t"><span style="width:${Math.max(0, Math.min(100, b.score))}%;background:${b.score >= 70 ? P.good : P.warn}"></span></span><span class="bar-v">${esc(b.score)}<span class="muted tiny"> ${esc(b.note)}</span></span></div>`)
    .join("")}</div></div>`;
}

function matrixTable(m: ReportModel): string {
  // The placements table already gives each placement's score and technical status. This one earns its space only for what differs between
  // placements; identical rows repeated three times say nothing and used to push the report onto an extra page.
  const differing = m.matrix.filter((r) => r.differs);
  if (differing.length === 0) return `<p class="muted small avoid">Every strategic check reads the same on each placement; only the technical requirements and their verification differ, as listed above.</p>`;
  const head = differing[0].cells.map((c) => `<th>${esc(c.platform)}</th>`).join("");
  const rows = differing
    .map((r) => `<tr><td${r.differs ? ' style="font-weight:700"' : ""}>${esc(r.name)}${r.kind === "technical" ? ' <span class="muted tiny">requirement</span>' : ""}</td>${r.cells.map((c) => `<td>${pill(c.word, c.tone)}</td>`).join("")}</tr>`)
    .join("");
  return `<div><div class="label keep">Where placements differ</div><table><thead><tr><th>Assessment</th>${head}</tr></thead><tbody>${rows}</tbody></table><p class="muted tiny">Only the checks that differ between placements are shown.</p></div>`;
}

function technicalOverview(m: ReportModel): string {
  return `<div class="avoid"><div class="label keep">Technical requirements</div>${m.techByPlatform
    .map((t) => `<div class="row"><b>${esc(t.label)}</b><span class="muted">${esc(t.summary)}</span></div>`)
    .join("")}<p class="muted tiny">Checked against each platform's published requirements. Where a platform doesn't publish one, it is marked &ldquo;Unable to verify&rdquo;, not failed.</p></div>`;
}

function assessmentBreakdown(m: ReportModel): string {
  // With several placements the Placements table already gives each one's technical verification; repeating it here added a block and no information.
  const tech = m.summary.placements.length > 1 ? `<p class="muted tiny avoid">Technical requirements are checked against each platform&rsquo;s published requirements. Where a platform doesn&rsquo;t publish one, it is marked &ldquo;Unable to verify&rdquo;, not failed.</p>` : technicalOverview(m);
  return `<section><h2>Assessment breakdown</h2>${bars(m)}${matrixTable(m)}${tech}</section>`;
}

function evidence(m: ReportModel): string {
  if (!m.options.includeEvidence) return "";
  const client = m.options.reportType === "client";
  const findings = client ? m.findings.filter((f) => f.failure).slice(0, 6) : m.findings;
  const frames =
    m.file.kind === "video" && m.frames.length > 0
      ? `<div class="frames avoid">${m.frames
          .map((f) => `<figure class="frame avoid${f.flagged ? " flagged" : ""}"><img src="${esc(f.dataUrl)}" alt=""><figcaption>${esc(clock(f.t))}${f.flagged ? " · flagged" : ""}</figcaption></figure>`)
          .join("")}</div>`
      : "";
  const hero =
    m.hero && m.file.kind === "static"
      ? `<div class="hero-img"><img src="${esc(m.hero.dataUrl)}" alt="">${m.staticRegions.map((r) => `<div class="region" style="top:${r.top}%;left:${r.left}%;width:${r.width}%;height:${r.height}%;border-color:${r.failure ? P.bad : P.good}"><span style="background:${r.failure ? P.bad : P.good}">${esc(r.marker)}</span></div>`).join("")}</div>`
      : "";
  const list = findings
    .map((f) => `<div class="finding avoid">${f.frame ? `<img class="thumb-s" src="${esc(f.frame.dataUrl)}" alt="">` : ""}<div class="finding-body"><div class="finding-head"><span class="ts" style="${f.failure ? `background:${P.badBg};color:${P.bad}` : ""}">${esc(f.timestamp)}</span><b>${esc(displayName(f.criterion))}</b></div><span class="muted">${esc(f.detail)}</span></div></div>`)
    .join("");
  if (!frames && !hero && !list) return "";
  const lead = `<h2>Supporting evidence</h2>${m.file.kind === "video" ? `<p class="muted small">Sampled-frame evidence from ${esc(m.frames.length)} frames; motion between frames is not available. An outlined frame is within a second of a flagged moment below.</p>` : ""}`;
  // The heading, its disclosure and the gallery are one block, so the heading is never left alone at the foot of a page.
  return `<section><div class="avoid">${lead}${frames}${hero}</div>
  ${list ? `<div class="label keep">${client ? "Flagged moments" : "All findings"}</div><div class="${client ? "findings-grid" : ""}">${list}</div>` : ""}</section>`;
}

function notesSection(m: ReportModel): string {
  if (!m.notes) return "";
  return `<section class="card avoid"><div class="label">Strategist notes</div><p class="notes">${esc(m.notes)}</p></section>`;
}

function methodNote(m: ReportModel): string {
  return `<section class="method avoid"><div class="label">About this report</div>
  <p class="small muted">Readiness rates this creative against the criteria for the selected placements. It does not guarantee advertising performance.</p>
  <p class="small muted">Scoring method v${esc(m.file.methodologyVersion)} · objective: ${esc(m.file.objective)}. Readiness combines technical requirements (measured from the file) and strategic best practice (weighted for the campaign objective).${m.file.kind === "video" ? " Frame-based results are read from a sample of frames, not continuous video." : ""}</p>
  ${m.comparison ? `<p class="small muted">Compared with ${esc(m.comparison.peers)} other ${m.file.kind === "video" ? "videos" : "statics"} in this set: median ${esc(m.comparison.median)}${m.comparison.percentile !== null ? `, ${esc(m.comparison.percentile)}th percentile` : ""}.</p>` : ""}</section>`;
}

// ---- Technical report only ----

function platformSection(m: ReportModel, p: ReportModel["platforms"][number], index: number): string {
  const a = p.assessment;
  const tech = a.technical
    .map(
      (r) =>
        `<div class="row avoid"><div class="row-main"><b>${esc(displayName(r.name))}</b><span class="muted">${esc(r.evidence)}</span>${r.references.length ? `<span class="muted tiny">Source: ${r.references.map((x) => esc(x.label)).join(", ")}${r.verifiedOn ? ` · checked ${esc(r.verifiedOn)}` : ""}</span>` : ""}</div>${pill({ pass: "Pass", fail: "Fail", na: "Not applicable", unverified: "Unable to verify" }[r.status], r.status === "pass" ? "good" : r.status === "fail" ? "bad" : "neutral")}</div>`
    )
    .join("");
  const groups = CATEGORIES.map((category) => ({ category, items: a.strategic.filter((r) => r.category === category) }))
    .filter((g) => g.items.length > 0)
    .map(
      (g) =>
        `<div><div class="label keep">${esc(categoryLabel(g.category))}</div>${g.items
          .map((r) => `<div class="row avoid"><div class="row-main"><b>${esc(displayName(r.name))}</b><span class="muted">${esc(r.evidence)}</span><span class="muted tiny">${esc(PROVENANCE_LABEL[r.source])}</span></div>${pill(STRAT_WORD[r.status], STRAT_TONE[r.status])}</div>`)
          .join("")}</div>`
    )
    .join("");
  const { official, signal } = practicesFor(a.platform, m.file.kind === "video" ? "video" : "static");
  const pr = (items: typeof official) => items.map((x) => `<div class="row avoid"><div class="row-main"><b>${esc(x.topic)}</b><span>${esc(x.advice)}</span>${x.source ? `<span class="muted tiny">${esc(x.source.label)}</span>` : ""}</div></div>`).join("");
  return `<section class="${index > 0 ? "newpage" : ""}">
  <h2>${esc(p.label)} <span class="score">${esc(p.readiness)}</span></h2>
  <h3>Technical requirements</h3>${tech}
  <h3>Strategic best practices</h3>${groups}
  <h3>Platform guidance</h3>
  <div class="label keep">From the platform · read ${esc(PRACTICES_READ_ON)}</div>
  ${official.length ? pr(official) : `<p class="muted small">No creative guidance was published or readable for this placement.</p>`}
  <div class="label keep">Further guidance · advice, not a platform rule</div>${pr(signal)}
</section>`;
}

function fullMethodology(m: ReportModel): string {
  const w = OBJECTIVE_WEIGHTS[m.objectiveId as Objective] ?? OBJECTIVE_WEIGHTS.general;
  return `<section class="avoid"><h2>Methodology</h2>
  <p class="small">Scoring method v${esc(m.file.methodologyVersion)}. Readiness = 75% strategic best practice (weighted for the objective) + 25% technical requirements met. Technical requirements are objective and can only fail against a requirement confirmed on an official platform page. Strategic results are judgement: Strong, Opportunity or Weak.</p>
  <div class="label keep">Objective weights · ${esc(m.file.objective)}</div>
  <p class="small">${CATEGORIES.map((c) => `${esc(categoryLabel(c))} ×${w[c]}`).join(" · ")}</p>
  <div class="label keep">Where results come from</div>
  <p class="small muted">Measured from the file (dimensions, length, audio start, cuts counted by scene detection) · Read from sampled frames · AI judgement · Published platform requirement · Best-practice guideline.</p>
  ${m.sources.length ? `<div class="label keep">Sources · read ${esc(m.specsVerifiedOn)}</div><p class="small muted">${m.sources.map((s) => esc(s.label)).join("; ")}</p>` : ""}
</section>`;
}

// ---------------------------------------------------------------------
// Page rule and document
// ---------------------------------------------------------------------

function cssString(value: string): string {
   
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ");
  return `"${cleaned.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/</g, "\\3C ")}"`;
}
const truncate = (v: string, max: number) => (v.length > max ? `${v.slice(0, max - 1)}…` : v);

function pageRule(m: ReportModel): string {
  const left = m.brand.mode === "signal" ? "Signal" : m.brand.displayName;
  const footer = [m.brand.footer, m.brand.contact].filter(Boolean).join("  ·  ");
  const box = `font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 8px; color: ${P.muted};`;
  return `@page {
    size: A4;
    margin: 18mm 16mm 17mm 16mm;
    background: ${P.bg};
    @top-left { content: ${cssString(left.toUpperCase())}; ${box} font-weight: 700; letter-spacing: 0.12em; vertical-align: bottom; padding-bottom: 5mm; }
    @top-right { content: ${cssString(truncate(m.title, 70))}; ${box} vertical-align: bottom; padding-bottom: 5mm; }
    @bottom-left { content: ${cssString(footer)}; ${box} vertical-align: top; padding-top: 5mm; }
    @bottom-right { content: "Page " counter(page) " of " counter(pages); ${box} vertical-align: top; padding-top: 5mm; }
  }
  @page :first { @top-left { content: ""; } @top-right { content: ""; } }`;
}

export function renderReportHtml(m: ReportModel): string {
  neutral = !m.brand.showSignal;
  P = m.options.theme === "dark" ? DARK : LIGHT;
  ACCENT = m.brand.accent;
  try {
    return render(m);
  } finally {
    neutral = false;
  }
}

function render(m: ReportModel): string {
  // As text the accent must contrast with the page, otherwise graphite is used.
  const accentText = contrast(ACCENT, P.bg) >= 3 ? ACCENT : P.ink;
  const technical = m.options.reportType === "technical";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(documentTitle({ clientName: m.brand.clientName, creativeName: m.title, agencyName: m.brand.displayName || null, showSignal: m.brand.showSignal, kind: m.options.reportType }))}</title>
<style>
  ${pageRule(m)}
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { color: ${P.ink}; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 27px; letter-spacing: -0.02em; margin: 4px 0 4px; line-height: 1.15; overflow-wrap: anywhere; }
  h2 { font-size: 16px; letter-spacing: -0.01em; margin: 18px 0 8px; padding-top: 10px; border-top: 3px solid ${ACCENT}; break-after: avoid; page-break-after: avoid; display: flex; align-items: baseline; gap: 10px; }
  h3 { font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase; color: ${accentText}; margin: 18px 0 4px; break-after: avoid; page-break-after: avoid; }
  h2 + p, h3 + p { break-after: avoid; page-break-after: avoid; }
  p { margin: 5px 0; overflow-wrap: anywhere; orphans: 3; widows: 3; }
  b { font-weight: 700; }
  .muted { color: ${P.muted}; } .small { font-size: 10.5px; } .tiny { font-size: 9px; }
  .label { font-size: 9px; letter-spacing: 0.14em; text-transform: uppercase; color: ${P.muted}; margin: 0 0 6px; font-weight: 700; }
  .label.keep { break-after: avoid; page-break-after: avoid; margin-top: 14px; }
  .kicker { font-size: 9px; letter-spacing: 0.16em; text-transform: uppercase; color: ${P.muted}; margin-top: 16px; font-weight: 700; }
  .avoid { break-inside: avoid; page-break-inside: avoid; }
  .newpage { break-before: page; page-break-before: always; }
  .brandrow { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 34px; padding-bottom: 10px; border-bottom: 1px solid ${P.hairline}; }
  .logo { max-height: 34px; max-width: 190px; object-fit: contain; display: block; } .small-logo { max-height: 24px; max-width: 110px; }
  .wordmark { font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; font-size: 16px; }
  .prepared { display: flex; align-items: center; gap: 10px; text-align: right; }
  .meta { color: ${P.muted}; font-size: 10.5px; }
  .chips, .counts { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
  .pill { display: inline-block; padding: 2px 9px; border-radius: 999px; font-size: 9px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }
  .top { display: flex; gap: 20px; align-items: flex-start; margin: 16px 0 14px; }
  .thumb { flex: none; border-radius: 8px; overflow: hidden; background: ${P.neutralBg}; border: 1px solid ${P.hairline}; }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .top-main { flex: 1; min-width: 0; }
  .score-row { display: flex; gap: 14px; align-items: center; }
  .tier { font-size: 17px; font-weight: 700; line-height: 1.2; }
  .assessment { font-size: 12.5px; margin-top: 10px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; margin: 12px 0; }
  .li { display: flex; flex-direction: column; gap: 1px; margin-bottom: 8px; }
  .impact { background: ${P.card}; border: 1px solid ${P.cardBorder}; border-left: 5px solid ${ACCENT}; border-radius: 8px; padding: 12px 16px; margin: 14px 0 8px; }
  .impact-title { font-size: 15px; font-weight: 700; line-height: 1.3; margin-bottom: 2px; }
  .disclaimer { margin-top: 10px; }
  .card { background: ${P.card}; border: 1px solid ${P.cardBorder}; border-radius: 10px; padding: 12px 16px; margin: 14px 0; }
  .rec { display: flex; gap: 14px; padding: 9px 0; border-top: 1px solid ${P.hairline}; }
  .rec-frame { width: 20mm; height: auto; border-radius: 6px; align-self: flex-start; flex: none; border: 1px solid ${P.hairline}; }
  .rec-num { flex: none; width: 20mm; font-size: 22px; font-weight: 800; color: ${P.muted}; letter-spacing: -0.02em; }
  .rec-body { min-width: 0; flex: 1; }
  .rec-title { font-size: 13px; font-weight: 700; line-height: 1.3; }
  .acts { margin: 2px 0 4px; padding-left: 18px; font-size: 11px; line-height: 1.4; }
  .acts li { margin: 1px 0; }
  .bars { display: grid; grid-template-columns: 1fr 1fr; gap: 0 22px; }
  .bar { display: flex; align-items: center; gap: 10px; margin: 5px 0; }
  .bar-l { width: 27mm; font-weight: 600; flex: none; } .bar-t { flex: 1; height: 7px; border-radius: 4px; background: ${P.track}; overflow: hidden; display: block; }
  .bar-t span { display: block; height: 100%; border-radius: 4px; } .bar-v { width: 19mm; text-align: right; flex: none; font-variant-numeric: tabular-nums; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th { text-align: left; color: ${P.muted}; font-weight: 600; padding: 5px 8px 5px 0; font-size: 9px; letter-spacing: 0.08em; text-transform: uppercase; }
  td { padding: 6px 8px 6px 0; border-top: 1px solid ${P.hairline}; vertical-align: top; }
  thead { display: table-header-group; } tr { break-inside: avoid; page-break-inside: avoid; }
  .score { font-size: 12px; color: ${P.muted}; font-weight: 600; }
  .row { display: flex; justify-content: space-between; gap: 14px; padding: 8px 0; border-top: 1px solid ${P.hairline}; align-items: flex-start; }
  .row-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .frames { display: grid; grid-template-columns: repeat(${(m.cover?.ratio ?? 0.56) < 0.9 ? Math.min(12, Math.max(6, m.frames.length)) : 6}, 1fr); gap: 6px; margin: 8px 0; padding: 3px; }
  .findings-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 20px; }
  .frame { margin: 0; } .frame img { width: 100%; height: auto; border-radius: 5px; display: block; border: 1px solid ${P.hairline}; box-sizing: border-box; }
  .frame.flagged img { border: 2px solid ${P.warn}; }
  .frame.flagged figcaption { color: ${P.ink}; font-weight: 700; }
  .headline { font-size: 17px; line-height: 1.25; letter-spacing: -0.01em; margin: 10px 0 4px; padding: 0; border: 0; display: block; break-after: avoid; }
  .frame figcaption { font-size: 8px; line-height: 1.2; color: ${P.muted}; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .hero-img { position: relative; display: inline-block; max-width: 100%; margin: 8px 0; }
  .hero-img img { max-height: 380px; max-width: 100%; border-radius: 8px; display: block; }
  .region { position: absolute; border: 2px solid; border-radius: 3px; }
  .region span { position: absolute; top: -9px; left: -9px; width: 18px; height: 18px; border-radius: 50%; color: #fff; font-size: 10px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
  .finding { display: flex; gap: 10px; padding: 7px 0; border-top: 1px solid ${P.hairline}; }
  .thumb-s { width: 13mm; height: auto; border-radius: 4px; flex: none; align-self: flex-start; }
  .finding-body { display: flex; flex-direction: column; gap: 3px; min-width: 0; } .finding-head { display: flex; gap: 8px; align-items: center; }
  .ts { font-size: 8.5px; padding: 1px 6px; border-radius: 4px; background: ${P.neutralBg}; font-variant-numeric: tabular-nums; font-weight: 700; }
  .notes { white-space: pre-wrap; font-size: 11.5px; }
  .method { margin-top: 20px; padding-top: 10px; border-top: 1px solid ${P.hairline}; }
</style></head>
<body>
  ${cover(m)}
  ${revisionPlan(m)}
  ${contextSection(m)}
  ${notesSection(m)}
  ${assessmentBreakdown(m)}
  ${evidence(m)}
  ${technical ? m.platforms.map((p, i) => platformSection(m, p, i)).join("") : ""}
  ${technical ? fullMethodology(m) : methodNote(m)}
</body></html>`;
}
