import { toCsv } from "@/lib/integrations/csv";
import type { ResolvedBrand } from "@/app/signal/report-branding";

// A round of creative as a ranked summary: what to run, what to fix, in one
// table. Pure functions — the route does the fetching — so the ranking and the
// output can be tested without a database.

export type RoundRow = {
  // Null for an analysis without a readiness score (lib/signal/completeness.ts): listed after the ranked ones, never ranked.
  rank: number | null;
  filename: string;
  clientName: string | null;
  campaign: string | null;
  format: "video" | "static" | "carousel";
  platforms: string;
  score: number | null;
  pass: number;
  partial: number;
  fail: number;
  topFix: string;
  uploaded: string;
};

export type UnrankedRow = Omit<RoundRow, "rank">;

// Ranked within each format (videos first), best first. A video's score, a
// static's score and a carousel's score come from different checklists, so they are never put in one
// ranking. Equal scores share a rank, and the next rank skips accordingly
// (1, 2, 2, 4), the way a leaderboard does.
export function rankRound(rows: UnrankedRow[]): RoundRow[] {
  const ranked: RoundRow[] = [];
  for (const format of ["video", "static", "carousel"] as const) {
    const group = rows.filter((r): r is UnrankedRow & { score: number } => r.format === format && r.score !== null).sort((a, b) => b.score - a.score || a.filename.localeCompare(b.filename));
    group.forEach((row, i) => {
      const rank = i > 0 && group[i - 1].score === row.score ? ranked[ranked.length - 1].rank : i + 1;
      ranked.push({ ...row, rank });
    });
    for (const row of rows.filter((r) => r.format === format && r.score === null).sort((a, b) => a.filename.localeCompare(b.filename))) ranked.push({ ...row, rank: null });
  }
  return ranked;
}

export function roundCsv(rows: RoundRow[]): string {
  return toCsv(
    ["Rank in format", "Asset", "Client", "Campaign", "Format", "Placements", "Readiness", "Strong", "Opportunity", "Weak", "Biggest fix", "Analysed"],
    rows.map((r) => [r.rank ?? "", r.filename, r.clientName, r.campaign, r.format, r.platforms, r.score ?? "Analysis incomplete", r.pass, r.partial, r.fail, r.topFix, r.uploaded])
  );
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function scoreColour(score: number): string {
  return score >= 75 ? "#1f9d55" : score >= 50 ? "#c98a00" : "#d64545";
}

function section(title: string, rows: RoundRow[]): string {
  if (rows.length === 0) return "";
  const body = rows
    .map(
      (r) => `<tr>
  <td style="padding:12px 8px;border-top:1px solid #e4e1d9;font-weight:700;color:#77746d;width:36px;">${r.rank ?? "—"}</td>
  <td style="padding:12px 8px;border-top:1px solid #e4e1d9;"><div style="font-weight:700;font-size:13px;">${esc(r.filename)}</div><div style="font-size:11px;color:#77746d;margin-top:2px;">${esc([r.clientName, r.campaign, r.platforms].filter(Boolean).join(" · "))}</div></td>
  <td style="padding:12px 8px;border-top:1px solid #e4e1d9;width:130px;">${r.score === null ? `<div style="font-weight:600;font-size:13px;">Analysis incomplete</div>` : `<div style="font-weight:800;font-size:18px;">${r.score}</div><div style="height:5px;border-radius:3px;background:#ece9e1;margin-top:4px;"><div style="height:5px;border-radius:3px;width:${Math.max(0, Math.min(100, r.score))}%;background:${scoreColour(r.score)};"></div></div>`}</td>
  <td style="padding:12px 8px;border-top:1px solid #e4e1d9;font-size:12px;white-space:nowrap;color:#46443f;width:110px;">${r.pass} strong · ${r.partial} opportunity · ${r.fail} weak</td>
  <td style="padding:12px 8px;border-top:1px solid #e4e1d9;font-size:12px;color:#2b2a27;line-height:1.4;">${esc(r.topFix || "—")}</td>
</tr>`
    )
    .join("");
  return `<h2 style="margin:28px 0 4px;font-size:13px;letter-spacing:0.1em;text-transform:uppercase;color:#77746d;">${esc(title)}</h2>
<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="text-align:left;font-size:10px;letter-spacing:0.08em;text-transform:uppercase;color:#77746d;"><th style="padding:6px 8px;">#</th><th style="padding:6px 8px;">Asset</th><th style="padding:6px 8px;">Readiness</th><th style="padding:6px 8px;">Checks</th><th style="padding:6px 8px;">Biggest fix</th></tr></thead><tbody>${body}</tbody></table>`;
}

export function roundHtml(args: { rows: RoundRow[]; brand: ResolvedBrand | undefined; title: string; generatedOn: string }): string {
  const { rows, brand, title, generatedOn } = args;
  const videos = rows.filter((r) => r.format === "video");
  const statics = rows.filter((r) => r.format === "static");
  const carousels = rows.filter((r) => r.format === "carousel");
  const agency = brand?.mode === "white_label" ? brand.displayName : brand?.displayName || "Signal";
  const left = brand?.logoDataUrl
    ? `<img src="${brand.logoDataUrl}" alt="${esc(agency)}" style="display:block;max-height:36px;max-width:220px;object-fit:contain;">`
    : `<span style="font-size:21px;font-weight:700;letter-spacing:-0.01em;">${esc(agency)}</span>`;
  const preparedFor = brand?.clientName ? `Prepared for ${esc(brand.clientName)}` : "Creative round summary";

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>@page{size:letter;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}body{background:#fff;color:#0b0b0a;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head>
<body><div style="width:816px;padding:64px 56px;">
<div style="display:flex;justify-content:space-between;align-items:flex-start;"><div style="display:flex;flex-direction:column;gap:8px;">${left}<span style="font-size:11px;color:#77746d;">${preparedFor}</span></div><span style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#77746d;">Round summary</span></div>
<h1 style="margin:36px 0 6px;font-size:30px;letter-spacing:-0.02em;">${esc(title)}</h1>
<div style="font-size:13px;color:#77746d;">${rows.length} asset${rows.length === 1 ? "" : "s"} · ${esc(generatedOn)} · ranked within each format, best first</div>
${section("Videos", videos)}${section("Statics", statics)}${section("Carousels", carousels)}
<div style="margin-top:40px;padding-top:16px;border-top:1px solid #e4e1d9;font-size:11px;color:#77746d;">${esc([agency, brand ? brand.footer : "Scored with Signal by Creos Labs", brand?.contact].filter(Boolean).join(" · "))}. Videos, statics and carousels use different checklists, so they are ranked separately.</div>
</div></body></html>`;
}
