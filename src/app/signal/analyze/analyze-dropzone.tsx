"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useTransition, type DragEvent } from "react";
import { SUPPORTED_TYPES_TEXT, UPLOAD_ACCEPT, uploadKind } from "@/lib/signal/upload-types";
import { explainRequestError, fetchWithTimeout, readJson, serverMessage } from "@/lib/request";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import NextImage from "next/image";
import { type Format, type Platform } from "../data";
import { familyOf, suitabilityOf, type PlacementFamily } from "../placements";
import { chosenSummary, noPlacementRuns, PlacementSelector, placementSuitability, PlatformTabs, suggestedPlacements, type FileSpecs } from "@/components/signal/placement-selector";
import { OBJECTIVES, isObjective, type Objective } from "../methodology";
import { formatClock, ratioLabel } from "../format";
import { Button, Card, Mono, StatusBadge, appStyles as s, cx } from "@/components/app/ui";
import a from "./analyze.module.css";
import { Icon } from "@/components/app/icons";
import { Segmented, Switch } from "@/components/app/controls";
import { MAX_SLIDES, MIN_SLIDES, carouselBlocker, isSlideFile, slideCountProblem, swapSlides } from "@/lib/signal/carousel";
import { savedWorkspaceOf, uploadWorkspace } from "@/lib/signal/scope-cookie";
import { analysisQueue } from "./queue-store";

const MAX_BYTES = 500 * 1024 * 1024;

// The platform tiles on New analysis. A tile opens its platform's placements (PlacementSelector); the placements chosen, on any number of
// platforms, are exactly what is assessed (methodology 2.3.0; several platforms in one analysis from 2026-12-14). Nothing is assessed
// for a placement that was not chosen. Spark Ads (a TikTok ad format) and Demand Gen (a Google campaign type) are not placements.
type GroupId = PlacementFamily;
const GROUPS: { id: GroupId; name: string; mark: string; markW: number; markH: number }[] = [
  { id: "meta", name: "Meta", mark: "/brand/signal/platforms/meta.svg", markW: 17.5, markH: 11.689 },
  { id: "tiktok", name: "TikTok", mark: "/brand/signal/platforms/tiktok.svg", markW: 13.241, markH: 15 },
  { id: "youtube", name: "YouTube", mark: "/brand/signal/platforms/youtube.svg", markW: 16, markH: 11.333 },
];

type Meta = { width: number; height: number; duration: number | null };

export type AnalyzeFixture = { files: { name: string; format: Format; width: number; height: number; duration: number | null }[]; platforms?: PlacementFamily[]; carousel?: boolean };

// A fixture's waiting file: an empty file with known facts and a plain placeholder picture at its shape (nothing is uploaded).
function fixtureStaged(f: AnalyzeFixture["files"][number], i: number): Staged {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${f.width}" height="${f.height}"><rect width="100%" height="100%" fill="gray"/></svg>`; // sg-literal: fixture placeholder
  return { id: `fixture-${i}`, file: new File([], f.name), format: f.format, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, meta: { width: f.width, height: f.height, duration: f.duration }, problem: null };
}

type Staged = {
  id: string;
  file: File;
  format: Format;
  // Object URL for the thumbnail; revoked when the item is removed.
  url: string;
  meta: Meta | null;
  // What's wrong with it, if anything. A file with a problem is shown and can't be analysed.
  problem: string | null;
};

type Stage = "queued" | "uploading" | "analysing" | "done" | "error";
type Run = { stage: Stage; assetId?: string; error?: string; score?: number; counts?: { pass: number; partial: number; fail: number } };

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function problemFor(file: File): string | null {
  if (!uploadKind(file.name)) return `Unsupported format. Use ${SUPPORTED_TYPES_TEXT}.`;
  if (file.size > MAX_BYTES) return "Over 500 MB.";
  if (file.size === 0) return "The file is empty.";
  return null;
}

// Dimensions and length, read in the browser from the file itself, so they can
// be shown (and checked against placements) before anything is uploaded.
function readMeta(file: File, url: string): Promise<Meta | null> {
  return new Promise((resolve) => {
    if (file.type.startsWith("image/")) {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight, duration: null });
      img.onerror = () => resolve(null);
      img.src = url;
    } else {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.muted = true;
      v.onloadedmetadata = () => resolve({ width: v.videoWidth, height: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : null });
      v.onerror = () => resolve(null);
      v.src = url;
    }
  });
}

// The server does this work in one request with no granular progress signal,
// so these labels are a heartbeat that shows it is alive, not a percentage.
const VIDEO_PHASES = ["Extracting creative information", "Analysing the creative", "Generating results"];
const STATIC_PHASES = ["Reading the creative", "Analysing the creative", "Generating results"];

function usePhase(active: boolean, phases: string[], intervalMs = 3500) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setI((prev) => Math.min(prev + 1, phases.length - 1)), intervalMs);
    return () => clearInterval(id);
  }, [active, phases, intervalMs]);
  return active ? phases[i] : phases[0];
}

function Spinner({ size = 13 }: { size?: number }) {
  return (
    <svg className="ws-spin" style={{ flex: "none" }} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="var(--ws-hairline-strong)" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="var(--ws-accent)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function Thumb({ item }: { item: Staged }) {
  const box: React.CSSProperties = { width: 64, height: 64, flex: "none", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", color: "var(--ws-ink-45)" };
  if (item.problem) return <div style={box}><Icon name="file" size={22} /></div>;
  return (
    <div style={box}>
      {item.file.type.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element -- a local object URL, not a static asset next/image can optimize
        <img src={item.url} alt="" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
      ) : (
        <video src={`${item.url}#t=0.1`} preload="metadata" muted playsInline style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} aria-hidden />
      )}
    </div>
  );
}

// In carousel mode a row is a slide: its place in the order, and how to move it. Moving is by button (not only drag), so the order can be
// set from the keyboard and on a phone.
type SlideControls = { n: number; total: number; onUp: () => void; onDown: () => void };

function QueueRow({ item, run, locked, slide, onRemove, onRetry }: { item: Staged; run?: Run; locked: boolean; slide?: SlideControls; onRemove: () => void; onRetry: () => void }) {
  const phases = item.format === "video" ? VIDEO_PHASES : STATIC_PHASES;
  const phase = usePhase(run?.stage === "analysing", phases);
  const details = [
    slide ? `Slide ${slide.n} of ${slide.total}` : item.format === "video" ? "Video" : "Static",
    item.meta ? ratioLabel(item.meta.width, item.meta.height) : null,
    item.meta ? `${item.meta.width}×${item.meta.height}` : null,
    item.meta?.duration ? formatClock(item.meta.duration) : null,
    kb(item.file.size),
  ].filter(Boolean);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)", flexWrap: "wrap" }}>
      <Thumb item={item} />
      <div style={{ flex: slide ? "1 1 130px" : "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <span title={item.file.name} style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {item.file.name}
        </span>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{item.problem ? "—" : details.join(" · ")}</span>
        {run?.stage === "error" && run.error && <span style={{ fontSize: 13, color: "var(--ws-error)", lineHeight: 1.4 }}>{run.error}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flex: "none" }}>
        {slide && !locked && !item.problem && (
          <span style={{ display: "inline-flex", gap: 2 }}>
            <button type="button" className={s.iconBtn} aria-label={`Move slide ${slide.n} up`} disabled={slide.n === 1} onClick={slide.onUp}>
              <Icon name="chevronDown" style={{ transform: "rotate(180deg)" }} />
            </button>
            <button type="button" className={s.iconBtn} aria-label={`Move slide ${slide.n} down`} disabled={slide.n === slide.total} onClick={slide.onDown}>
              <Icon name="chevronDown" />
            </button>
          </span>
        )}
        {item.problem ? (
          <StatusBadge tone="bad">{item.problem}</StatusBadge>
        ) : !run || run.stage === "queued" ? (
          <StatusBadge tone="good">Ready</StatusBadge>
        ) : run.stage === "uploading" ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
            <Spinner />
            Uploading
          </span>
        ) : run.stage === "analysing" ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--ws-ink-60)" }}>
            <Spinner />
            {phase}
          </span>
        ) : run.stage === "done" ? (
          <>
            <StatusBadge tone="good">Completed</StatusBadge>
            {run.assetId && (
              <Link href={`/signal/report/${run.assetId}`} style={{ fontSize: 13, fontWeight: 600 }}>
                View report
              </Link>
            )}
          </>
        ) : (
          <>
            <StatusBadge tone="bad">Failed</StatusBadge>
            <Button variant="ghost" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </>
        )}
        {!locked && (
          <button type="button" className={s.iconBtn} aria-label={`Remove ${item.file.name}`} onClick={onRemove}>
            <Icon name="close" />
          </button>
        )}
      </div>
    </div>
  );
}

type ScorecardSort = "score" | "order";

// A live leaderboard for a batch of 2+ files, so scoring several variants stays
// one working session. Rows still running sink to the bottom until they land.
function Scorecard({ rows, sort, onSortChange }: { rows: { item: Staged; run: Run }[]; sort: ScorecardSort; onSortChange: (s: ScorecardSort) => void }) {
  const done = rows.filter((r) => r.run.stage === "done" && typeof r.run.score === "number");
  if (done.length < 2) return null;
  const sorted = sort === "score" ? [...done].sort((a, b) => (b.run.score ?? 0) - (a.run.score ?? 0)) : done;
  return (
    <Card style={{ padding: 20, gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Mono className={s.cardLabel} style={{ fontSize: 11 }}>
          Results
        </Mono>
        <Segmented label="Sort results" value={sort} onChange={onSortChange} options={[{ value: "score", label: "Highest readiness" }, { value: "order", label: "Upload order" }]} />
      </div>
      {sorted.map(({ item, run }, i) => (
        <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)", flexWrap: "wrap" }}>
          <span className={cx(s.mono, s.tabular)} style={{ width: 24, color: "var(--ws-ink-45)" }}>
            {sort === "score" ? i + 1 : ""}
          </span>
          <span title={item.file.name} style={{ flex: "1 1 200px", minWidth: 0, fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {item.file.name}
          </span>
          {run.counts && (
            <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>
              {run.counts.pass} strong · {run.counts.partial} opportunity · {run.counts.fail} weak
            </span>
          )}
          <span className={cx(s.tabular)} style={{ fontSize: 22, fontWeight: 800 }}>
            {run.score}
          </span>
          <Link href={`/signal/report/${run.assetId}`} style={{ fontSize: 13, fontWeight: 600 }}>
            View report
          </Link>
        </div>
      ))}
    </Card>
  );
}

export async function analyzeOne(
  file: File,
  revisionOf: string | undefined,
  // The confirmed placements. A revision passes its original's; the server gives an earlier analysis's placements today's equivalents.
  platforms: Platform[],
  // Which client and campaign this belongs to. A revision inherits both from
  // the ad it replaces when these are left out.
  grouping: { clientId?: string | null; campaign?: string | null; objective?: Objective | null } = {},
  // Told when the upload finishes and the analysis begins.
  onStage?: (stage: "uploading" | "analysing") => void
): Promise<{ assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }> {
  const format = uploadKind(file.name)?.format ?? (file.type.startsWith("video/") ? "video" : "static");
  onStage?.("uploading");

  try {
    return await analyzeSteps(file, format, revisionOf, platforms, grouping, onStage);
  } catch (err) {
    // Whatever went wrong, say it in words and say what to do next.
    throw new Error(explainRequestError(err, "analyse this file"));
  }
}

// Asks for an upload URL and sends the file straight to storage. Returns where it was stored.
async function uploadFile(file: File, kind?: "slide"): Promise<{ path: string; token: string }> {
  const urlRes = await fetchWithTimeout(
    "/api/signal/upload-url",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: file.name, size: file.size, ...(kind ? { kind } : {}) }) },
    30_000
  );
  const urlData = await readJson<{ error?: string; path: string; token: string }>(urlRes);
  if (!urlRes.ok || !urlData) throw new Error(serverMessage(urlData, urlRes, "Couldn't start the upload."));

  const supabase = createClient();
  const { error: uploadError } = await supabase.storage.from("signal-assets").uploadToSignedUrl(urlData.path, urlData.token, file, { contentType: uploadKind(file.name)?.mime ?? file.type });
  if (uploadError) throw new Error(storageMessage(uploadError));
  return urlData;
}

// Storage answers in its own words ("The object exceeded the maximum allowed size"). Those are turned into what happened and what to
// do. The size case means storage refused the file even though it's within the size Signal allows, so the person can't fix that from
// here; a smaller export is the one thing they can do themselves.
function storageMessage(error: Error & { status?: number; statusCode?: string }): string {
  const status = error.status ?? Number(error.statusCode);
  const text = error.message ?? "";
  if (status === 413 || /maximum allowed size|payload too large|too large/i.test(text)) {
    return "This file is larger than uploads accept right now, so it wasn't sent. Try a smaller export, or contact support for larger files.";
  }
  if (status === 415 || /mime type|not supported/i.test(text)) {
    return `This file type can't be uploaded. Use ${SUPPORTED_TYPES_TEXT}.`;
  }
  return "The file couldn't be uploaded, so nothing was analysed. Check your connection and try again.";
}

// Several images analysed together as one creative, in the order given. Each slide is uploaded, then one request analyses them all.
export async function analyzeCarousel(
  slides: { file: File; width: number | null; height: number | null }[],
  platforms: Platform[],
  grouping: { clientId?: string | null; campaign?: string | null; objective?: Objective | null } = {},
  onStage?: (stage: "uploading" | "analysing") => void
): Promise<{ assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }> {
  onStage?.("uploading");
  try {
    const uploaded: { path: string; filename: string; width: number | null; height: number | null }[] = [];
    for (const slide of slides) {
      const { path } = await uploadFile(slide.file, "slide");
      uploaded.push({ path, filename: slide.file.name, width: slide.width, height: slide.height });
    }
    onStage?.("analysing");
    const analyzeRes = await fetchWithTimeout(
      "/api/signal/analyze",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: "carousel", slides: uploaded, platforms, clientId: grouping.clientId ?? null, campaign: grouping.campaign ?? null, objective: grouping.objective ?? null }),
      },
      330_000
    );
    const data = await readJson<{ error?: string; assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }>(analyzeRes);
    if (!analyzeRes.ok || !data) throw new Error(serverMessage(data, analyzeRes, "The analysis didn't complete. Your slides were uploaded safely; try again."));
    return { assetId: data.assetId, score: data.score, counts: data.counts };
  } catch (err) {
    throw new Error(explainRequestError(err, "analyse this carousel"));
  }
}

async function analyzeSteps(
  file: File,
  format: "video" | "static",
  revisionOf: string | undefined,
  platforms: Platform[],
  grouping: { clientId?: string | null; campaign?: string | null; objective?: Objective | null },
  onStage?: (stage: "uploading" | "analysing") => void
): Promise<{ assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }> {
  const urlData = await uploadFile(file);

  onStage?.("analysing");
  // An analysis can legitimately take a couple of minutes. It still gets a ceiling,
  // so a stalled request ends with a clear message instead of an endless spinner:
  // the server's limit (ANALYSIS_MAX_SECONDS, 300) and half a minute more.
  const analyzeRes = await fetchWithTimeout(
    "/api/signal/analyze",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: urlData.path, filename: file.name, format, revisionOf, platforms, clientId: grouping.clientId ?? null, campaign: grouping.campaign ?? null, objective: grouping.objective ?? null }),
    },
    330_000
  );
  const analyzeData = await readJson<{ error?: string; assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }>(analyzeRes);
  if (!analyzeRes.ok || !analyzeData) throw new Error(serverMessage(analyzeData, analyzeRes, "The analysis didn't complete. Your file was uploaded safely; try again."));

  return { assetId: analyzeData.assetId, score: analyzeData.score, counts: analyzeData.counts };
}


export function AnalyzeDropzone({
  workspaceId,
  defaultClientId,
  remaining,
  carousels = false,
  fixture,
}: {
  // Keys the remembered settings, so each workspace keeps its own.
  workspaceId: string | null;
  // The workspace the person is working in; new analyses are filed under it.
  defaultClientId: string | null;
  // Analyses left this month, or null when there's no limit to show.
  remaining: number | null;
  // Whether several images can be analysed together as one carousel (decided on the server, from the feature flag).
  carousels?: boolean;
  // Dev fixtures only (/qa/analyze): files already waiting, with their facts, and the platforms chosen. Never set in the product.
  fixture?: AnalyzeFixture;
}) {
  const router = useRouter();
  // Whether this screen is still the one on show: a queue keeps running after the person leaves, and then never navigates for them.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const stillHere = () => mounted.current && window.location.pathname.startsWith("/signal/analyze");
  const clientId = defaultClientId;
  const campaign = "";
  const [objective, setObjective] = useState<Objective>("general");
  // The platforms the placements are suggested on: the ones the person chose placements on last time (Meta at first).
  const [platforms, setPlatforms] = useState<GroupId[]>(fixture?.platforms ?? ["meta"]);
  // The platform whose placements are showing.
  const [view, setView] = useState<GroupId>(fixture?.platforms?.[0] ?? "meta");
  // The placements chosen for this batch. Pre-selected from the files' own facts until the person changes them (`touched`).
  const [selected, setSelected] = useState<Platform[]>([]);
  const [touched, setTouched] = useState(false);
  const [staged, setStaged] = useState<Staged[]>(() => (fixture?.files ?? []).map(fixtureStaged));
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [running, setRunning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  // Shown when Run analysis is pressed with nothing to analyse: the button says why instead of doing nothing.
  const [needFile, setNeedFile] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);
  const [scorecardSort, setScorecardSort] = useState<ScorecardSort>("score");
  // Several images can be analysed one by one (the default) or together as one carousel.
  const [asCarousel, setAsCarousel] = useState(fixture?.carousel ?? false);
  const inputRef = useRef<HTMLInputElement>(null);
  const stagedRef = useRef<Staged[]>([]);
  stagedRef.current = staged;

  // What this workspace used last time, so recurring work isn't set up again.
  // Applied after load so the server-rendered page and the browser agree. It is
  // remembered in this browser, per workspace.
  const settingsKey = `signal:defaults:${workspaceId ?? "none"}`;

  // Uploads go to the workspace selected in the header now, not the one selected when this page was drawn (scope-cookie uploadWorkspace).
  // When the two differ the page is drawn again for the selection: on arrival (the back button reuses an old page), and on returning to
  // the tab (the workspace may have been switched in another). `syncedFor` is the selection last asked for, so it is asked for once.
  const [syncing, startSync] = useTransition();
  const syncedFor = useRef<string | null>(null);
  const savedNow = () => (fixture ? null : savedWorkspaceOf(document.cookie));
  const inAddress = () => new URLSearchParams(window.location.search).has("client");
  const destination = () => {
    const saved = savedNow();
    return uploadWorkspace({ shown: clientId, saved, inAddress: inAddress(), savedRejected: saved !== null && syncedFor.current === saved && !syncing });
  };
  useEffect(() => {
    if (fixture) return;
    syncedFor.current = null;
    const sync = () => {
      const saved = savedNow();
      if (!saved || saved === clientId || inAddress() || syncedFor.current === saved) return;
      syncedFor.current = saved;
      startSync(() => router.refresh());
    };
    sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs again only when the page names another workspace
  }, [clientId]);
  useEffect(() => {
    if (fixture) return;
    try {
      const saved = JSON.parse(window.localStorage.getItem(settingsKey) ?? "null") as { objective?: unknown; platforms?: unknown; group?: unknown } | null;
      if (saved && isObjective(saved.objective)) setObjective(saved.objective);
      // `group` is the one platform remembered before several could be chosen.
      const remembered = Array.isArray(saved?.platforms) ? saved.platforms : saved?.group ? [saved.group] : [];
      const known = GROUPS.map((g) => g.id).filter((id) => remembered.includes(id));
      if (known.length) {
        setPlatforms(known);
        setView(known[0]);
      }
    } catch {
      // Remembering settings is a convenience, never required.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a fixture is fixed for the page's life
  }, [settingsKey]);
  useEffect(() => {
    if (fixture) return;
    try {
      window.localStorage.setItem(settingsKey, JSON.stringify({ objective, platforms }));
    } catch {
      // As above.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
  }, [settingsKey, objective, platforms]);

  // Free the object URLs when leaving the page.
  useEffect(
    () => () => {
      for (const item of stagedRef.current) URL.revokeObjectURL(item.url);
    },
    []
  );

  async function addFiles(files: FileList | File[] | null) {
    const list = Array.from(files ?? []);
    if (list.length === 0) return;
    const seen = new Set(stagedRef.current.map((i) => `${i.file.name}:${i.file.size}`));
    const fresh: Staged[] = [];
    for (const file of list) {
      const key = `${file.name}:${file.size}`;
      // The same file twice in one go would be analysed (and counted) twice.
      if (seen.has(key)) continue;
      seen.add(key);
      const url = URL.createObjectURL(file);
      const problem = problemFor(file);
      fresh.push({ id: `${Date.now()}-${fresh.length}-${Math.random().toString(36).slice(2, 7)}`, file, format: uploadKind(file.name)?.format ?? (file.type.startsWith("video/") ? "video" : "static"), url, meta: null, problem });
    }
    if (fresh.length === 0) return;
    setStaged((prev) => [...prev, ...fresh]);
    // Read each file's dimensions and length so they can be shown and checked.
    for (const item of fresh) {
      if (item.problem) continue;
      const meta = await readMeta(item.file, item.url);
      setStaged((prev) => prev.map((p) => (p.id === item.id ? { ...p, meta, problem: meta ? null : "Couldn’t read this file." } : p)));
    }
  }

  function remove(id: string) {
    const item = stagedRef.current.find((i) => i.id === id);
    if (item) URL.revokeObjectURL(item.url);
    setStaged((prev) => prev.filter((i) => i.id !== id));
    setRuns((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  // Moves a slide one place within the files that can be slides (a file that cannot be analysed keeps its own place).
  function reorder(id: string, by: -1 | 1) {
    setStaged((prev) => {
      const okIds = prev.filter((i) => !i.problem).map((i) => i.id);
      const from = okIds.indexOf(id);
      const target = okIds[from + by];
      if (from < 0 || target === undefined) return prev;
      const a = prev.findIndex((i) => i.id === id);
      const b = prev.findIndex((i) => i.id === target);
      return swapSlides(prev, a, b);
    });
  }

  const ready = staged.filter((i) => !i.problem);
  const toRun = ready.filter((i) => runs[i.id]?.stage !== "done");
  // The switch is offered when two or more still images are waiting. It is off until chosen, and unavailable (with the reason) when
  // something in the batch cannot be a slide.
  const slideCount = ready.filter((i) => isSlideFile(i.file.name)).length;
  const offerCarousel = carousels && slideCount >= MIN_SLIDES;
  const carouselBlock = offerCarousel ? carouselBlocker(ready.map((i) => ({ name: i.file.name, size: i.file.size }))) : null;
  const carousel = offerCarousel && !carouselBlock && asCarousel;
  const countProblem = carousel ? slideCountProblem(ready.length) : null;

  // What each waiting file is, as the placement checks read it. A carousel's slides are checked as one carousel.
  const specOf = (i: Staged): FileSpecs | null => (i.meta ? { name: i.file.name, format: carousel ? "carousel" : i.format, width: i.meta.width, height: i.meta.height, durationSeconds: i.meta.duration } : null);
  const fileSpecs = ready.map(specOf).filter((x): x is FileSpecs => x !== null);
  const specsKey = `${carousel}|${fileSpecs.map((f) => `${f.format}:${f.width}x${f.height}:${f.durationSeconds ?? ""}`).join(",")}`;
  // The chosen placements a file can run (a still is never sent to a video-only placement).
  const placementsFor = (i: Staged): Platform[] => {
    const spec = specOf(i);
    return spec ? selected.filter((p) => suitabilityOf(p, spec).level !== "unsupported") : selected;
  };
  const withoutPlacement = ready.filter((i) => i.meta && runs[i.id]?.stage !== "done" && placementsFor(i).length === 0);
  // A carousel is one analysis however many slides it has.
  const credits = carousel ? (toRun.length > 0 ? 1 : 0) : toRun.length;
  const overAllowance = remaining !== null && credits > remaining;

  // Pre-select the placements every waiting file suits on the chosen platforms, until the person chooses for themselves.
  useEffect(() => {
    // A placement the new files cannot run has no row to untick, so it is dropped.
    if (touched) setSelected((prev) => (fileSpecs.length ? prev.filter((x) => placementSuitability(x, fileSpecs).level !== "unsupported") : prev));
    else {
      const suggested = suggestedPlacements(platforms, fileSpecs);
      setSelected(suggested);
      // Open on the first platform something is suggested for.
      const first = suggested.length ? familyOf(suggested[0]) : null;
      if (first) setView(first);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- specsKey stands for fileSpecs
  }, [specsKey, touched]);

  // A carousel's cards sit side by side in one placement, so they should share one shape: a heads-up, never a block. How each file
  // suits each placement is shown beside the placement itself.
  const shapeNotes = useMemo(() => {
    if (!carousel) return [];
    const distinct = [...new Set(ready.filter((i) => i.meta).map((i) => ratioLabel(i.meta!.width, i.meta!.height)))];
    return distinct.length > 1 ? [`The slides are different shapes (${distinct.join(", ")}). A carousel’s cards should share one.`] : [];
  }, [ready, carousel]);

  // The whole carousel is one request: every slide shows the same stage, and it ends on one report.
  async function runCarousel(items: Staged[]) {
    setRunning(true);
    analysisQueue.begin(1);
    const mark = (r: Run) => setRuns((prev) => ({ ...prev, ...Object.fromEntries(items.map((i) => [i.id, r])) }));
    mark({ stage: "uploading" });
    const target = destination();
    try {
      const { assetId, score, counts } = await analyzeCarousel(items.map((i) => ({ file: i.file, width: i.meta?.width ?? null, height: i.meta?.height ?? null })), placementsFor(items[0]), { clientId: target, campaign, objective }, (stage) => mark({ stage }));
      mark({ stage: "done", assetId, score, counts });
      analysisQueue.settle(true, assetId);
      if (stillHere()) router.push(`/signal/report/${assetId}`);
    } catch (err) {
      mark({ stage: "error", error: err instanceof Error ? err.message : "Something went wrong." });
      analysisQueue.settle(false);
    }
    analysisQueue.end();
    setRunning(false);
  }

  async function runItems(items: Staged[]) {
    if (carousel) return runCarousel(items);
    setRunning(true);
    // One batch, one workspace: the one selected when it started.
    const target = destination();
    let lastDone: string | null = null;
    analysisQueue.begin(items.length);
    for (const item of items) {
      setRuns((prev) => ({ ...prev, [item.id]: { stage: "uploading" } }));
      try {
        const { assetId, score, counts } = await analyzeOne(item.file, undefined, placementsFor(item), { clientId: target, campaign, objective }, (stage) => setRuns((prev) => ({ ...prev, [item.id]: { stage } })));
        lastDone = assetId;
        setRuns((prev) => ({ ...prev, [item.id]: { stage: "done", assetId, score, counts } }));
        analysisQueue.settle(true, assetId);
      } catch (err) {
        setRuns((prev) => ({ ...prev, [item.id]: { stage: "error", error: err instanceof Error ? err.message : "Something went wrong." } }));
        analysisQueue.settle(false);
      }
    }
    analysisQueue.end();
    setRunning(false);
    // A single creative goes straight to its report, as it always has, but only while the person is still here: someone who moved on
    // to another page is not taken away from it (the header says it is done, with a link to the report).
    if (items.length === 1 && staged.length === 1 && lastDone && stillHere()) router.push(`/signal/report/${lastDone}`);
  }

  const started = Object.keys(runs).length > 0;
  const doneCount = ready.filter((i) => runs[i.id]?.stage === "done").length;
  const failedCount = ready.filter((i) => runs[i.id]?.stage === "error").length;
  const finished = started && !running && toRun.length === 0;
  const rows = staged.map((item) => ({ item, run: runs[item.id] ?? ({ stage: "queued" } as Run) }));

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    void addFiles(e.dataTransfer.files);
    setNeedFile(false);
  }

  // At least one confirmed placement for every file before anything starts.
  const placementProblem = staged.length > 0 && toRun.length > 0 && staged.every((i) => i.problem || i.meta) ? (selected.length === 0 ? (noPlacementRuns(fileSpecs) ?? "Choose at least one placement.") : withoutPlacement.length > 0 ? `No chosen placement runs ${withoutPlacement.length === 1 ? withoutPlacement[0].file.name : `${withoutPlacement.length} of these files`}. Choose one that does, or remove ${withoutPlacement.length === 1 ? "it" : "them"}.` : null) : null;
  const canRun = !(toRun.length === 0 || running || overAllowance || Boolean(countProblem) || Boolean(placementProblem) || staged.some((i) => !i.problem && !i.meta));
  const empty = staged.length === 0;
  // What is in place, not a sequence: the creative and the placements can be set in either order, so each marker lights when its part is
  // done, and the last when the analysis is running or finished.
  const done = { creative: !empty, placements: selected.length > 0 && !placementProblem, analysis: running || finished };
  const firstOpen = !done.creative ? 1 : !done.placements ? 2 : 3;

  function pickFiles() {
    if (!running) inputRef.current?.click();
  }

  return (
    <>
      <ol className={a.steps} aria-label="Progress">
        {([["Creative", done.creative], ["Placements", done.placements], ["Analyse", done.analysis]] as const).map(([name, on], i) => (
          <Fragment key={name}>
            {i > 0 && <li className={a.stepLine} aria-hidden="true" />}
            <li className={cx(a.step, on && a.stepOn)} aria-current={i + 1 === firstOpen ? "step" : undefined} aria-label={`${name}: ${on ? "done" : "not yet"}`}>
              <span className={a.stepNum}>{i + 1}</span>
              <span className={a.stepLabel}>{name}</span>
            </li>
          </Fragment>
        ))}
      </ol>

      <section className={a.card} aria-label="Analyse a creative">
        {/* Left: the creative */}
        <div className={a.left}>
          <div
            ref={dropRef}
            className={cx(a.drop, !empty && a.dropSmall, dragOver && a.dropOver, needFile && empty && a.dropNeed)}
            role="button"
            tabIndex={0}
            aria-label={empty ? "Drop your creative here, or choose a file" : "Add more creative"}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={(e) => {
              if (running || (e.target as HTMLElement).closest("button")) return;
              pickFiles();
            }}
            onKeyDown={(e) => {
              if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                e.preventDefault();
                pickFiles();
              }
            }}
          >
            <input ref={inputRef} type="file" multiple accept={UPLOAD_ACCEPT} style={{ display: "none" }} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            <span className={a.dropIcon}>
              <span className={a.dropGlyph} aria-hidden="true" />
            </span>
            <h2 className={a.dropTitle}>{empty ? "Drop your creative here" : "Add more creative"}</h2>
            <p className={a.dropSub}>{empty ? "or click to browse from your computer" : "Drop more files, or choose them"}</p>
            <div className={a.chooseWrap}>
              <button type="button" className={a.btn} onClick={pickFiles} disabled={running}>
                Choose file
              </button>
            </div>
            <p className={a.dropNote}>MP4, MOV, JPG, PNG or GIF · Up to 500 MB</p>
          </div>

          {staged.length > 0 && (
            <div className={a.queue}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0" }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  {carousel ? `${ready.length} slide${ready.length === 1 ? "" : "s"}` : `${staged.length} file${staged.length === 1 ? "" : "s"}`}
                  {staged.some((i) => i.problem) ? <span style={{ fontWeight: 400, color: "var(--ws-ink-60)" }}> · {staged.filter((i) => i.problem).length} can’t be analysed</span> : null}
                </span>
                {running && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--ws-ink-60)" }}>
                    <Spinner /> {doneCount + failedCount} of {ready.length} processed
                  </span>
                )}
              </div>
              {offerCarousel && (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
                  <Switch checked={carousel} onChange={setAsCarousel} label="Analyse as one carousel" disabled={running || Boolean(carouselBlock)} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>Analyse as one carousel</span>
                    <span style={{ fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>
                      {carouselBlock ??
                        (carousel
                          ? `One ad in one placement (Meta’s carousel feed). The slides are analysed together, in this order, and count as one analysis. Up to ${MAX_SLIDES} slides.`
                          : "Off: each image is analysed on its own. Turn on if these slides are one carousel ad.")}
                    </span>
                    {countProblem && <span style={{ fontSize: 13, color: "var(--ws-error)", lineHeight: 1.4 }}>{countProblem}</span>}
                  </div>
                </div>
              )}
              {rows.map(({ item, run }) => {
                const at = carousel ? ready.findIndex((r) => r.id === item.id) : -1;
                const slide: SlideControls | undefined = at >= 0 ? { n: at + 1, total: ready.length, onUp: () => reorder(item.id, -1), onDown: () => reorder(item.id, 1) } : undefined;
                return <QueueRow key={item.id} item={item} run={run} locked={running || run.stage === "done"} slide={slide} onRemove={() => remove(item.id)} onRetry={() => void runItems(carousel ? ready : [item])} />;
              })}
            </div>
          )}
        </div>

        {/* Right: how to analyse it */}
        <div className={a.right}>
          <div className={a.settingsHead}>
            <h2 className={a.settingsTitle}>ANALYSIS SETTINGS</h2>
            <p className={a.settingsSub}>Help Signal score against the right platform guidance.</p>
          </div>

          <div className={a.label} id="analysis-platform-label">
            Platforms
          </div>
          <PlatformTabs tabs={GROUPS} current={view} onSelect={setView} selected={selected} disabled={running} labelledBy="analysis-platform-label" />

          <div className={cx(a.label, a.labelGap)}>{GROUPS.find((g) => g.id === view)?.name} placements</div>
          <PlacementSelector
            family={view}
            files={fileSpecs}
            selected={selected}
            disabled={running}
            onChange={(next) => {
              setSelected(next);
              setTouched(true);
              // Placements are suggested next time on the platforms chosen now.
              const used = GROUPS.map((g) => g.id).filter((id) => next.some((x) => familyOf(x) === id));
              if (used.length) setPlatforms(used);
            }}
          />
          <p className={a.placementNote} role={placementProblem ? "alert" : undefined}>
            {placementProblem ??
              (selected.length === 0
                ? fileSpecs.length === 0
                  ? "Add a creative and Signal suggests the placements that suit it."
                  : "Choose at least one placement."
                : `${touched ? "Chosen" : "Suggested from the file’s shape, size and length"}: ${chosenSummary(selected)}.${selected.length > 1 ? " Each placement is scored on its own; the overall score is their average." : ""}`)}
          </p>

          <div className={cx(a.label, a.labelGap)} id="analysis-objective-label">
            Campaign objective
          </div>
          <select className={a.select} value={objective} onChange={(e) => setObjective(e.target.value as Objective)} aria-labelledby="analysis-objective-label" disabled={running}>
            {OBJECTIVES.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>

          <div className={a.note}>
            <NextImage className={a.noteIcon} src="/brand/signal/icons/sparkle.svg" alt="" width={14.5078} height={15} unoptimized />
            <div>
              <p className={a.noteTitle}>How it is scored</p>
              <p className={a.noteBody}>Readiness combines Signal’s assessment of the creative with its fit for each chosen placement. Published platform requirements are checked and reported separately where they exist.</p>
            </div>
          </div>

          <button
            type="button"
            className={a.run}
            disabled={running || (!empty && !canRun)}
            aria-disabled={empty ? "true" : undefined}
            aria-describedby={empty && needFile ? "run-need-file" : undefined}
            onClick={() => {
              // With nothing added the button explains itself and points at the drop zone, rather than silently opening a picker.
              if (empty) {
                setNeedFile(true);
                dropRef.current?.focus();
                return;
              }
              void runItems(toRun);
            }}
          >
            {running ? "Analysing…" : failedCount > 0 && toRun.length === failedCount ? "Retry failed" : "Run analysis"}
            <NextImage src="/brand/signal/icons/arrow-right.svg" alt="" width={15} height={15} unoptimized />
          </button>
          {empty && needFile && (
            <p id="run-need-file" className={a.error} role="alert">
              Add a creative first: drop a video or image into the box, or choose a file. MP4, MOV, JPG, PNG or GIF, up to 500 MB.
            </p>
          )}
          {overAllowance && remaining !== null && (
            <p className={a.error}>
              This would use {credits} {credits === 1 ? "credit" : "credits"} but only {remaining} {remaining === 1 ? "is" : "are"} left this month. Remove some files, or contact us to raise the limit.
            </p>
          )}
        </div>
      </section>

      {(shapeNotes.length > 0 || started || finished) && (
        <div className={a.below}>
          {shapeNotes.length > 0 && (
            <div role="note" className={a.alert}>
              <Icon name="alert" size={16} style={{ color: "var(--ws-amber)", marginTop: 2, flex: "none" }} />
              <span>
                {shapeNotes.join(" ")} They&rsquo;ll still be analysed, and the report will say how that affects the result.
              </span>
            </div>
          )}

          {!carousel && <Scorecard rows={rows} sort={scorecardSort} onSortChange={setScorecardSort} />}

          {finished && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Button variant="ghost" onClick={() => { for (const i of staged) URL.revokeObjectURL(i.url); setStaged([]); setRuns({}); }}>
                Analyse more
              </Button>
              <Button variant="primary" href="/signal">
                Go to library
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
