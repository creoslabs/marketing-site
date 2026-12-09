"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button, Card, CardHead, Chip, Mono, appStyles as s } from "@/components/app/ui";
import { ORG_PLANS, PLAN_LABEL, type OrgPlan } from "@/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT, PLAN_WORKSPACE_LIMIT } from "@/lib/signal/plans";
import { OVERRIDE_PRESETS, validateOverrides, type EntitlementOverrides } from "@/lib/signal/entitlements";

export type InviteRow = { id: string; email: string; plan: OrgPlan; workspaceName: string | null; status: "pending" | "used" | "expired"; expiresAt: string; createdAt: string; link: string | null };
export type WorkspaceRow = { id: string; name: string; plan: OrgPlan; limitOverride: number | null; workspaceOverride: number | null; overrides: EntitlementOverrides; workspaces: number; workspaceLimit: number | null; used: number; limit: number; members: number; createdAt: string };

export type ActiveOrgRow = { id: string; name: string; plan: OrgPlan; members: number; workspaces: number; analyses: number; last: string | null };

const PLANS: OrgPlan[] = ORG_PLANS;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const field = { display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" } as const;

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
    <Card style={{ padding: 24, gap: 16 }}>
      <CardHead label="Invite a customer" />
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
        They create their own login and a new agency account on the plan you choose. They are never added to yours. The link works once, for that address only.
      </span>
      <form onSubmit={submit} style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-end" }}>
        <label style={{ ...field, flex: "2 1 240px" }}>
          Email
          <input className={s.input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@theiragency.com" />
        </label>
        <label style={{ ...field, flex: "1 1 160px" }}>
          Account name (optional)
          <input className={s.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Northwind" />
        </label>
        <label style={field}>
          Plan
          <select className={s.input} value={plan} onChange={(e) => setPlan(e.target.value as OrgPlan)}>
            {PLANS.map((p) => (
              <option key={p} value={p}>
                {PLAN_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
        <label style={field}>
          Link works for
          <select className={s.input} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[7, 14, 30].map((d) => (
              <option key={d} value={d}>
                {d} days
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, paddingBottom: 10 }}>
          <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />
          Also email it
        </label>
        <Button variant="primary" type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create invite"}
        </Button>
      </form>
      {result && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: 14, borderRadius: "var(--ws-radius)", background: "var(--ws-surface-header)" }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>
            Invite created for {result.to}.{" "}
            {result.sent && (result.emailed ? "Email sent." : "The email couldn’t be sent (is email set up?), so send the link yourself.")}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <input className={s.input} readOnly value={result.link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" style={{ flex: 1, minWidth: 0 }} />
            <Button variant="primary" onClick={() => copy(result.link, toast)}>
              Copy
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Invitations sent
// ---------------------------------------------------------------------
const STATUS_CHIP = { pending: "soft", used: "outline", expired: "fail" } as const;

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
    <Card style={{ padding: 24, gap: 6 }}>
      <CardHead label={`Invitations · ${invites.length}`} />
      {invites.length === 0 ? (
        <span style={{ fontSize: 14, color: "var(--ws-ink-45)" }}>No invitations yet.</span>
      ) : (
        invites.map((inv) => (
          <div key={inv.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
            <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{inv.email}</span>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {PLAN_LABEL[inv.plan]}
                {inv.workspaceName ? ` · ${inv.workspaceName}` : ""} · sent {fmt(inv.createdAt)}
                {inv.status === "pending" ? ` · expires ${fmt(inv.expiresAt)}` : ""}
              </span>
            </div>
            <Chip variant={STATUS_CHIP[inv.status]}>{inv.status}</Chip>
            {inv.link && inv.status === "pending" && (
              <Button variant="ghost" onClick={() => copy(inv.link!, toast)}>
                Copy link
              </Button>
            )}
            {inv.status !== "used" && (
              <Button variant="linkDanger" onClick={() => revoke(inv)}>
                Withdraw
              </Button>
            )}
          </div>
        ))
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Workspaces: plan and limit
// ---------------------------------------------------------------------
function WorkspaceLine({ w }: { w: WorkspaceRow }) {
  const toast = useToast();
  const router = useRouter();
  const [plan, setPlan] = useState<OrgPlan>(w.plan);
  const [limit, setLimit] = useState(w.limitOverride === null ? "" : String(w.limitOverride));
  const [busy, setBusy] = useState(false);
  const [cap, setCap] = useState(w.workspaceOverride === null ? "" : String(w.workspaceOverride));
  const initialJson = JSON.stringify(w.overrides, null, 2);
  const [json, setJson] = useState(Object.keys(w.overrides).length ? initialJson : "{}");
  const dirty = plan !== w.plan || limit !== (w.limitOverride === null ? "" : String(w.limitOverride)) || cap !== (w.workspaceOverride === null ? "" : String(w.workspaceOverride)) || json.trim() !== (Object.keys(w.overrides).length ? initialJson : "{}");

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
    const { ok, data } = await call(`/api/admin/workspaces/${w.id}`, "PATCH", { plan, monthlyLimit, maxWorkspaces, entitlements: checked.value });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn’t save."), "error");
    toast("Saved.", "success");
    router.refresh();
  }

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
      <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{w.name}</span>
        <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
          {w.members} member{w.members === 1 ? "" : "s"} · created {fmt(w.createdAt)}
        </span>
      </div>
      <span className={s.mono} style={{ fontSize: 12, minWidth: 110 }}>
        {w.used} / {w.limit} this month
        <br />
        {w.workspaces} / {w.workspaceLimit === null ? "no cap" : w.workspaceLimit} workspaces
      </span>
      <select className={s.input} value={plan} onChange={(e) => setPlan(e.target.value as OrgPlan)} aria-label={`Plan for ${w.name}`}>
        {PLANS.map((p) => (
          <option key={p} value={p}>
            {PLAN_LABEL[p]}
          </option>
        ))}
      </select>
      <input className={s.input} value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Analyses" inputMode="numeric" aria-label={`Monthly limit for ${w.name}`} style={{ width: 110 }} />
      <input className={s.input} value={cap} onChange={(e) => setCap(e.target.value)} placeholder="Workspaces" inputMode="numeric" aria-label={`Workspace cap for ${w.name}`} style={{ width: 120 }} />
      <Button variant={dirty ? "primary" : "ghost"} onClick={save} disabled={!dirty || busy}>
        {busy ? "Saving…" : "Save"}
      </Button>
      <details style={{ flexBasis: "100%" }}>
        <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--ws-ink-60)" }}>
          Entitlement overrides{Object.keys(w.overrides).length ? ` · ${Object.keys(w.overrides).length} set` : ""}
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 8 }}>
          <span style={{ fontSize: 12, color: "var(--ws-ink-45)", lineHeight: 1.45 }}>
            Keys here win over the plan. <code>workspaces</code> and <code>monthlyAnalyses</code> take a number, or <code>null</code> for unlimited. The rest are <code>true</code> or <code>false</code>. Saved with the row above.
          </span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {OVERRIDE_PRESETS.map((p) => (
              <Button key={p.id} variant="ghost" size="sm" onClick={() => setJson(JSON.stringify(p.overrides, null, 2))}>
                {p.label}
              </Button>
            ))}
          </span>
          <textarea className={s.input} value={json} onChange={(e) => setJson(e.target.value)} rows={8} spellCheck={false} aria-label={`Entitlement overrides for ${w.name}`} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }} />
        </div>
      </details>
    </div>
  );
}

export function WorkspacesCard({ workspaces }: { workspaces: WorkspaceRow[] }) {
  return (
    <Card style={{ padding: 24, gap: 6 }}>
      <CardHead label={`Accounts · ${workspaces.length}`} />
      <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
        Each account is one agency, covering all its client workspaces. Leave the analyses or workspaces box empty to use the plan’s own numbers: {ORG_PLANS.map((p) => `${PLAN_LABEL[p]} ${PLAN_ANALYSIS_LIMIT[p]} analyses / ${PLAN_WORKSPACE_LIMIT[p] ?? "no cap"} workspaces`).join(" · ")}.
      </Mono>
      {workspaces.map((w) => (
        <WorkspaceLine key={`${w.id}:${w.plan}:${w.limitOverride}:${w.workspaceOverride}:${JSON.stringify(w.overrides)}`} w={w} />
      ))}
    </Card>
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
    <Card style={{ padding: 24, gap: 16 }}>
      <CardHead label="Analytics lookup" />
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
        PostHog only holds anonymised ids. Paste a person or organisation id from PostHog (one per line, up to 50) to see who it is. Nothing is stored and nothing is sent to PostHog.
      </span>
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <textarea className={s.input} rows={3} required value={ids} onChange={(e) => setIds(e.target.value)} placeholder="9f3c…  (person or organisation id)" style={{ fontFamily: "var(--font-mono, monospace)", fontSize: 13 }} aria-label="PostHog ids" />
        <div>
          <Button type="submit" disabled={busy || ids.trim().length === 0}>
            {busy ? "Looking up…" : "Look up"}
          </Button>
        </div>
      </form>
      {results && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {results.map((r) => (
            <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: 4, paddingTop: 10, borderTop: "1px solid var(--ws-ink-10, rgba(255,255,255,0.1))" }}>
              <Mono>{r.id}</Mono>
              {r.kind === "person" && (
                <span style={{ fontSize: 14 }}>
                  {r.name ? `${r.name} · ` : ""}
                  {r.email ?? "No email on record"}
                  {r.memberships.length > 0 ? ` · ${r.memberships.map((m) => `${m.organisation} (${m.role})`).join(", ")}` : " · No organisation"}
                  {r.createdAt ? ` · joined ${fmt(r.createdAt)}` : ""}
                </span>
              )}
              {r.kind === "organisation" && (
                <span style={{ fontSize: 14 }}>
                  Organisation: {r.name}
                  {r.plan ? ` · ${r.plan} plan` : ""} · {r.members} member{r.members === 1 ? "" : "s"}
                </span>
              )}
              {r.kind === "unknown" && <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>No matching person or organisation. It may belong to a deleted account, or to a different salt.</span>}
            </div>
          ))}
          {note && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>{note}</span>}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Busiest organisations, from the analyses themselves
// ---------------------------------------------------------------------
export function ActiveOrganisationsCard({ rows, truncated }: { rows: ActiveOrgRow[]; truncated: boolean }) {
  return (
    <Card style={{ padding: 24, gap: 16 }}>
      <CardHead label="Most active organisations" />
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
        Analyses in the last 30 days, counted the same way plan limits are (failed analyses excluded). Only you can see this. PostHog never receives these names.
      </span>
      {rows.length === 0 ? (
        <span style={{ fontSize: 14, color: "var(--ws-ink-60)" }}>No analyses in the last 30 days yet.</span>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <caption style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Organisations ranked by analyses in the last 30 days</caption>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--ws-ink-60)", fontSize: 12 }}>
                <th scope="col" style={{ padding: "6px 8px 6px 0", fontWeight: 500 }}>Organisation</th>
                <th scope="col" style={{ padding: "6px 8px", fontWeight: 500 }}>Plan</th>
                <th scope="col" style={{ padding: "6px 8px", fontWeight: 500, textAlign: "right" }}>Analyses (30 days)</th>
                <th scope="col" style={{ padding: "6px 8px", fontWeight: 500, textAlign: "right" }}>Members</th>
                <th scope="col" style={{ padding: "6px 8px", fontWeight: 500, textAlign: "right" }}>Workspaces</th>
                <th scope="col" style={{ padding: "6px 0 6px 8px", fontWeight: 500, textAlign: "right" }}>Last analysis</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid var(--ws-ink-10, rgba(255,255,255,0.1))" }}>
                  <th scope="row" style={{ padding: "10px 8px 10px 0", fontWeight: 500, textAlign: "left" }}>{r.name}</th>
                  <td style={{ padding: "10px 8px" }}>{PLAN_LABEL[r.plan]}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.analyses}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.members}</td>
                  <td style={{ padding: "10px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{r.workspaces}</td>
                  <td style={{ padding: "10px 0 10px 8px", textAlign: "right" }}>{r.last ? fmt(r.last) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {truncated && <span style={{ fontSize: 13, color: "var(--ws-ink-60)" }}>More than 5,000 analyses in the period, so the ranking uses the most recent 5,000.</span>}
    </Card>
  );
}
