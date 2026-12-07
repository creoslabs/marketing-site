"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { explainRequestError, fetchWithTimeout, readJson, serverMessage } from "@/lib/request";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ASPECT_TARGETS, PLATFORM_GROUPS, PLATFORM_LABEL, type Format, type Platform, type SignalClient } from "../data";
import { ClientPicker } from "../client-picker";
import { OBJECTIVES, isObjective, type Objective } from "../methodology";
import { formatClock, ratioLabel } from "../format";
import { Button, Card, Mono, StatusBadge, Tag, appStyles as s, cx } from "@/components/app/ui";
import { Icon } from "@/components/app/icons";
import { Segmented } from "@/components/app/controls";

// Meta splits into Reels / Stories / Feed because each has different UI chrome,
// pacing and accepted ratios; everything else is a single surface.
const CHIP_LABEL: Partial<Record<Platform, string>> = { Meta: "Reels", "Meta Stories": "Stories", "Meta Feed": "Feed" };

const MAX_BYTES = 500 * 1024 * 1024;

// Quick selections of placements. A preset only sets the selection; it never
// implies every creative suits every placement (see the notes under the picker).
const PRESETS: { id: string; label: string; platforms: Platform[] }[] = [
  { id: "meta", label: "All Meta placements", platforms: ["Meta", "Meta Stories", "Meta Feed"] },
  { id: "youtube", label: "All YouTube placements", platforms: ["YouTube Shorts", "YouTube Demand Gen", "YouTube In-Stream"] },
  { id: "short", label: "Short-form video", platforms: ["TikTok", "Meta", "YouTube Shorts"] },
];

type Meta = { width: number; height: number; duration: number | null };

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
  if (!file.type.startsWith("video/") && !file.type.startsWith("image/")) return "Unsupported format. Use a video or an image.";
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

function QueueRow({ item, run, locked, onRemove, onRetry }: { item: Staged; run?: Run; locked: boolean; onRemove: () => void; onRetry: () => void }) {
  const phases = item.format === "video" ? VIDEO_PHASES : STATIC_PHASES;
  const phase = usePhase(run?.stage === "analysing", phases);
  const details = [
    item.format === "video" ? "Video" : "Static",
    item.meta ? ratioLabel(item.meta.width, item.meta.height) : null,
    item.meta ? `${item.meta.width}×${item.meta.height}` : null,
    item.meta?.duration ? formatClock(item.meta.duration) : null,
    kb(item.file.size),
  ].filter(Boolean);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)", flexWrap: "wrap" }}>
      <Thumb item={item} />
      <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <span title={item.file.name} style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {item.file.name}
        </span>
        <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{item.problem ? "—" : details.join(" · ")}</span>
        {run?.stage === "error" && run.error && <span style={{ fontSize: 13, color: "var(--ws-error)", lineHeight: 1.4 }}>{run.error}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flex: "none" }}>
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
  revisionOf?: string,
  platforms: Platform[] = ["Meta"],
  // Which client and campaign this belongs to. A revision inherits both from
  // the ad it replaces when these are left out.
  grouping: { clientId?: string | null; campaign?: string | null; objective?: Objective | null } = {},
  // Told when the upload finishes and the analysis begins.
  onStage?: (stage: "uploading" | "analysing") => void
): Promise<{ assetId: string; score: number; counts: { pass: number; partial: number; fail: number } }> {
  const format = file.type.startsWith("video/") ? "video" : "static";
  onStage?.("uploading");

  try {
    return await analyzeSteps(file, format, revisionOf, platforms, grouping, onStage);
  } catch (err) {
    // Whatever went wrong, say it in words and say what to do next.
    throw new Error(explainRequestError(err, "analyse this file"));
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
  const urlRes = await fetchWithTimeout(
    "/api/signal/upload-url",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: file.name }) },
    30_000
  );
  const urlData = await readJson<{ error?: string; path: string; token: string }>(urlRes);
  if (!urlRes.ok || !urlData) throw new Error(serverMessage(urlData, urlRes, "Couldn't start the upload."));

  const supabase = createClient();
  const { error: uploadError } = await supabase.storage.from("signal-assets").uploadToSignedUrl(urlData.path, urlData.token, file);
  if (uploadError) throw uploadError;

  onStage?.("analysing");
  // An analysis can legitimately take a couple of minutes. It still gets a ceiling,
  // so a stalled request ends with a clear message instead of an endless spinner.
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

const LAST_CLIENT_KEY = "signal:last-client";

export function AnalyzeDropzone({
  workspaceReady,
  workspaceId,
  clients: initialClients,
  campaigns,
  canCreateClients,
  defaultClientId,
  remaining,
}: {
  workspaceReady: boolean;
  // Keys the remembered settings, so each workspace keeps its own.
  workspaceId: string | null;
  clients: SignalClient[];
  campaigns: string[];
  canCreateClients: boolean;
  defaultClientId: string | null;
  // Analyses left this month, or null when there's no limit to show.
  remaining: number | null;
}) {
  const router = useRouter();
  const [clients, setClients] = useState<SignalClient[]>(initialClients);
  const [clientId, setClientId] = useState<string | null>(defaultClientId);
  const [campaign, setCampaign] = useState("");
  const [objective, setObjective] = useState<Objective>("general");
  // Ordered: the first placement picked is the primary one (its score is the
  // headline number in the library); the rest are scored alongside it from the
  // same analysis at no extra cost.
  const [platforms, setPlatforms] = useState<Platform[]>(["Meta"]);
  const [staged, setStaged] = useState<Staged[]>([]);
  const [runs, setRuns] = useState<Record<string, Run>>({});
  const [running, setRunning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [scorecardSort, setScorecardSort] = useState<ScorecardSort>("score");
  const inputRef = useRef<HTMLInputElement>(null);
  const stagedRef = useRef<Staged[]>([]);
  stagedRef.current = staged;

  // What this workspace used last time, so recurring work isn't set up again.
  // Applied after load so the server-rendered page and the browser agree. It is
  // remembered in this browser, per workspace.
  const settingsKey = `signal:defaults:${workspaceId ?? "none"}`;
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(settingsKey) ?? "null") as { objective?: unknown; platforms?: unknown } | null;
      if (saved && isObjective(saved.objective)) setObjective(saved.objective);
      if (saved && Array.isArray(saved.platforms)) {
        const valid = saved.platforms.filter((p): p is Platform => typeof p === "string" && p in PLATFORM_LABEL);
        if (valid.length > 0) setPlatforms(valid);
      }
      if (!defaultClientId) {
        const last = window.localStorage.getItem(LAST_CLIENT_KEY);
        if (last && initialClients.some((c) => c.id === last)) setClientId(last);
      }
    } catch {
      // Remembering settings is a convenience, never required.
    }
  }, [settingsKey, defaultClientId, initialClients]);
  useEffect(() => {
    try {
      window.localStorage.setItem(settingsKey, JSON.stringify({ objective, platforms }));
    } catch {
      // As above.
    }
  }, [settingsKey, objective, platforms]);

  // Free the object URLs when leaving the page.
  useEffect(
    () => () => {
      for (const item of stagedRef.current) URL.revokeObjectURL(item.url);
    },
    []
  );

  function chooseClient(id: string | null) {
    setClientId(id);
    try {
      if (id) window.localStorage.setItem(LAST_CLIENT_KEY, id);
      else window.localStorage.removeItem(LAST_CLIENT_KEY);
    } catch {
      // Remembering the choice is a convenience, never required.
    }
  }

  function togglePlatform(p: Platform) {
    setPlatforms((prev) => (prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]));
  }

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
      fresh.push({ id: `${Date.now()}-${fresh.length}-${Math.random().toString(36).slice(2, 7)}`, file, format: file.type.startsWith("video/") ? "video" : "static", url, meta: null, problem });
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

  const ready = staged.filter((i) => !i.problem);
  const toRun = ready.filter((i) => runs[i.id]?.stage !== "done");
  const overAllowance = remaining !== null && toRun.length > remaining;

  // Shape checks before anything is analysed: a heads-up, never a block.
  const shapeNotes = useMemo(() => {
    const notes = new Map<string, Set<string>>();
    for (const item of ready) {
      if (!item.meta) continue;
      const ratio = item.meta.width / item.meta.height;
      for (const p of platforms) {
        const accepted = ASPECT_TARGETS[p][item.format === "video" ? "video" : "static"];
        if (!accepted.some((t) => Math.abs(ratio - t.ratio) < 0.03)) {
          const label = `${ratioLabel(item.meta.width, item.meta.height)} ${item.format === "video" ? "video" : "static"}`;
          const set = notes.get(label) ?? new Set<string>();
          set.add(PLATFORM_LABEL[p]);
          notes.set(label, set);
        }
      }
    }
    return [...notes].map(([label, ps]) => `${label} isn’t the recommended shape for ${[...ps].join(", ")}.`);
  }, [ready, platforms]);

  async function runItems(items: Staged[]) {
    setRunning(true);
    let lastDone: string | null = null;
    for (const item of items) {
      setRuns((prev) => ({ ...prev, [item.id]: { stage: "uploading" } }));
      try {
        const { assetId, score, counts } = await analyzeOne(item.file, undefined, platforms, { clientId, campaign, objective }, (stage) => setRuns((prev) => ({ ...prev, [item.id]: { stage } })));
        lastDone = assetId;
        setRuns((prev) => ({ ...prev, [item.id]: { stage: "done", assetId, score, counts } }));
      } catch (err) {
        setRuns((prev) => ({ ...prev, [item.id]: { stage: "error", error: err instanceof Error ? err.message : "Something went wrong." } }));
      }
    }
    setRunning(false);
    // A single creative goes straight to its report, as it always has.
    if (items.length === 1 && staged.length === 1 && lastDone) router.push(`/signal/report/${lastDone}`);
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
  }

  const section = (title: string, hint: string | null, children: React.ReactNode) => (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h2>
        {hint && <p style={{ margin: 0, fontSize: 13, color: "var(--ws-ink-60)", lineHeight: 1.45 }}>{hint}</p>}
      </div>
      {children}
    </section>
  );

  const placementChip = (p: Platform, text: string) => {
    const on = platforms.includes(p);
    const isPrimary = platforms[0] === p;
    return (
      <button
        key={p}
        type="button"
        role="checkbox"
        aria-checked={on}
        disabled={running}
        onClick={() => togglePlatform(p)}
        title={isPrimary && platforms.length > 1 ? "Primary: its score is the headline number" : PLATFORM_LABEL[p]}
        style={{
          padding: "6px 12px",
          borderRadius: 999,
          border: `1px solid ${on ? "var(--ws-accent)" : "var(--ws-hairline-strong)"}`,
          background: on ? "var(--ws-accent)" : "transparent",
          color: on ? "var(--ws-accent-ink)" : "var(--ws-ink)",
          font: "inherit",
          fontSize: 13,
          fontWeight: 600,
          cursor: running ? "default" : "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
        }}
      >
        {on && <Icon name="check" size={12} />}
        {text}
        {isPrimary && platforms.length > 1 ? <span style={{ fontWeight: 500, opacity: 0.75 }}> · primary</span> : null}
      </button>
    );
  };
  // Platforms with several placements get their own block; the single-surface
  // ones share one, so every row lines up the same way.
  const multiGroups = PLATFORM_GROUPS.filter((g) => g.targets.length > 1);
  const singleTargets = PLATFORM_GROUPS.filter((g) => g.targets.length === 1).map((g) => ({ p: g.targets[0], text: g.name }));

  const summaryText =
    toRun.length === 0
      ? staged.length === 0
        ? "Add creative to begin."
        : "Nothing left to analyse."
      : `${toRun.length} creative${toRun.length === 1 ? "" : "s"} · ${platforms.length} placement${platforms.length === 1 ? "" : "s"}`;
  const canRun = !(toRun.length === 0 || running || overAllowance || staged.some((i) => !i.problem && !i.meta));
  const empty = staged.length === 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "stretch" }}>
        {/* Left: the creative */}
        <div style={{ flex: "1 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={(e) => {
              if (running || (e.target as HTMLElement).closest("button")) return;
              inputRef.current?.click();
            }}
            style={{
              border: `1.5px dashed ${dragOver ? "var(--ws-accent)" : "var(--ws-hairline-strong)"}`,
              borderRadius: "var(--ws-radius)",
              // Empty, it is a clear place to drop without stretching to match the
              // (much taller) settings column beside it.
              flex: "none",
              minHeight: empty ? 260 : undefined,
              padding: empty ? "32px 28px" : "20px 24px",
              display: "flex",
              flexDirection: empty ? "column" : "row",
              alignItems: "center",
              justifyContent: "center",
              gap: empty ? 14 : 16,
              textAlign: empty ? "center" : "left",
              background: dragOver ? "var(--ws-surface-header)" : "var(--ws-surface)",
              cursor: running ? "default" : "pointer",
              transition: "background-color 0.15s ease, border-color 0.15s ease",
            }}
          >
            <input ref={inputRef} type="file" multiple accept="video/*,image/*" style={{ display: "none" }} onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
            <span style={{ width: empty ? 64 : 44, height: empty ? 64 : 44, flex: "none", borderRadius: "50%", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ws-accent)" }}>
              <Icon name="upload" size={empty ? 26 : 20} />
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: empty ? "center" : "flex-start", flex: empty ? "none" : 1 }}>
              <span style={{ fontSize: empty ? 20 : 15, fontWeight: 700 }}>{empty ? "Drop your creative here" : "Add more creative"}</span>
              <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>{empty ? "or choose files from your computer" : "Drop more files, or choose them"}</span>
              {empty && <span style={{ fontSize: 13, color: "var(--ws-ink-45)", marginTop: 6 }}>Videos and images · several at once · up to 500 MB each</span>}
            </div>
            <Button variant={empty ? "primary" : "ghost"} onClick={() => inputRef.current?.click()} disabled={running}>
              Choose files
            </Button>
          </div>

          {staged.length > 0 && (
            <Card style={{ padding: "8px 20px 12px", gap: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0" }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>
                  {staged.length} file{staged.length === 1 ? "" : "s"}
                  {staged.some((i) => i.problem) ? <span style={{ fontWeight: 400, color: "var(--ws-ink-60)" }}> · {staged.filter((i) => i.problem).length} can’t be analysed</span> : null}
                </span>
                {running && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--ws-ink-60)" }}>
                    <Spinner /> {doneCount + failedCount} of {ready.length} processed
                  </span>
                )}
              </div>
              {rows.map(({ item, run }) => (
                <QueueRow key={item.id} item={item} run={run} locked={running || run.stage === "done"} onRemove={() => remove(item.id)} onRetry={() => void runItems([item])} />
              ))}
            </Card>
          )}

          <Scorecard rows={rows} sort={scorecardSort} onSortChange={setScorecardSort} />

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

        {/* Right: how to analyse it */}
        <Card style={{ flex: "1 1 380px", maxWidth: 540, minWidth: 0, padding: 24, gap: 0 }}>
          {workspaceReady &&
            section(
              "Workspace and campaign",
              null,
              <ClientPicker clients={clients} onClientsChange={setClients} clientId={clientId} onClientId={chooseClient} campaign={campaign} onCampaign={setCampaign} campaigns={campaigns} canCreate={canCreateClients} disabled={running} />
            )}
          {workspaceReady && <hr style={{ border: 0, borderTop: "1px solid var(--ws-hairline)", margin: "22px 0" }} />}
          {section(
            "Campaign objective",
            OBJECTIVES.find((o) => o.id === objective)?.blurb ?? null,
            <select className={s.input} value={objective} onChange={(e) => setObjective(e.target.value as Objective)} aria-label="Campaign objective" disabled={running}>
              {OBJECTIVES.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
          <hr style={{ border: 0, borderTop: "1px solid var(--ws-hairline)", margin: "22px 0" }} />
          {section(
            "Where it will run",
            "Each placement is assessed against its own requirements and guidance, from the same analysis.",
            <>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label="Placement presets">
                {PRESETS.map((p) => {
                  const on = p.platforms.length === platforms.length && p.platforms.every((x) => platforms.includes(x));
                  return (
                    <button key={p.id} type="button" aria-pressed={on} disabled={running} onClick={() => setPlatforms(p.platforms)} className={cx(s.mono, s.chip, s.chipButton, on ? s.chipPaper : s.chipOutline)} style={{ textTransform: "none", letterSpacing: 0, fontSize: 12 }}>
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <div role="group" aria-label="Placements" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "16px 20px", marginTop: 4 }}>
                {multiGroups.map((g) => (
                  <div key={g.name} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }}>{g.name}</span>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{g.targets.map((p) => placementChip(p, CHIP_LABEL[p] ?? PLATFORM_LABEL[p].replace(/^YouTube /, "")))}</div>
                  </div>
                ))}
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }}>Other platforms</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{singleTargets.map((t) => placementChip(t.p, t.text))}</div>
                </div>
              </div>
 {platforms.length > 1 && (
                // The first placement in the list is the primary one. Presets pick an arbitrary
                // order, so the person chooses it here rather than inheriting whichever is first.
                <label style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 360, marginTop: 4 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ws-ink-60)" }}>Primary placement</span>
                  <select
                    className={s.input}
                    value={platforms[0]}
                    disabled={running}
                    onChange={(e) => setPlatforms((prev) => [e.target.value as Platform, ...prev.filter((x) => x !== e.target.value)])}
                  >
                    {platforms.map((p) => (
                      <option key={p} value={p}>
                        {PLATFORM_LABEL[p]}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>
                    The primary placement&rsquo;s result is the headline readiness score on the report and in the library. Every selected placement is still assessed.
                  </span>
                </label>
              )}
              {shapeNotes.length > 0 && (
                <div role="note" style={{ display: "flex", gap: 10, padding: "10px 12px", borderRadius: "var(--ws-radius-sm)", background: "var(--ws-amber-tint)", color: "var(--ws-ink)", fontSize: 13, lineHeight: 1.45 }}>
                  <Icon name="alert" size={16} style={{ color: "var(--ws-amber)", marginTop: 2 }} />
                  <span>
                    {shapeNotes.join(" ")} They&rsquo;ll still be analysed, and the report will say how that affects the result.
                  </span>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* The action stays in reach while the settings scroll. */}
      <div style={{ position: "sticky", bottom: 16, zIndex: 5 }}>
        <Card style={{ padding: "14px 20px", gap: 6, boxShadow: "0 8px 30px rgba(0,0,0,0.45)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: toRun.length === 0 ? "var(--ws-ink-60)" : "var(--ws-ink)" }}>{summaryText}</span>
              {toRun.length > 0 && (
                <Tag>
                  Uses {toRun.length} analysis credit{toRun.length === 1 ? "" : "s"}
                </Tag>
              )}
            </div>
            {canRun ? (
              <Button variant="primary" icon="upload" onClick={() => void runItems(toRun)}>
                {failedCount > 0 && toRun.length === failedCount ? "Retry failed" : "Analyse creative"}
              </Button>
            ) : (
              <Button variant="ghost" icon="upload" disabled>
                {running ? "Analysing…" : "Analyse creative"}
              </Button>
            )}
          </div>
          {overAllowance && remaining !== null ? (
            <span style={{ fontSize: 13, color: "var(--ws-error)", lineHeight: 1.4 }}>
              This would use {toRun.length} credits but only {remaining} {remaining === 1 ? "is" : "are"} left this month. Remove some files, or contact us to raise the limit.
            </span>
          ) : (
            <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>One credit per creative, however many placements. Re-analysing a file you&rsquo;ve already analysed is free, and failed analyses aren&rsquo;t counted.</span>
          )}
        </Card>
      </div>
    </div>
  );
}
