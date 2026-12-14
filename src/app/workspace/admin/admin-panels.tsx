"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Disclosure, Switch } from "@/components/app/controls";
import { ActionButton, Callout, Cell, Checkbox, Field, ItemList, Panel, PanelHead, Pill, SelectInput, Table, TableHead, TableRow, TextArea, TextInput, type PillTone } from "@/components/signal/signal-ui";
import a from "./admin-panels.module.css";
import { ORG_PLANS, PLAN_LABEL, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { OVERRIDE_PRESETS, validateOverrides, type EntitlementOverrides } from "@/lib/signal/entitlements";
import { isLiveStatus } from "@/lib/billing/sync";

export type InviteRow = { id: string; email: string; plan: OrgPlan; workspaceName: string | null; status: "pending" | "used" | "expired"; expiresAt: string; createdAt: string; link: string | null };
export type WorkspaceRow = { id: string; name: string; plan: OrgPlan; limitOverride: number | null; workspaceOverride: number | null; overrides: EntitlementOverrides; workspaces: number; workspaceLimit: number | null; used: number; limit: number; members: number; createdAt: string;
  // "Can pay online" (null before migration 0045), and the account's Stripe subscription, if it has one.
  billingOnline: boolean | null;
  subscription: { status: string | null; cancelAt: string | null } | null;
};

export type OutlierPauseState = { paused: boolean; note: string | null; since: string | null; source: "setting" | "environment" | "unreadable" | null };

export type ActiveOrgRow = { id: string; name: string; plan: OrgPlan; members: number; workspaces: number; analyses: number; last: string | null };

const PLANS: OrgPlan[] = ORG_PLANS;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  return { ok: res.ok, data: await res.json().catch(() => null) };
}
const errorText = (d: Record<string, unknown> | null, fallback: string) => (typeof d?.error === "string" ? d.error : fallback);

async function copy(text: string, toast: (m: string, k?: "success" | "error") => void) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Link copied.", "success");
  } catch {
    toast("Couldn’t copy. Select the link and copy it instead.", "error");
  }
}

// ---------------------------------------------------------------------
// Invite a customer
// ---------------------------------------------------------------------
export function InviteCustomerCard() {
  const toast = useToast();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState<OrgPlan>("trial");
  const [name, setName] = useState("");
  const [days, setDays] = useState(14);
  const [send, setSend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ link: string; emailed: boolean; sent: boolean; to: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    const { ok, data } = await call("/api/admin/invites", "POST", { email, plan, workspaceName: name, days, send });
    setBusy(false);
    if (!ok || typeof data?.link !== "string") return toast(errorText(data, "Couldn’t create the invitation."), "error");
    setResult({ link: data.link, emailed: data.emailed === true, sent: send, to: email });
    setEmail("");
    setName("");
    router.refresh();
  }

  return (
    <Panel>
      <PanelHead overline="Invite" title="Invite a customer" sub="They create their own login and a new agency account on the plan you choose. They are never added to yours. The link works once, for that address only." />
      <form onSubmit={submit} className={a.inviteForm}>
        <Field label="Email" htmlFor="inv-email">
          <TextInput id="inv-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@theiragency.com" />
        </Field>
        <Field label="Account name (optional)" htmlFor="inv-name">
          <TextInput id="inv-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Northwind" />
        </Field>
        <Field label="Plan" htmlFor="inv-plan">
          <SelectInput id="inv-plan" value={plan} onChange={(e) => setPlan(e.target.value as OrgPlan)}>
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {PLAN_LABEL[p]}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Link works for" htmlFor="inv-days">
          <SelectInput id="inv-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 14, 30].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </SelectInput>
        </Field>
        <div className={a.formFoot}>
          <Checkbox checked={send} onChange={(e) => setSend(e.target.checked)}>
            Also email it
          </Checkbox>
          <ActionButton type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create invite"}
          </ActionButton>
        </div>
      </form>
      {result && (
        <div className={a.result}>
          <Callout tone="neutral" title={`Invite created for ${result.to}.`}>
            {result.sent ? (result.emailed ? "Email sent." : "The email couldn’t be sent (is email set up?), so send the link yourself.") : "Send them this link."}
          </Callout>
          <div className={a.copyRow}>
            <TextInput readOnly value={result.link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <ActionButton onClick={() => copy(result.link, toast)}>Copy</ActionButton>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Invitations sent
// ---------------------------------------------------------------------
const STATUS_TONE: Record<InviteRow["status"], PillTone> = { pending: "accent", used: "good", expired: "bad" };

export function InvitesCard({ invites }: { invites: InviteRow[] }) {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();

  async function revoke(inv: InviteRow) {
    const ok = await confirm({ title: `Withdraw the invitation to ${inv.email}?`, description: "The link stops working. You can invite them again.", confirmLabel: "Withdraw", danger: true });
    if (!ok) return;
    const { ok: done, data } = await call(`/api/admin/invites/${inv.id}`, "DELETE");
    if (!done) return toast(errorText(data, "Couldn’t withdraw it."), "error");
    router.refresh();
  }

  return (
    <Panel flush>
      <PanelHead overline="Invitations" title={`${invites.length} sent`} />
      {invites.length === 0 ? (
        <p className={a.empty}>No invitations yet.</p>
      ) : (
        <Table label="Invitations sent" columns="minmax(0, 3fr) 110px minmax(0, 1.4fr)">
          <TableHead>
            <Cell header>Invitee</Cell>
            <Cell header>Status</Cell>
            <Cell header />
          </TableHead>
          {invites.map((inv) => (
            <TableRow key={inv.id}>
              <Cell main>
                <span className={a.ellipsis}>{inv.email}</span>
                <small>
                  {PLAN_LABEL[inv.plan]}
                  {inv.workspaceName ? ` · ${inv.workspaceName}` : ""} · sent {fmt(inv.createdAt)}
                  {inv.status === "pending" ? ` · expires ${fmt(inv.expiresAt)}` : ""}
                </small>
              </Cell>
              <Cell>
                <Pill tone={STATUS_TONE[inv.status]}>{inv.status === "pending" ? "Pending" : inv.status === "used" ? "Used" : "Expired"}</Pill>
              </Cell>
              <Cell>
                {inv.link && inv.status === "pending" && (
                  <ActionButton variant="secondary" onClick={() => copy(inv.link!, toast)}>
                    Copy link
                  </ActionButton>
                )}
                {inv.status !== "used" && (
                  <ActionButton variant="dangerLink" onClick={() => revoke(inv)}>
                    Withdraw
                  </ActionButton>
                )}
              </Cell>
            </TableRow>
          ))}
        </Table>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Workspaces: plan and limit
// ---------------------------------------------------------------------
// The account's Stripe subscription as one status pill: what the operator needs before touching its plan.
function subscriptionPill(sub: WorkspaceRow["subscription"]): { tone: PillTone; text: string } | null {
  if (!sub) return null;
  if (sub.status === "past_due") return { tone: "amber", text: "Past due" };
  if (isLiveStatus(sub.status)) return sub.cancelAt ? { tone: "amber", text: `Paying, ends ${fmt(sub.cancelAt)}` } : { tone: "good", text: "Paying" };
  if (sub.status === "incomplete") return { tone: "neutral", text: "Checkout unfinished" };
  return { tone: "neutral", text: "Lapsed" };
}

function WorkspaceLine({ w }: { w: WorkspaceRow }) {
  const toast = useToast();
  const router = useRouter();
  const [plan, setPlan] = useState<OrgPlan>(w.plan);
  const [limit, setLimit] = useState(w.limitOverride === null ? "" : String(w.limitOverride));
  const [busy, setBusy] = useState(false);
  const [cap, setCap] = useState(w.workspaceOverride === null ? "" : String(w.workspaceOverride));
  const initialJson = JSON.stringify(w.overrides, null, 2);
  const [json, setJson] = useState(Object.keys(w.overrides).length ? initialJson : "{}");
  const [online, setOnline] = useState(w.billingOnline === true);
  const paying = !!w.subscription && isLiveStatus(w.subscription.status);
  const pill = subscriptionPill(w.subscription);
  const dirty = (w.billingOnline !== null && online !== w.billingOnline) || plan !== w.plan || limit !== (w.limitOverride === null ? "" : String(w.limitOverride)) || cap !== (w.workspaceOverride === null ? "" : String(w.workspaceOverride)) || json.trim() !== (Object.keys(w.overrides).length ? initialJson : "{}");

  async function save() {
    const trimmed = limit.trim();
    const monthlyLimit = trimmed === "" ? null : Number(trimmed);
    if (monthlyLimit !== null && !Number.isInteger(monthlyLimit)) return toast("The limit must be a whole number, or empty for the plan default.", "error");
    const capTrimmed = cap.trim();
    const maxWorkspaces = capTrimmed === "" ? null : Number(capTrimmed);
    if (maxWorkspaces !== null && !Number.isInteger(maxWorkspaces)) return toast("The workspace cap must be a whole number, or empty for the plan default.", "error");
    let entitlements: unknown;
    try {
      entitlements = JSON.parse(json.trim() || "{}");
    } catch {
      return toast("The overrides aren’t valid JSON.", "error");
    }
    const checked = validateOverrides(entitlements);
    if (!checked.ok) return toast(checked.error, "error");
    setBusy(true);
    const { ok, data } = await call(`/api/admin/workspaces/${w.id}`, "PATCH", { plan, monthlyLimit, maxWorkspaces, entitlements: checked.value, ...(w.billingOnline === null ? {} : { billingOnline: online }) });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn’t save."), "error");
    toast("Saved.", "success");
    router.refresh();
  }

  return (
    <TableRow>
      <Cell main>
        <span className={a.ellipsis}>{w.name}</span>
        <small>
          {w.members} member{w.members === 1 ? "" : "s"} · created {fmt(w.createdAt)}
        </small>
      </Cell>
      <Cell main>
        <span className={a.num}>
          {w.used} / {w.limit} this month
        </span>
        <small>
          {w.workspaces} / {w.workspaceLimit === null ? "no cap" : w.workspaceLimit} workspaces
        </small>
      </Cell>
      <Cell>
        <SelectInput value={plan} onChange={(e) => setPlan(e.target.value as OrgPlan)} disabled={paying} aria-label={paying ? `Plan for ${w.name}, set by their Stripe subscription` : `Plan for ${w.name}`}>
          {PLANS.map((p) => (
            <option key={p} value={p}>
              {PLAN_LABEL[p]}
            </option>
          ))}
        </SelectInput>
      </Cell>
      <Cell>
        <TextInput value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Analyses" inputMode="numeric" aria-label={`Monthly limit for ${w.name}`} />
      </Cell>
      <Cell>
        <TextInput value={cap} onChange={(e) => setCap(e.target.value)} placeholder="Workspaces" inputMode="numeric" aria-label={`Workspace cap for ${w.name}`} />
      </Cell>
      <Cell>
        <ActionButton variant={dirty ? "primary" : "secondary"} onClick={save} disabled={!dirty || busy}>
          {busy ? "Saving…" : "Save"}
        </ActionButton>
      </Cell>
      <Cell wide>
        <div className={a.billingRow}>
          <span className={a.switchLabel}>
            <Switch checked={online} onChange={setOnline} disabled={w.billingOnline === null} label={`Can pay online: ${w.name}`} />
            <span>Can pay online</span>
          </span>
          {pill && <Pill tone={pill.tone}>{pill.text}</Pill>}
          <span className={a.hint}>
            {w.billingOnline === null
              ? "Needs migration 0045 applied in Supabase."
              : paying
                ? "Pays through Stripe, so the plan follows the subscription. Change it from their Billing page or in Stripe."
                : online
                  ? "Their owner sees Choose a plan on Billing and can subscribe."
                  : "Not asked to pay. The plan set here is free until you switch this on."}
          </span>
        </div>
        <Disclosure summary={`Entitlement overrides${Object.keys(w.overrides).length ? ` · ${Object.keys(w.overrides).length} set` : ""}`}>
          <div className={a.overrides}>
            <p className={a.hint}>
              Keys here win over the plan. <code>workspaces</code> and <code>monthlyAnalyses</code> take a number, or <code>null</code> for unlimited. The rest are <code>true</code> or <code>false</code>. Saved with the row above.
            </p>
            <span className={a.presets}>
              {OVERRIDE_PRESETS.map((p) => (
                <ActionButton key={p.id} variant="secondary" onClick={() => setJson(JSON.stringify(p.overrides, null, 2))}>
                  {p.label}
                </ActionButton>
              ))}
            </span>
            <TextArea className={a.json} value={json} onChange={(e) => setJson(e.target.value)} rows={8} spellCheck={false} aria-label={`Entitlement overrides for ${w.name}`} />
          </div>
        </Disclosure>
      </Cell>
    </TableRow>
  );
}

export function WorkspacesCard({ workspaces }: { workspaces: WorkspaceRow[] }) {
  return (
    <Panel flush>
      <PanelHead overline="Accounts" title={`${workspaces.length} accounts`} sub="Each account is one agency, covering all its client workspaces. Leave analyses or workspaces empty to use the plan’s own numbers. Accounts can only subscribe once Can pay online is on." />
      <Table label="Accounts" columns="minmax(0, 2fr) minmax(0, 1.4fr) 130px 90px 100px 84px">
        <TableHead>
          <Cell header>Account</Cell>
          <Cell header>This month</Cell>
          <Cell header>Plan</Cell>
          <Cell header>Analyses</Cell>
          <Cell header>Workspaces</Cell>
          <Cell header />
        </TableHead>
        {workspaces.map((w) => (
          <WorkspaceLine key={`${w.id}:${w.plan}:${w.limitOverride}:${w.workspaceOverride}:${w.billingOnline}:${JSON.stringify(w.overrides)}`} w={w} />
        ))}
      </Table>
      <div className={a.foot}>
        <Disclosure summary="Plan defaults">
          <ul className={a.defaults}>
            {ORG_PLANS.map((p) => (
              <li key={p}>
                <b>{PLAN_LABEL[p]}</b> {PLAN_ANALYSIS_LIMIT[p]} analyses · {PLAN_WORKSPACE_LIMIT[p] ?? "no cap"} workspaces
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Analytics lookup: who is this PostHog id?
// ---------------------------------------------------------------------
type LookupResult =
  | { kind: "person"; id: string; email: string | null; name: string | null; createdAt: string | null; memberships: { organisation: string; role: string }[] }
  | { kind: "organisation"; id: string; name: string; plan: string | null; members: number }
  | { kind: "unknown"; id: string };

export function AnalyticsLookupCard() {
  const toast = useToast();
  const [ids, setIds] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<LookupResult[] | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { ok, data } = await call("/api/admin/analytics-lookup", "POST", { ids });
    setBusy(false);
    if (!ok || !Array.isArray(data?.results)) return toast(errorText(data, "Couldn’t look those up."), "error");
    setResults(data.results as LookupResult[]);
    setNote(data.truncated === true ? "Only the first 2,000 accounts were searched, so an unknown id may still be a real account." : null);
  }

  return (
    <Panel>
      <PanelHead overline="Lookup" title="Who is this PostHog id?" sub="PostHog only holds anonymised ids. Paste a person or organisation id (one per line, up to 50) to see who it is. Nothing is stored and nothing is sent to PostHog." />
      <form onSubmit={submit} className={a.lookupForm}>
        <Field label="PostHog ids" htmlFor="lookup-ids">
          <TextArea id="lookup-ids" className={a.json} rows={3} required value={ids} onChange={(e) => setIds(e.target.value)} placeholder="9f3c…  (person or organisation id)" />
        </Field>
        <div>
          <ActionButton variant="secondary" type="submit" disabled={busy || ids.trim().length === 0}>
            {busy ? "Looking up…" : "Look up"}
          </ActionButton>
        </div>
      </form>
      {results && (
        <div className={a.results}>
          <ItemList
            empty="No ids."
            items={results.map((r) => ({
              key: r.id,
              label: (
                <span className={a.result1}>
                  <code className={a.code}>{r.id}</code>
                  {r.kind === "person" && (
                    <span>
                      {r.name ? `${r.name} · ` : ""}
                      {r.email ?? "No email on record"}
                      {r.memberships.length > 0 ? ` · ${r.memberships.map((m) => `${m.organisation} (${m.role})`).join(", ")}` : " · No organisation"}
                      {r.createdAt ? ` · joined ${fmt(r.createdAt)}` : ""}
                    </span>
                  )}
                  {r.kind === "organisation" && (
                    <span>
                      Organisation: {r.name}
                      {r.plan ? ` · ${r.plan} plan` : ""} · {r.members} member{r.members === 1 ? "" : "s"}
                    </span>
                  )}
                  {r.kind === "unknown" && <span className={a.muted}>No matching person or organisation. It may belong to a deleted account, or to a different salt.</span>}
                </span>
              ),
            }))}
          />
          {note && <p className={a.hint}>{note}</p>}
        </div>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Busiest organisations, from the analyses themselves
// ---------------------------------------------------------------------
export function ActiveOrganisationsCard({ rows, truncated }: { rows: ActiveOrgRow[]; truncated: boolean }) {
  return (
    <Panel flush>
      <PanelHead overline="Activity" title="Most active organisations" sub="Analyses in the last 30 days, counted the same way plan limits are (failed analyses excluded). Only you can see this. PostHog never receives these names." />
      {rows.length === 0 ? (
        <p className={a.empty}>No analyses in the last 30 days yet.</p>
      ) : (
        <Table label="Organisations ranked by analyses in the last 30 days" columns="minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 0.9fr) minmax(0, 1.1fr)">
          <TableHead>
            <Cell header>Organisation</Cell>
            <Cell header>Plan</Cell>
            <Cell header>Analyses (30 days)</Cell>
            <Cell header>Members</Cell>
            <Cell header>Workspaces</Cell>
            <Cell header>Last analysis</Cell>
          </TableHead>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <Cell main>
                <span className={a.ellipsis}>{r.name}</span>
              </Cell>
              <Cell>{PLAN_LABEL[r.plan]}</Cell>
              <Cell>
                <span className={a.num}>{r.analyses}</span>
              </Cell>
              <Cell>{r.members}</Cell>
              <Cell>{r.workspaces}</Cell>
              <Cell>{r.last ? fmt(r.last) : "—"}</Cell>
            </TableRow>
          ))}
        </Table>
      )}
      {truncated && <p className={a.foot}>More than 5,000 analyses in the period, so the ranking uses the most recent 5,000.</p>}
    </Panel>
  );
}

// ---------------------------------------------------------------------
// Pause Outlier pulls
// ---------------------------------------------------------------------
// The operator's switch for the paid Apify scrape. While it is on, the daily schedule, "Pull now" and the on-demand fetch of a TikTok video
// all stop; what is already in Outlier is untouched. The optional note is shown to people who try to pull.
export function OutlierPullsCard({ initial }: { initial: OutlierPauseState }) {
  const toast = useToast();
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [note, setNote] = useState(initial.note ?? "");
  const [busy, setBusy] = useState(false);
  const forced = state.source === "environment";

  async function save(paused: boolean) {
    setBusy(true);
    const { ok, data } = await call("/api/admin/outlier-pause", "PUT", { paused, note });
    setBusy(false);
    if (!ok || typeof data?.paused !== "boolean") return toast(errorText(data, "Couldn’t save that."), "error");
    setState(data as unknown as OutlierPauseState);
    toast(paused ? "Outlier pulls are paused." : "Outlier pulls are running again.", "success");
    router.refresh();
  }

  return (
    <Panel>
      <PanelHead
        overline="Outlier"
        title="Pause fetching posts"
        sub="Stops every scheduled and manual pull, and the on-demand video fetch for TikTok transcripts, so no Apify spend while it is on. Posts, scores and analyses already in Outlier are unchanged."
        action={<Pill tone={state.paused ? "amber" : "good"}>{state.paused ? "Paused" : "Running"}</Pill>}
      />
      <div className={a.lookupForm}>
        <div className={a.pauseRow}>
          <Switch checked={state.paused} disabled={busy || forced} label="Pause Outlier pulls" onChange={(next) => void save(next)} />
          <span>{state.paused ? "Pulls are paused" : "Pulls are running"}</span>
        </div>
        {forced && (
          <Callout tone="amber" title="Paused from the server settings">
            OUTLIER_PULLS_PAUSED is set in the server environment, which overrides this switch. Remove it there and redeploy to resume.
          </Callout>
        )}
        {state.source === "unreadable" && (
          <Callout tone="amber" title="Held while the setting can’t be read">
            The pause setting couldn’t be read from the database, so pulls are held for safety. This clears once it can.
          </Callout>
        )}
        <Field label="Message shown to people who try to pull" htmlFor="pause-note" hint="Optional. Shown after the standard line, for example when pulls are expected back.">
          <TextInput id="pause-note" maxLength={300} value={note} disabled={busy || forced} onChange={(e) => setNote(e.target.value)} placeholder="We expect to resume on Monday." />
        </Field>
        {state.paused && !forced && (
          <div>
            <ActionButton variant="secondary" disabled={busy || note.trim() === (state.note ?? "")} onClick={() => void save(true)}>
              {busy ? "Saving…" : "Save message"}
            </ActionButton>
          </div>
        )}
        {state.paused && state.since && <p className={a.muted}>Paused since {fmt(state.since)}.</p>}
      </div>
    </Panel>
  );
}
