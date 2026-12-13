"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button, appStyles as s, cx, type ButtonVariant } from "@/components/app/ui";
import { Icon, type IconName } from "@/components/app/icons";
import { OutlierModal } from "@/components/outlier/outlier-modal";
import { ActionButton, Callout, Field, OptionCard, SelectInput, TextArea, TextInput } from "@/components/signal/signal-ui";
import css from "./creator-actions.module.css";
import { parseHandleInput } from "@/lib/outlier/parse-handle-input";
import { CADENCES, CADENCE_LABEL, type Cadence } from "@/lib/outlier/handle-health";
import type { Platform, Post } from "./data";

const PLATFORM_LABEL: Record<Platform, string> = { TT: "TikTok", IG: "Instagram", YT: "YouTube" };
const PLATFORM_OPTIONS = (["TT", "IG", "YT"] as const).map((p) => ({ value: p, label: PLATFORM_LABEL[p] }));

// Runs `fn` over `items` with at most `limit` in flight at once — faster
// than one-at-a-time for a handful of items, but still bounded so pulling an
// entire watchlist (potentially dozens of handles) doesn't fire that many
// concurrent Apify scrapes at once.
async function mapWithConcurrencyLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

type HandleRow = { key: number; platform: Platform; handle: string };

let nextRowKey = 1;
function makeRow(platform: Platform = "TT", handle = ""): HandleRow {
  return { key: nextRowKey++, platform, handle };
}

function PlatformSelect({ value, onChange, label = "Platform" }: { value: Platform; onChange: (p: Platform) => void; label?: string }) {
  return (
    <SelectInput value={value} onChange={(e) => onChange(e.target.value as Platform)} aria-label={label}>
      {PLATFORM_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </SelectInput>
  );
}

// One creator, many platform handles — matches how a creator page actually
// reads (one profile, several platforms rolled up under it), rather than
// creating a separate "creator" per platform. The first row's platform+
// handle creates the creator (POST /api/outlier/creators, which also sets
// its display name); every row after that attaches to that new creator via
// the same endpoint AddPlatformButton already uses.
export function AddCreatorButton({
  variant = "ghost",
  icon = "plus",
  size,
  children = "Add creator",
}: {
  variant?: ButtonVariant;
  icon?: IconName;
  size?: "md" | "sm";
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [rows, setRows] = useState<HandleRow[]>(() => [makeRow()]);
  const [newHandle, setNewHandle] = useState("");
  const [newPlatform, setNewPlatform] = useState<Platform>("TT");
  const [postLimit, setPostLimit] = useState(30);
  const [saving, setSaving] = useState(false);
  const formId = useId();

  const filledRows = rows.filter((r) => r.handle.trim());

  function updateRow(key: number, patch: Partial<HandleRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function removeRow(key: number) {
    setRows((prev) => prev.filter((r) => r.key !== key));
  }

  function addHandleRow() {
    const parsed = parseHandleInput(newHandle);
    const handle = parsed.handle.replace(/^@/, "");
    if (!handle) return;
    setRows((prev) => [...prev, makeRow(parsed.platform ?? newPlatform, handle)]);
    setNewHandle("");
  }

  function reset() {
    setName("");
    setRows([makeRow()]);
    setNewHandle("");
    setPostLimit(30);
  }

  async function handleSubmit(pullAfter: boolean) {
    if (filledRows.length === 0) return;
    setSaving(true);
    const [first, ...rest] = filledRows;
    const createRes = await fetch("/api/outlier/creators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: first.platform, handle: first.handle.trim(), displayName: name.trim() }),
    });
    const createData = await createRes.json().catch(() => null);
    if (!createRes.ok || !createData?.creatorId) {
      setSaving(false);
      toast(createData?.error ?? "Couldn't add that creator.", "error");
      return;
    }
    const creatorId = createData.creatorId as string;
    const attachResults = await Promise.all(
      rest.map(async (row) => {
        const res = await fetch(`/api/outlier/creators/${creatorId}/handles`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platform: row.platform, handle: row.handle.trim() }),
        });
        const data = await res.json().catch(() => null);
        return res.ok && data?.handleId ? { ok: true as const, handleId: data.handleId as string } : { ok: false as const };
      })
    );
    const handleIds = attachResults.filter((r) => r.ok).map((r) => r.handleId);
    const attachFailures = attachResults.length - handleIds.length;

    if (pullAfter) {
      await Promise.all(
        [createData.handleId, ...handleIds].map((handleId) =>
          fetch("/api/outlier/pull", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ handleId, postLimit }),
          }).catch(() => null)
        )
      );
    }

    setSaving(false);
    setOpen(false);
    reset();
    posthog.capture("creator_added", { platforms: filledRows.length - attachFailures, pulled_after: pullAfter });
    if (attachFailures > 0) {
      toast(`Added ${name.trim() || first.handle} — ${attachFailures} platform${attachFailures === 1 ? "" : "s"} couldn't be attached.`, "error");
    } else {
      toast(`Now tracking ${name.trim() || first.handle}${pullAfter ? " — pulling now." : "."}`, "success");
    }
    router.refresh();
  }

  return (
    <>
      <Button variant={variant} size={size} icon={icon} onClick={() => setOpen(true)}>
        {children}
      </Button>
      {open && (
        <OutlierModal
          title="Add creator"
          busy={saving}
          onClose={() => setOpen(false)}
          footer={
            <>
              <ActionButton variant="secondary" disabled={saving || filledRows.length === 0} onClick={() => handleSubmit(false)}>
                Add without pulling
              </ActionButton>
              <ActionButton disabled={saving || filledRows.length === 0} onClick={() => handleSubmit(true)}>
                {saving ? "Adding…" : "Add and pull now"}
              </ActionButton>
            </>
          }
        >
          <Field label="Creator name" htmlFor={`${formId}-name`} hint="Leave empty to use the first handle.">
            <TextInput id={`${formId}-name`} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={filledRows[0]?.handle} />
          </Field>

          <fieldset className={css.group}>
            <legend className={css.legend}>Handles</legend>
            {rows.map((row, i) => (
              <div key={row.key} className={cx(css.handleRow, rows.length === 1 && css.handleRowSingle)}>
                <PlatformSelect value={row.platform} onChange={(p) => updateRow(row.key, { platform: p })} label={`Platform for handle ${i + 1}`} />
                <TextInput value={row.handle} onChange={(e) => updateRow(row.key, { handle: e.target.value.replace(/^@/, "") })} placeholder="@handle" aria-label={`Handle ${i + 1}`} />
                {rows.length > 1 && (
                  <button type="button" onClick={() => removeRow(row.key)} aria-label={`Remove handle ${i + 1}`} className={css.iconButton}>
                    <Icon name="close" size={13} />
                  </button>
                )}
              </div>
            ))}
            <div className={css.handleRow}>
              <PlatformSelect value={newPlatform} onChange={setNewPlatform} label="Platform for another handle" />
              <TextInput
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addHandleRow();
                  }
                }}
                placeholder="Another @handle or profile URL"
                aria-label="Another handle or profile URL"
              />
              <ActionButton variant="secondary" onClick={addHandleRow} disabled={!newHandle.trim()}>
                Add
              </ActionButton>
            </div>
            <p className={css.groupHint}>Handles roll up into one creator page, and each platform is scored against its own median.</p>
          </fieldset>

          <Field label="Posts to pull per platform" htmlFor={`${formId}-limit`} hint="Between 5 and 100.">
            <TextInput
              id={`${formId}-limit`}
              type="number"
              min={5}
              max={100}
              value={postLimit}
              onChange={(e) => setPostLimit(Math.min(100, Math.max(5, Number(e.target.value) || 30)))}
              className={css.number}
            />
          </Field>

          <Callout>The median is each platform&rsquo;s trailing 20 posts. Under 12 posts, a platform is marked thin history and left out of Trends.</Callout>
        </OutlierModal>
      )}
    </>
  );
}

// Tracks another platform for a creator who's already on the watchlist —
// e.g. the same person's Instagram alongside a TikTok already tracked.
export function AddPlatformButton({ creatorId }: { creatorId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("TT");
  const [handle, setHandle] = useState("");
  const [saving, setSaving] = useState(false);
  const formId = useId();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!handle.trim()) return;
    setSaving(true);
    const res = await fetch(`/api/outlier/creators/${creatorId}/handles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, handle: handle.trim() }),
    });
    const data = await res.json().catch(() => null);
    setSaving(false);
    if (res.ok) {
      toast(`Also tracking @${handle.trim()} on ${PLATFORM_LABEL[platform]}.`, "success");
      setOpen(false);
      setHandle("");
      router.refresh();
    } else {
      toast(data?.error ?? "Couldn't add that platform.", "error");
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" icon="plus" onClick={() => setOpen(true)}>
        Platform
      </Button>
      {open && (
        <OutlierModal
          title="Track another platform"
          width={440}
          busy={saving}
          onClose={() => setOpen(false)}
          footer={
            <>
              <ActionButton variant="secondary" onClick={() => setOpen(false)} disabled={saving}>
                Cancel
              </ActionButton>
              <ActionButton type="submit" form={formId} disabled={saving || !handle.trim()}>
                {saving ? "Adding…" : "Add platform"}
              </ActionButton>
            </>
          }
        >
          <form id={formId} onSubmit={handleSubmit} className={css.form}>
            <div className={css.group}>
              <span id={`${formId}-platform-label`} className={css.groupLabel}>
                Platform
              </span>
              <div role="radiogroup" aria-labelledby={`${formId}-platform-label`} className={css.options}>
                {PLATFORM_OPTIONS.map((o) => (
                  <OptionCard key={o.value} name={`${formId}-platform`} checked={platform === o.value} onSelect={() => setPlatform(o.value)} title={o.label} />
                ))}
              </div>
            </div>
            <Field label="Handle or profile URL" htmlFor={`${formId}-handle`} hint="Paste a profile link and the platform is picked for you.">
              <TextInput
                id={`${formId}-handle`}
                autoFocus
                value={handle}
                onChange={(e) => {
                  const parsed = parseHandleInput(e.target.value);
                  if (parsed.platform) {
                    setPlatform(parsed.platform);
                    setHandle(parsed.handle);
                  } else {
                    setHandle(e.target.value);
                  }
                }}
                placeholder="@handle"
              />
            </Field>
          </form>
        </OutlierModal>
      )}
    </>
  );
}

// Pulls one or more handles sequentially — a single handle, every handle a
// creator has, or every handle across the whole watchlist, depending on
// what's passed in.
export function PullHandlesButton({
  handles,
  postLimit,
  variant = "primary",
  size,
  icon,
  children = "Pull now",
}: {
  handles: { id: string; handle: string }[];
  postLimit?: number;
  variant?: ButtonVariant;
  size?: "md" | "sm";
  icon?: IconName;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [pulling, setPulling] = useState(false);

  async function handlePull() {
    if (handles.length === 0) {
      toast("Add a creator to your watchlist first.");
      return;
    }

    // Pulling several handles is the expensive case: Apify bills per result,
    // so say what it will cost (and what has already been used this month)
    // before anything runs.
    if (handles.length > 1) {
      setPulling(true);
      const usageRes = await fetch("/api/outlier/usage")
        .then((r) => r.json())
        .catch(() => null);
      setPulling(false);
      const perHandle = postLimit ?? 30;
      const usage = usageRes?.usage as { usedUsd: number; limitUsd: number; pct: number } | null | undefined;
      const guardPct = (usageRes?.guardPct as number | undefined) ?? 90;
      const usageLine = usage
        ? ` Apify usage this month: $${usage.usedUsd.toFixed(2)} of $${usage.limitUsd.toFixed(2)} (${usage.pct}%).${
            usage.pct >= guardPct ? ` That is past the ${guardPct}% level where scheduled pulls pause.` : ""
          }`
        : "";
      const ok = await confirm({
        title: `Pull ${handles.length} handles?`,
        description: `${handles.length} handles × ${perHandle} posts ≈ ${handles.length * perHandle} results. Apify bills per result, and handles pulled in the last 30 minutes are skipped.${usageLine}`,
        confirmLabel: "Pull",
      });
      if (!ok) return;
    }

    setPulling(true);
    // Up to 4 pulls in flight at once — each is a real Apify scrape, so this
    // stays bounded instead of firing dozens of concurrent requests at once
    // for a large watchlist, while still beating a fully one-at-a-time pull.
    const results = await mapWithConcurrencyLimit(handles, 4, async (h) => {
      const res = await fetch("/api/outlier/pull", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handleId: h.id, postLimit }),
      });
      const data = await res.json().catch(() => null);
      return res.ok
        ? { ok: true as const, newCount: data.newCount ?? 0, autoAnalyzed: Boolean(data.autoAnalyzed), skipped: Boolean(data.skipped) }
        : { ok: false as const };
    });
    const totalNew = results.reduce((sum, r) => sum + (r.ok ? r.newCount : 0), 0);
    const autoAnalyzedCount = results.filter((r) => r.ok && r.autoAnalyzed).length;
    const failures = results.filter((r) => !r.ok).length;
    const skipped = results.filter((r) => r.ok && r.skipped).length;
    setPulling(false);
    if (skipped === results.length) {
      toast(
        handles.length === 1
          ? `@${handles[0].handle} was pulled in the last 30 minutes — skipped to save Apify credit.`
          : `All ${handles.length} handles were pulled in the last 30 minutes — skipped to save Apify credit.`
      );
      return;
    }
    const analyzedSuffix = autoAnalyzedCount > 0 ? ` · top outlier${autoAnalyzedCount === 1 ? "" : "s"} analyzed automatically` : "";
    if (handles.length === 1) {
      if (failures === 0) toast(`Pulled @${handles[0].handle} — ${totalNew} new post${totalNew === 1 ? "" : "s"}${analyzedSuffix}.`, "success");
      else toast(`Couldn't pull @${handles[0].handle}.`, "error");
    } else if (failures === 0) {
      toast(`Pulled ${handles.length} handle${handles.length === 1 ? "" : "s"} — ${totalNew} new posts${analyzedSuffix}.`, "success");
    } else {
      toast(`Pulled with ${failures} failure${failures === 1 ? "" : "s"} — ${totalNew} new posts.`, "error");
    }
    router.refresh();
  }

  return (
    <Button variant={variant} size={size} icon={pulling ? undefined : icon} onClick={handlePull} disabled={pulling}>
      {pulling ? "Pulling…" : children}
    </Button>
  );
}

// Pairs a "how many posts" picker with the pull action — used where fine-
// tuning a pull is worth the extra control (Creator Detail). Other quick
// pull actions (Home's "pull all", a thin-history nudge) just use
// PullHandlesButton with its default limit, since those are meant to be
// one-click, not a decision point.
export function PullWithLimit({ handles }: { handles: { id: string; handle: string }[] }) {
  const [postLimit, setPostLimit] = useState(30);
  const id = useId();

  return (
    <div className={css.pullLimit}>
      <label htmlFor={id} className={css.pullLabel}>
        Posts
      </label>
      <TextInput
        id={id}
        type="number"
        min={5}
        max={100}
        value={postLimit}
        onChange={(e) => setPostLimit(Math.min(100, Math.max(5, Number(e.target.value) || 30)))}
        title="Posts to pull per platform, 5 to 100"
        className={css.pullNumber}
      />
      <PullHandlesButton handles={handles} postLimit={postLimit} icon="refresh" />
    </div>
  );
}

function useRemoveCreator(creatorId: string, handle: string) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [removing, setRemoving] = useState(false);

  async function remove() {
    const confirmed = await confirm({
      title: `Stop tracking @${handle}?`,
      description: "This removes the creator, every platform they're tracked on, and all pulled posts. This can't be undone.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!confirmed) return;
    setRemoving(true);
    const res = await fetch(`/api/outlier/creators/${creatorId}`, { method: "DELETE" });
    setRemoving(false);
    if (res.ok) {
      toast(`Stopped tracking @${handle}.`, "success");
      router.push("/outlier/creators");
      router.refresh();
    } else {
      toast("Couldn't remove that creator.", "error");
    }
  }
  return { remove, removing };
}

export function RemoveCreatorButton({ creatorId, handle }: { creatorId: string; handle: string }) {
  const { remove, removing } = useRemoveCreator(creatorId, handle);
  return (
    <Button variant="danger" size="sm" onClick={remove} disabled={removing}>
      {removing ? "Removing…" : "Remove"}
    </Button>
  );
}

// "More" menu on a creator row. Destructive actions live one step removed,
// here, instead of as a button in every row.
export function CreatorRowMenu({ creatorId, handle }: { creatorId: string; handle: string }) {
  const { remove, removing } = useRemoveCreator(creatorId, handle);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={css.anchor}>
      <button
        type="button"
        className={css.iconButton}
        aria-label={`More actions for @${handle}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        disabled={removing}
      >
        <Icon name="more" size={16} />
      </button>
      {open && (
        <div className={s.menu} role="menu">
          <button
            type="button"
            role="menuitem"
            className={cx(s.menuItem, css.menuDanger)}
            onClick={() => {
              setOpen(false);
              remove();
            }}
          >
            Remove creator
          </button>
        </div>
      )}
    </div>
  );
}

// How often the scheduled pull re-scrapes one handle. "Auto" pulls daily while
// the creator is posting a lot and weekly when they're quiet.
export function HandleCadenceSelect({ handleId, handle, initial }: { handleId: string; handle: string; initial: Cadence }) {
  const toast = useToast();
  const [value, setValue] = useState<Cadence>(initial);

  async function change(next: Cadence) {
    const previous = value;
    setValue(next);
    const res = await fetch(`/api/outlier/handles/${handleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cadence: next }),
    });
    if (!res.ok) {
      setValue(previous);
      const data = await res.json().catch(() => null);
      toast(data?.error ?? "Couldn't change how often that's pulled.", "error");
    }
  }

  return (
    <SelectInput
      value={value}
      onChange={(e) => change(e.target.value as Cadence)}
      aria-label={`How often to pull @${handle}`}
      title="How often the scheduled pull re-scrapes this handle. Auto = daily while they post a lot, weekly when quiet."
      className={css.cadence}
    >
      {CADENCES.map((c) => (
        <option key={c} value={c}>
          {CADENCE_LABEL[c]}
        </option>
      ))}
    </SelectInput>
  );
}

// Removes a single platform from a creator (not the whole creator).
export function RemoveHandleButton({ handleId, handle }: { handleId: string; handle: string }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [removing, setRemoving] = useState(false);

  async function handleRemove() {
    const confirmed = await confirm({
      title: `Stop tracking @${handle}?`,
      description: "This removes this platform and its pulled posts. Other platforms for this creator stay.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!confirmed) return;
    setRemoving(true);
    const res = await fetch(`/api/outlier/handles/${handleId}`, { method: "DELETE" });
    const data = await res.json().catch(() => null);
    setRemoving(false);
    if (res.ok) {
      toast(`Stopped tracking @${handle}.`, "success");
      if (data?.creatorRemoved) router.push("/outlier/creators");
      router.refresh();
    } else {
      toast("Couldn't remove that platform.", "error");
    }
  }

  return (
    <button
      type="button"
      onClick={handleRemove}
      disabled={removing}
      aria-label={`Stop tracking @${handle}`}
      className={css.removeHandle}
    >
      <Icon name="close" size={12} />
    </button>
  );
}

// Generates a repurposed script from each of a creator's top analyzed
// outliers in one pass, using the same single-post repurpose endpoint in a
// loop — matching how PullHandlesButton already handles "one action, many
// targets" rather than needing a separate batch API. Repurposing requires
// a post's transcript/beats to already exist, so only analyzed posts are
// eligible; unanalyzed ones (however high-scoring) are skipped.
export function BatchRepurposeButton({
  posts,
  variant = "ghost",
  size = "sm",
}: {
  posts: Post[];
  variant?: ButtonVariant;
  size?: "md" | "sm";
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const formId = useId();

  const eligible = [...posts]
    .filter((p) => p.analysisStatus === "done")
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  function handleOpen() {
    if (eligible.length === 0) {
      toast("Analyse at least one post first — repurposing borrows its hook and beat structure.");
      return;
    }
    setOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    // eligible is already capped at 3 (see above), so firing these together
    // is a bounded handful of Claude calls, not an open-ended burst.
    const results = await Promise.all(
      eligible.map((post) =>
        fetch(`/api/outlier/posts/${post.id}/repurpose`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: topic.trim() }),
        }).then((res) => res.ok)
      )
    );
    const successCount = results.filter(Boolean).length;
    const failCount = results.length - successCount;
    setGenerating(false);
    setOpen(false);
    setTopic("");
    if (successCount === 0) {
      toast("Couldn't generate any scripts.", "error");
      return;
    }
    toast(
      failCount === 0
        ? `Generated ${successCount} script${successCount === 1 ? "" : "s"} — see Recent repurposes on Home.`
        : `Generated ${successCount} — ${failCount} failed.`,
      failCount === 0 ? "success" : "error"
    );
    router.push("/outlier");
  }

  return (
    <>
      <Button variant={variant} size={size} onClick={handleOpen}>
        Repurpose top {eligible.length > 0 ? eligible.length : 3}
      </Button>
      {open && (
        <OutlierModal
          title={`Repurpose top ${eligible.length} outlier${eligible.length === 1 ? "" : "s"}`}
          width={440}
          busy={generating}
          onClose={() => setOpen(false)}
          footer={
            <>
              <ActionButton variant="secondary" onClick={() => setOpen(false)} disabled={generating}>
                Cancel
              </ActionButton>
              <ActionButton type="submit" form={formId} disabled={generating || !topic.trim()}>
                {generating ? "Writing…" : `Generate ${eligible.length} script${eligible.length === 1 ? "" : "s"}`}
              </ActionButton>
            </>
          }
        >
          <p className={css.lead}>
            One topic, {eligible.length} original script{eligible.length === 1 ? "" : "s"}, each modelled on that post&rsquo;s own hook and beat structure, not a copy of its words.
          </p>
          <form id={formId} onSubmit={handleSubmit} className={css.form}>
            <Field label="Your topic" htmlFor={`${formId}-topic`} hint="What your content is about, in a few words.">
              <TextArea id={`${formId}-topic`} autoFocus value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="For example, budgeting tips for freelancers" rows={3} />
            </Field>
          </form>
        </OutlierModal>
      )}
    </>
  );
}
