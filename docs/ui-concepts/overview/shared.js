/* Shared mockup helpers: icons, sample content, shell, theme, sample frames. */
const ICONS = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  bars: '<path d="M5 20v-9M12 20V4M19 20v-6"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5"/>',
  doc: '<path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4h4"/>',
  folder: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  link: '<path d="M7 17L17 7M8 7h9v9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  upload: '<path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14"/>',
  dots: '<circle cx="6" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="18" cy="12" r="1" fill="currentColor"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  okc: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.3l2.4 2.4 4.6-4.9"/>',
  alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5M12 16.2v.01"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  sliders: '<path d="M4 8h9M17 8h3M4 16h3M11 16h9"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.5l3 1.5"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><rect x="8" y="9.5" width="8" height="5" rx="1"/>',
  sun: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.01"/>',
  film: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9 5v14M15 5v14M4 10h5M15 10h5M4 14h5M15 14h5"/>',
};
function icon(name, size = 16) { return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`; }
function hydrateIcons(root = document) { root.querySelectorAll("i[data-i]").forEach((el) => { el.innerHTML = icon(el.dataset.i, Number(el.dataset.s || 16)); }); }

/* The sample content is the report fixture's (src/app/qa/report/fixture.ts): same title, scores, placements, headline and recommendations. */
const DATA = {
  title: "Fixture testimonial 9x16",
  meta: ["Video", "1:00", "9:16"],
  placements: ["TikTok", "Meta Reels", "YouTube Shorts"],
  analysed: "Analysed Dec 6",
  score: 87,
  tier: "Ready for review",
  strongest: "Product stays in view",
  weakness: "Hard-to-read text",
  headline: "Product stays in view. Hard-to-read text.",
  times: [0, 6, 12, 18, 24, 30, 36, 42, 48, 54],
  duration: 60,
  recs: [
    { id: "r1", title: "Hold the closing offer on screen", priority: "High", t: 54, change: "Hold the closing offer and call to action on screen for at least three seconds." },
    { id: "r2", title: "Strengthen the opening", priority: "Low", t: null, change: "Show the subject and state the main message clearly in the first seconds, before a viewer can scroll past." },
    { id: "r3", title: "Show the product earlier and for longer", priority: "Low", t: null, change: "Introduce the product sooner and keep it in view for more of the runtime." },
  ],
  totalRecs: 4,
};
const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
/* A made-up vertical (9:16) stand-in frame, built like the fixture's: gradient by time, a presenter disc, a lower-third caption. Not a real creative. */
function frame(t) {
  const hue = (t * 23) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},38%,34%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},32%,16%)"/></linearGradient></defs><rect width="360" height="640" fill="url(#g)"/><circle cx="${160 + t * 2}" cy="240" r="84" fill="rgba(255,255,255,0.18)"/><rect x="48" y="${430 + (t % 3) * 10}" width="250" height="16" rx="8" fill="rgba(255,255,255,0.5)"/><rect x="48" y="${462 + (t % 3) * 10}" width="170" height="16" rx="8" fill="rgba(255,255,255,0.3)"/><text x="24" y="612" font-family="Helvetica" font-size="18" fill="rgba(255,255,255,0.7)">Fixture frame ${t}s</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
const frameHue = (t) => (t * 23) % 360;

function shell({ active = "Creative library" } = {}) {
  const nav = (g, items) => `<div class="nav-g">${g}</div>` + items.map(([l, i]) => `<a href="#" ${l === active ? 'aria-current="page"' : ""}><i data-i="${i}"></i>${l}</a>`).join("");
  document.getElementById("side").innerHTML = `
    <div class="brand"><svg viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M37 76.7A30 30 0 0 1 83 76.7" stroke-width="10"/><path d="M24.8 66.4A46 46 0 0 1 95.2 66.4" stroke-width="8" opacity=".6"/><path d="M12.5 56.1A62 62 0 0 1 107.5 56.1" stroke-width="6" opacity=".35"/><circle cx="60" cy="96" r="10" fill="#ffd60a" stroke="none"/></svg>Signal<i class="caret" data-i="down" data-s="14"></i></div>
    <button class="ws-switch" type="button"><span class="av">C</span><span><b>Client A</b><small>Fixture Agency</small></span><i class="caret" data-i="down" data-s="14"></i></button>
    <button class="btn btn-primary" type="button"><i data-i="plus" data-s="15"></i>New analysis</button>
    <nav class="nav">
      ${nav("Workspace", [["Overview", "home"], ["Creative library", "grid"], ["Insights", "bars"]])}
      ${nav("Workspace tools", [["Comparisons", "copy"], ["Creative opportunities", "layers"], ["Brand profile", "doc"]])}
      ${nav("Organisation", [["All workspaces", "folder"], ["Integrations", "link"]])}
    </nav>
    <div class="side-foot">
      <div class="usage"><div><span>Agency Pro plan</span><b class="num">5/1,000</b></div><span class="bar"><span></span></span><small>995 left · resets 1 Jan</small></div>
      <div class="nav"><a href="#"><i data-i="sliders"></i>Organisation settings</a><a href="#" class="user"><span class="av2"></span>Fixture User<i data-i="down" data-s="14" style="margin-left:auto;transform:rotate(180deg)"></i></a></div>
    </div>`;
  document.getElementById("top").innerHTML = `
    <button class="btn btn-quiet btn-icon" type="button" aria-label="Collapse sidebar"><i data-i="panel"></i></button>
    <nav class="crumb" aria-label="Breadcrumb"><a href="#">Creative library</a><i data-i="right" data-s="13"></i><span>${DATA.title}</span></nav>
    <div class="grow"></div>
    <div class="search"><i data-i="search" data-s="14"></i>Search<kbd>⌘K</kbd></div>
    <button class="btn btn-quiet btn-icon" type="button" aria-label="Notifications"><i data-i="bell"></i></button>
    <button class="btn btn-quiet btn-icon" id="theme" type="button" aria-label="Toggle light and dark"></button>`;
  const set = (t) => { document.documentElement.dataset.theme = t; document.getElementById("theme").innerHTML = icon(t === "dark" ? "sun" : "moon"); };
  set(new URLSearchParams(location.search).get("theme") === "light" ? "light" : "dark");
  document.getElementById("theme").onclick = () => set(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  hydrateIcons();
}

/* Page furniture shared by the concepts. */
function tagsHTML() {
  return DATA.meta.map((m) => `<span class="tag num">${m}</span>`).join("") + '<i class="vr"></i>' + DATA.placements.map((p) => `<span class="tag">${p}</span>`).join("") + `<i class="vr"></i><span>${DATA.analysed}</span><i class="vr"></i><a class="link" href="#">Analysis details</a>`;
}
function actionsHTML() {
  return '<button class="btn btn-ghost" type="button"><i data-i="upload" data-s="15"></i>Upload revision</button><button class="btn btn-ghost btn-icon" type="button" aria-label="More actions"><i data-i="dots"></i></button>';
}
function tabsHTML() {
  return '<div class="tabs-u" role="tablist" aria-label="Report sections"><button class="tab-u" role="tab" aria-selected="true">Overview</button><button class="tab-u" role="tab" aria-selected="false">Recommendations<span class="count">4</span></button><button class="tab-u" role="tab" aria-selected="false">Analysis</button></div>';
}
function pageHead() {
  return `<header class="ph"><div><h1>${DATA.title}</h1><div class="tags">${tagsHTML()}</div></div><div class="ph-actions">${actionsHTML()}</div></header>${tabsHTML()}`;
}
function thumbsHTML(pin = 54) {
  return DATA.times.map((t) => `<button class="thumb ${t === pin ? "pin" : ""}" data-t="${t}" aria-label="Frame at ${mmss(t)}"><img src="${frame(t)}" alt=""></button>`).join("");
}
function axisHTML(pin = 54) {
  return DATA.times.map((t) => `<span class="num" style="${t === pin ? "color:var(--ink)" : ""}">${t === 0 || t === 30 || t === pin ? mmss(t) : ""}</span>`).join("");
}
const SEG_CSS = "";
