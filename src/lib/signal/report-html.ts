import { CATEGORIES, PROVENANCE_LABEL, STRATEGIC_LABEL, TECHNICAL_LABEL, type StrategicStatus, type TechnicalStatus } from "@/app/signal/methodology";
import { unbrand } from "@/app/signal/report-branding";
import { PRACTICES_READ_ON, practicesFor } from "@/app/signal/practices";
import type { ReportModel } from "./report-data";

// The PDF's markup. A4, dark, one self-contained document (inline SVG and CSS,
// system fonts, images as data: URLs) so the headless browser fetches nothing.
// Pagination is handled in CSS: nothing that belongs together is split across
// a page (a finding, a result row, a heading and its first row), and the page
// header, footer and numbers come from the header/footer templates below,
// which Chromium repeats on every page.
//
// Every string that came from the database or the model is escaped, and the
// accent is only ever a validated #rrggbb.

// Set for the duration of one render: white-label output rewrites the
// "Signal's guideline" wording (see unbrand).
let neutral = false;
const esc = (s: string | number): string =>
  (neutral ? unbrand(String(s)) : String(s)).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const COLOURS = {
  bg: "#050506",
  surface: "#0b0b0e",
  card: "#101014",
  ink: "#f0f0f2",
  muted: "#9ca0aa",
  hairline: "rgba(255,255,255,0.14)",
  good: "#6db4ff",
  goodBg: "rgba(41,151,255,0.14)",
  goodBorder: "rgba(41,151,255,0.40)",
  warn: "#ffb84d",
  warnBg: "rgba(255,159,10,0.14)",
  warnBorder: "rgba(255,159,10,0.40)",
  bad: "#ff8a80",
  badBg: "rgba(255,69,58,0.14)",
  badBorder: "rgba(255,69,58,0.40)",
  neutralBg: "rgba(255,255,255,0.06)",
  neutralBorder: "rgba(255,255,255,0.18)",
};

type Tone = "good" | "warn" | "bad" | "neutral";

const TECH_TONE: Record<TechnicalStatus, Tone> = { pass: "good", fail: "bad", na: "neutral", unverified: "neutral" };
const STRAT_TONE: Record<StrategicStatus, Tone> = { strong: "good", opportunity: "warn", weak: "bad", na: "neutral", unverified: "neutral" };

function pill(label: string, tone: Tone): string {
  const [fg, bg, border] =
    tone === "good" ? [COLOURS.good, COLOURS.goodBg, COLOURS.goodBorder]
    : tone === "warn" ? [COLOURS.warn, COLOURS.warnBg, COLOURS.warnBorder]
    : tone === "bad" ? [COLOURS.bad, COLOURS.badBg, COLOURS.badBorder]
    : [COLOURS.muted, COLOURS.neutralBg, COLOURS.neutralBorder];
  return `<span class="pill" style="color:${fg};background:${bg};border-color:${border}">${esc(label)}</span>`;
}

function brandMark(m: ReportModel): string {
  const b = m.brand;
  if (b.logoDataUrl) return `<img class="logo" src="${esc(b.logoDataUrl)}" alt="${esc(b.displayName)}">`;
  // Signal's own mark is its name. A white-label report with no logo and no
  // name shows nothing rather than borrowing Signal's.
  if (b.mode === "signal") return `<span class="wordmark">Signal</span>`;
  return b.displayName ? `<span class="wordmark">${esc(b.displayName)}</span>` : "";
}

function ring(score: number): string {
  const R = 46;
  const C = 2 * Math.PI * R;
  const arc = (Math.max(0, Math.min(100, score)) / 100) * C;
  return `<svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="${R}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="10"/><circle cx="56" cy="56" r="${R}" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 56 56)"/><text x="56" y="62" text-anchor="middle" font-size="34" font-weight="800" fill="${COLOURS.ink}" font-family="'Helvetica Neue',Helvetica,Arial,sans-serif" letter-spacing="-1.5">${esc(score)}</text></svg>`;
}

function list(items: { name: string; detail: string }[], empty: string): string {
  if (items.length === 0) return `<p class="muted">${esc(empty)}</p>`;
  return items.map((i) => `<div class="li avoid"><b>${esc(i.name)}</b><span class="muted">${esc(i.detail)}</span></div>`).join("");
}

function summary(m: ReportModel): string {
  const e = m.exec;
  return `<section class="card summary avoid">
  <div class="label">Executive summary</div>
  <div class="hero">
    <div class="ring">${ring(e.readiness)}</div>
    <div class="hero-text">
      <div class="tier">${esc(e.tier)}</div>
      <div class="muted small">Readiness · out of 100</div>
      <p class="assessment">${esc(e.assessment)}</p>
    </div>
  </div>
  <div class="cols">
    <div><div class="label">What&rsquo;s working</div>${list(e.strengths, "Nothing stands out yet.")}</div>
    <div><div class="label">Priority improvements</div>${list(e.priorities, "No improvements needed.")}</div>
    <div><div class="label">Highest-impact change</div><p class="impact">${esc(e.highestImpact)}</p></div>
  </div>
  <div class="counts">
    ${pill(`${e.criticalIssues} critical issue${e.criticalIssues === 1 ? "" : "s"}`, e.criticalIssues > 0 ? "bad" : "good")}
    ${pill(`${e.opportunities} opportunit${e.opportunities === 1 ? "y" : "ies"}`, "warn")}
    ${e.unverified > 0 ? pill(`${e.unverified} unable to verify`, "neutral") : ""}
  </div>
</section>`;
}

function evidence(m: ReportModel): string {
  if (m.file.kind === "video" && m.frames.length > 0) {
    return `<section class="evidence">
  <h2>Frames analysed</h2>
  <p class="muted small">The sampled frames the analysis is based on. Frames outlined in red are where something was flagged.</p>
  <div class="frames">${m.frames
    .map(
      (f) =>
        `<figure class="frame avoid"><img src="${esc(f.dataUrl)}" alt="Frame at ${esc(f.t)}s" style="${f.flagged ? `outline:2px solid ${COLOURS.bad};` : ""}"><figcaption style="${f.flagged ? `color:${COLOURS.bad}` : ""}">${esc(formatT(f.t))}</figcaption></figure>`
    )
    .join("")}</div>
</section>`;
  }
  if (m.hero) {
    const boxes = m.staticRegions
      .map(
        (r) =>
          `<div class="region" style="top:${r.top}%;left:${r.left}%;width:${r.width}%;height:${r.height}%;border-color:${r.failure ? COLOURS.bad : COLOURS.good}"><span style="background:${r.failure ? COLOURS.bad : COLOURS.good}">${esc(r.marker)}</span></div>`
      )
      .join("");
    return `<section class="evidence avoid"><h2>The creative</h2><div class="hero-img"><img src="${esc(m.hero.dataUrl)}" alt="">${boxes}</div></section>`;
  }
  return "";
}

function formatT(t: number): string {
  const whole = Math.round(t);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function topFix(m: ReportModel): string {
  const t = m.topFix;
  if (!t.title) return "";
  return `<section class="card topfix avoid">
  <div class="label">Top fix${t.priority ? ` · ${esc(t.priority)} priority` : ""}</div>
  <div class="fix-title">${esc(t.title)}</div>
  <p>${esc(t.body)}</p>
  ${t.timestamps.length > 0 ? `<p class="small"><b>Where:</b> ${esc(t.timestamps.join(", "))}</p>` : ""}
  ${t.benefit ? `<p class="small"><b>Why it helps:</b> ${esc(t.benefit)}</p>` : ""}
  ${t.criteria.length > 0 ? `<div class="chips">${t.criteria.map((c) => pill(c, "neutral")).join("")}</div>` : ""}
  ${
    m.fixChanges.length > 0
      ? `<div class="label" style="margin-top:12px">Edits to make</div>${m.fixChanges.map((c) => `<div class="li avoid"><b>${esc(c.target)}</b><span class="muted">${esc(c.instruction)}</span></div>`).join("")}`
      : ""
  }
  ${m.hookLines.length > 0 ? `<div class="label" style="margin-top:12px">Opening lines to test</div><p class="small">${m.hookLines.map((l) => `&ldquo;${esc(l)}&rdquo;`).join(" &nbsp;·&nbsp; ")}</p>` : ""}
  ${m.ctaLines.length > 0 ? `<div class="label" style="margin-top:8px">Calls to action to test</div><p class="small">${m.ctaLines.map((l) => `&ldquo;${esc(l)}&rdquo;`).join(" &nbsp;·&nbsp; ")}</p>` : ""}
</section>`;
}

function overview(m: ReportModel): string {
  if (m.platforms.length < 2) return "";
  const rows = m.platforms
    .map((p) => {
      const a = p.assessment;
      const fails = a.technical.filter((t) => t.status === "fail").length;
      const verified = a.technical.filter((t) => t.status === "pass" || t.status === "fail").length;
      const critical = fails + a.strategic.filter((r) => r.status === "weak").length;
      const opps = a.strategic.filter((r) => r.status === "opportunity").length;
      return `<tr class="avoid"><td><b>${esc(p.label)}</b></td><td>${esc(p.readiness)}</td><td>${verified === 0 ? "Unable to verify" : fails === 0 ? "All met" : `${fails} not met`}</td><td>${esc(critical)}</td><td>${esc(opps)}</td></tr>`;
    })
    .join("");
  return `<section class="avoid"><h2>Placements at a glance</h2><table><thead><tr><th>Placement</th><th>Readiness</th><th>Technical</th><th>Critical</th><th>Opportunities</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

function practicesBlock(platform: Parameters<typeof practicesFor>[0], kind: "video" | "static"): string {
  const { official, signal } = practicesFor(platform, kind);
  const rows = (items: typeof official) =>
    items
      .map((x) => `<div class="row avoid"><div class="row-main"><b>${esc(x.topic)}</b><span>${esc(x.advice)}</span>${x.source ? `<span class="muted tiny">${esc(x.source.label)}</span>` : ""}</div></div>`)
      .join("");
  return `<h3>Best practices</h3>
  <div class="label keep">From the platform · read ${esc(PRACTICES_READ_ON)}</div>
  ${official.length > 0 ? rows(official) : `<p class="muted small">No creative guidance was published or readable for this placement.</p>`}
  <div class="label keep">Further guidance · advice, not a platform rule</div>
  ${rows(signal)}`;
}

function platformSection(p: ReportModel["platforms"][number], index: number, kind: "video" | "static"): string {
  const a = p.assessment;
  const tech = a.technical
    .map(
      (r) =>
        `<div class="row avoid"><div class="row-main"><b>${esc(r.name)}</b><span class="muted">${esc(r.evidence)}</span>${
          r.references.length > 0 ? `<span class="muted tiny">Source: ${r.references.map((x) => esc(x.label)).join(", ")}${r.verifiedOn ? ` · checked ${esc(r.verifiedOn)}` : ""}</span>` : ""
        }</div>${pill(TECHNICAL_LABEL[r.status], TECH_TONE[r.status])}</div>`
    )
    .join("");
  const groups = CATEGORIES.map((category) => ({ category, items: a.strategic.filter((r) => r.category === category) }))
    .filter((g) => g.items.length > 0)
    .map(
      (g) =>
        `<div class="group"><div class="label keep">${esc(g.category)}</div>${g.items
          .map(
            (r) =>
              `<div class="row avoid"><div class="row-main"><b>${esc(r.name)}</b><span class="muted">${esc(r.evidence)}</span><span class="muted tiny">${esc(PROVENANCE_LABEL[r.source])}</span></div>${pill(STRATEGIC_LABEL[r.status], STRAT_TONE[r.status])}</div>`
          )
          .join("")}</div>`
    )
    .join("");
  return `<section class="platform${index > 0 ? " newpage" : ""}">
  <h2>${esc(p.label)} <span class="score">${esc(p.readiness)}</span></h2>
  <h3>Technical requirements</h3>
  <p class="muted small">Measured from the file and checked against the platform&rsquo;s published requirements. Facts, not advice.</p>
  ${tech}
  <h3>Strategic best practices</h3>
  <p class="muted small">Judgement against what tends to work, not rules. Each result says where it came from.</p>
  ${groups}
  ${practicesBlock(p.assessment.platform, kind)}
</section>`;
}

function findingsSection(m: ReportModel): string {
  if (m.findings.length === 0) return "";
  return `<section class="newpage-soft"><h2>Findings</h2>${m.findings
    .map(
      (f) =>
        `<div class="finding avoid">${
          f.frame ? `<img class="thumb" src="${esc(f.frame.dataUrl)}" alt="">` : ""
        }<div class="finding-body"><div class="finding-head"><span class="ts" style="${f.failure ? `background:${COLOURS.bad};color:#1a0504` : ""}">${esc(f.timestamp)}</span><b>${esc(f.criterion)}</b></div><span class="muted">${esc(f.detail)}</span></div></div>`
    )
    .join("")}</section>`;
}

function notesSection(m: ReportModel): string {
  if (!m.notes) return "";
  return `<section class="card avoid"><div class="label">Strategist notes</div><p class="notes">${esc(m.notes)}</p></section>`;
}

function methodSection(m: ReportModel): string {
  const compare = m.comparison
    ? `<p class="small muted">Compared with ${esc(m.comparison.peers)} other ${m.file.kind === "video" ? "videos" : "statics"} in this set: median ${esc(m.comparison.median)}${m.comparison.percentile !== null ? `, ${esc(m.comparison.percentile)}th percentile` : ""}.</p>`
    : "";
  return `<section class="method avoid">
  <div class="label">About this report</div>
  <p class="small muted">Scoring method v${esc(m.file.methodologyVersion)} · objective: ${esc(m.file.objective)}. Readiness combines technical requirements (measured from the file) and strategic best practice (weighted for the campaign objective). Frame-based results are read from a sample of frames, not continuous video.</p>
  ${compare}
  ${
    m.sources.length > 0
      ? `<p class="small muted">Technical requirements were checked against ${m.sources.map((s) => esc(s.label)).join("; ")} (read ${esc(m.specsVerifiedOn)}). Where a platform does not publish a requirement, the result is marked &ldquo;Unable to verify&rdquo; rather than failed.</p>`
      : `<p class="small muted">No platform in this report publishes requirements Signal could confirm, so technical checks are marked &ldquo;Unable to verify&rdquo;.</p>`
  }
</section>`;
}

// A string for a CSS `content:` value. Quotes and backslashes are escaped, line
// breaks and control characters become spaces, and "<" is escaped so nothing
// can close the <style> element it sits in.
function cssString(value: string): string {
   
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ");
  return `"${cleaned.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/</g, "\\3C ")}"`;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

// The page itself: A4, a dark full-bleed background (an @page background
// covers the margins too), and a running header, footer and page numbers drawn
// by the browser's page margin boxes on every page. The first page has its own
// brand row, so the running header starts on page 2.
function pageRule(m: ReportModel): string {
  const left = m.brand.mode === "signal" ? "Signal" : m.brand.displayName;
  const footer = [m.brand.footer, m.brand.contact].filter(Boolean).join("  ·  ");
  const box = `font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 8px; color: ${COLOURS.muted};`;
  return `@page {
    size: A4;
    margin: 20mm 16mm 18mm 16mm;
    background: ${COLOURS.bg};
    @top-left { content: ${cssString(left.toUpperCase())}; ${box} font-weight: 700; letter-spacing: 0.12em; vertical-align: bottom; padding-bottom: 6mm; }
    @top-right { content: ${cssString(truncate(m.file.name, 70))}; ${box} vertical-align: bottom; padding-bottom: 6mm; }
    @bottom-left { content: ${cssString(footer)}; ${box} vertical-align: top; padding-top: 6mm; }
    @bottom-right { content: "Page " counter(page) " of " counter(pages); ${box} vertical-align: top; padding-top: 6mm; }
  }
  @page :first { @top-left { content: ""; } @top-right { content: ""; } }`;
}

export function renderReportHtml(m: ReportModel): string {
  neutral = !m.brand.showSignal;
  try {
    return renderInner(m);
  } finally {
    neutral = false;
  }
}

function renderInner(m: ReportModel): string {
  const b = m.brand;
  const client = m.brand.clientName
    ? `<div class="prepared">${b.clientLogoDataUrl ? `<img class="logo small-logo" src="${esc(b.clientLogoDataUrl)}" alt="">` : ""}<span><span class="muted tiny">Prepared for</span><br><b>${esc(m.brand.clientName)}</b></span></div>`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(m.file.name)}</title>
<style>
${pageRule(m)}
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { --accent: ${esc(b.accent)}; color: ${COLOURS.ink}; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11.5px; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 26px; letter-spacing: -0.02em; margin: 14px 0 4px; line-height: 1.15; overflow-wrap: anywhere; }
  h2 { font-size: 15px; letter-spacing: -0.01em; margin: 22px 0 8px; break-after: avoid; page-break-after: avoid; display: flex; align-items: baseline; gap: 10px; }
  h3 { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--accent); margin: 18px 0 4px; break-after: avoid; page-break-after: avoid; }
  p { margin: 6px 0; overflow-wrap: anywhere; }
  h2 + p, h3 + p { break-after: avoid; page-break-after: avoid; }
  b { font-weight: 700; }
  .muted { color: ${COLOURS.muted}; }
  .small { font-size: 10.5px; }
  .tiny { font-size: 9.5px; }
  .label { font-size: 9.5px; letter-spacing: 0.14em; text-transform: uppercase; color: ${COLOURS.muted}; margin-bottom: 6px; font-weight: 700; }
  .label.keep { break-after: avoid; page-break-after: avoid; margin-top: 12px; }
  .avoid { break-inside: avoid; page-break-inside: avoid; }
  .newpage { break-before: page; page-break-before: always; }
  .brandrow { display: flex; justify-content: space-between; align-items: center; gap: 16px; min-height: 36px; }
  .logo { max-height: 36px; max-width: 200px; object-fit: contain; display: block; }
  .small-logo { max-height: 26px; max-width: 120px; }
  .wordmark { font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; font-size: 17px; }
  .prepared { display: flex; align-items: center; gap: 10px; text-align: right; }
  .meta { color: ${COLOURS.muted}; font-size: 11px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
  .pill { display: inline-block; padding: 3px 10px; border-radius: 999px; border: 1px solid; font-size: 9.5px; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; white-space: nowrap; }
  .card { background: ${COLOURS.card}; border: 1px solid ${COLOURS.hairline}; border-radius: 14px; padding: 16px 18px; margin: 14px 0; }
  .hero { display: flex; gap: 18px; align-items: center; margin-bottom: 14px; }
  .ring { flex: none; width: 112px; height: 112px; }
  .tier { font-size: 18px; font-weight: 700; }
  .assessment { font-size: 12.5px; margin-top: 8px; }
  .cols { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; }
  .li { display: flex; flex-direction: column; gap: 1px; margin-bottom: 8px; }
  .impact { font-size: 13px; font-weight: 700; margin: 0; }
  .counts { margin-top: 12px; display: flex; gap: 6px; flex-wrap: wrap; }
  .frames { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
  .frame { margin: 0; }
  .frame img { width: 100%; height: auto; border-radius: 6px; display: block; }
  .frame figcaption { font-size: 9px; color: ${COLOURS.muted}; margin-top: 3px; font-variant-numeric: tabular-nums; }
  .hero-img { position: relative; display: inline-block; max-width: 100%; }
  .hero-img img { max-height: 420px; max-width: 100%; border-radius: 10px; display: block; }
  .region { position: absolute; border: 2px solid; border-radius: 4px; }
  .region span { position: absolute; top: -9px; left: -9px; width: 18px; height: 18px; border-radius: 50%; color: #050506; font-size: 10px; font-weight: 800; display: flex; align-items: center; justify-content: center; }
  .fix-title { font-size: 16px; font-weight: 700; line-height: 1.3; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; color: ${COLOURS.muted}; font-weight: 600; padding: 6px 8px 6px 0; font-size: 9.5px; letter-spacing: 0.08em; text-transform: uppercase; }
  td { padding: 8px 8px 8px 0; border-top: 1px solid ${COLOURS.hairline}; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  .score { font-size: 12px; color: ${COLOURS.muted}; font-weight: 600; }
  .row { display: flex; justify-content: space-between; gap: 14px; padding: 9px 0; border-top: 1px solid ${COLOURS.hairline}; align-items: flex-start; }
  .row-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
  .finding { display: flex; gap: 12px; padding: 10px 0; border-top: 1px solid ${COLOURS.hairline}; }
  .finding .thumb { width: 54px; height: auto; border-radius: 5px; flex: none; align-self: flex-start; }
  .finding-body { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .finding-head { display: flex; gap: 8px; align-items: center; }
  .ts { font-size: 9px; padding: 2px 6px; border-radius: 5px; background: rgba(255,255,255,0.10); font-variant-numeric: tabular-nums; font-weight: 700; }
  .notes { white-space: pre-wrap; font-size: 12px; }
  .method { margin-top: 24px; padding-top: 12px; border-top: 1px solid ${COLOURS.hairline}; }
</style></head>
<body>
  <div class="brandrow">${brandMark(m)}${client}</div>
  <h1>${esc(m.file.name)}</h1>
  <div class="meta">${esc(m.file.summaryLine)} · ${esc(m.file.platforms)} · ${esc(m.file.date)}</div>
  <div class="chips">${pill(m.file.objective, "neutral")}${pill(`Method v${m.file.methodologyVersion}`, "neutral")}</div>
  ${summary(m)}
  ${topFix(m)}
  ${evidence(m)}
  ${notesSection(m)}
  ${overview(m)}
  ${m.platforms.map((p, i) => platformSection(p, i, m.file.kind)).join("")}
  ${findingsSection(m)}
  ${methodSection(m)}
</body></html>`;
}
