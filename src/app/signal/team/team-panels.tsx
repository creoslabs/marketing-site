"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button, Card, CardHead, Chip, Mono, appStyles as s } from "@/components/app/ui";
import { cleanName, MAX_CLIENT_NAME, type SignalClient } from "../data";
import { ROLES, ROLE_BLURB, ROLE_LABEL, can, canChangeRole, canRemoveMember, invitableRoles, type Role } from "@/lib/signal/roles";
import type { Member, PendingInvite } from "@/lib/signal/team";
import { REPORT_MODES, PLAN_LABEL, MAX_CONTACT, MAX_FOOTER, SIGNAL_ACCENT, type OrgPlan, type ReportMode, type ReportPrefs } from "../report-branding";

const MAX_LOGO_BYTES = 1_000_000;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

async function call(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  return { ok: res.ok, data: await res.json().catch(() => null) };
}

const errorText = (data: Record<string, unknown> | null, fallback: string) => (typeof data?.error === "string" ? data.error : fallback);

// ---------------------------------------------------------------------
// Workspace: name, logo, and switching between workspaces
// ---------------------------------------------------------------------

export function WorkspaceCard({
  orgId,
  name: initialName,
  logoUrl: initialLogoUrl,
  role,
  workspaces,
}: {
  orgId: string;
  name: string;
  logoUrl: string | null;
  role: Role;
  workspaces: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const canEdit = can.manageTeam(role);
  const [name, setName] = useState(initialName);
  const [savedName, setSavedName] = useState(initialName);
  const [logoUrl, setLogoUrl] = useState<string | null>(initialLogoUrl);
  const [busy, setBusy] = useState(false);

  async function saveName() {
    const cleaned = cleanName(name, 60);
    if (!cleaned) return;
    setBusy(true);
    const { ok, data } = await call("/api/signal/team/org", "PATCH", { name: cleaned });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn't rename the account."), "error");
    setSavedName(cleaned);
    setName(cleaned);
    toast("Account renamed.", "success");
    router.refresh();
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return toast("Use a PNG, JPG, WebP or SVG image.", "error");
    if (file.size > MAX_LOGO_BYTES) return toast("That logo is over 1 MB — use a smaller file.", "error");
    setBusy(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to upload a logo.");
      const ext = file.type === "image/svg+xml" ? "svg" : (file.name.split(".").pop() ?? "png").toLowerCase().replace("jpeg", "jpg");
      const path = `${user.id}/org-logo/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("signal-assets").upload(path, file, { contentType: file.type });
      if (error) throw error;
      const { ok, data } = await call("/api/signal/team/org", "PATCH", { logoPath: path });
      if (!ok) throw new Error(errorText(data, "Couldn't save the logo."));
      setLogoUrl(URL.createObjectURL(file));
      toast("Logo updated.", "success");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't upload the logo.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function removeLogo() {
    setBusy(true);
    const { ok, data } = await call("/api/signal/team/org", "PATCH", { logoPath: null });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn't remove the logo."), "error");
    setLogoUrl(null);
    router.refresh();
  }

  async function switchTo(id: string) {
    const { ok, data } = await call("/api/signal/team/switch", "POST", { orgId: id });
    if (!ok) return toast(errorText(data, "Couldn't switch account."), "error");
    router.push("/signal");
    router.refresh();
  }

  return (
    <Card style={{ gap: 18 }}>
      <CardHead label="Organisation" right={<Chip variant="soft">{ROLE_LABEL[role]}</Chip>} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 260px" }}>
          <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
            Name
          </Mono>
          <span style={{ display: "flex", gap: 8 }}>
            <input className={s.input} value={name} maxLength={60} disabled={!canEdit} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
            {canEdit && name.trim() !== savedName && (
              <Button variant="primary" onClick={saveName} disabled={busy || !cleanName(name, 60)}>
                Save
              </Button>
            )}
          </span>
        </label>

        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
            Logo · used on PDFs and shared reports
          </Mono>
          <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 120, height: 44, borderRadius: "var(--ws-radius-sm)", background: "var(--ws-surface-header)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a signed Storage URL or local preview, not a static asset next/image can optimize
                <img src={logoUrl} alt="Account logo" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
              ) : (
                <span style={{ fontSize: 11, color: "var(--ws-ink-45)" }}>No logo</span>
              )}
            </span>
            {canEdit && (
              <>
                <label className={`${s.btn} ${s.btnSm} ${s.btnGhost}`} style={{ cursor: busy ? "default" : "pointer" }}>
                  {logoUrl ? "Replace" : "Upload"}
                  <input type="file" accept={LOGO_TYPES.join(",")} disabled={busy} style={{ display: "none" }} onChange={(e) => uploadLogo(e.target.files?.[0])} />
                </label>
                {logoUrl && (
                  <Button variant="link" size="sm" onClick={removeLogo} disabled={busy}>
                    Remove
                  </Button>
                )}
              </>
            )}
          </span>
        </div>
      </div>

      {workspaces.length > 1 && (
        <label style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 320 }}>
          <Mono className={s.cardLabel} style={{ fontSize: 9 }}>
            You’re in {workspaces.length} organisations
          </Mono>
          <select className={s.input} value={orgId} onChange={(e) => switchTo(e.target.value)} aria-label="Switch organisation">
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------

export function MembersCard({ members, myId, myRole }: { members: Member[]; myId: string; myRole: Role }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function changeRole(member: Member, role: Role) {
    setBusyId(member.userId);
    const { ok, data } = await call(`/api/signal/team/members/${member.userId}`, "PATCH", { role });
    setBusyId(null);
    if (!ok) return toast(errorText(data, "Couldn't change that role."), "error");
    toast(`${member.name} is now ${ROLE_LABEL[role].toLowerCase()}.`, "success");
    router.refresh();
  }

  async function remove(member: Member) {
    const self = member.userId === myId;
    const ok = await confirm({
      title: self ? "Leave this organisation?" : `Remove ${member.name}?`,
      description: self
        ? "You’ll lose access to its creative and reports. Your uploads stay with the account."
        : "They’ll lose access straight away. Their uploads stay with the account.",
      confirmLabel: self ? "Leave" : "Remove",
      danger: true,
    });
    if (!ok) return;
    setBusyId(member.userId);
    const result = await call(`/api/signal/team/members/${member.userId}`, "DELETE");
    setBusyId(null);
    if (!result.ok) return toast(errorText(result.data, "Couldn't remove them."), "error");
    if (self) router.push("/signal");
    router.refresh();
  }

  return (
    <Card style={{ gap: 6 }}>
      <CardHead
        label={`Members · ${members.length}`}
        right={
          <Mono className={s.cardLabel} style={{ fontSize: 10 }}>
            Roles
          </Mono>
        }
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12, color: "var(--ws-ink-45)", paddingBottom: 6 }}>
        {ROLES.map((r) => (
          <span key={r}>
            <b style={{ color: "var(--ws-ink-60)" }}>{ROLE_LABEL[r]}</b> — {ROLE_BLURB[r]}
          </span>
        ))}
      </div>
      {members.map((m) => {
        const self = m.userId === myId;
        const choices = ROLES.filter((r) => r === m.role || canChangeRole(myRole, m.role, r, self));
        const editable = choices.length > 1;
        return (
          <div key={m.userId} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid var(--ws-hairline)" }}>
            <span style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                {m.name}
                {self ? " (you)" : ""}
              </span>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)", overflow: "hidden", textOverflow: "ellipsis" }}>{m.email}</span>
            </span>
            {editable ? (
              <select className={s.input} value={m.role} disabled={busyId === m.userId} onChange={(e) => changeRole(m, e.target.value as Role)} aria-label={`Role for ${m.name}`} style={{ width: "auto" }}>
                {choices.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            ) : (
              <Chip variant="outline">{ROLE_LABEL[m.role]}</Chip>
            )}
            {canRemoveMember(myRole, m.role, self) && (
              <Button variant="linkDanger" size="sm" onClick={() => remove(m)} disabled={busyId === m.userId}>
                {self ? "Leave" : "Remove"}
              </Button>
            )}
          </div>
        );
      })}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------

// Module-level so render stays pure (the lint rule flags Date.now() inside a component).
const nowMs = () => Date.now();

function expiresIn(iso: string) {
  const days = Math.max(0, Math.ceil((new Date(iso).getTime() - nowMs()) / (24 * 60 * 60 * 1000)));
  return days <= 1 ? "expires today" : `expires in ${days} days`;
}

export function InviteCard({ myRole, pending: initialPending }: { myRole: Role; pending: PendingInvite[] }) {
  const router = useRouter();
  const toast = useToast();
  const roles = invitableRoles(myRole);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Exclude<Role, "owner">>(roles.includes("member") ? "member" : (roles[0] as Exclude<Role, "owner">));
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(initialPending);

  async function send() {
    setBusy(true);
    const { ok, data } = await call("/api/signal/team/invites", "POST", { email, role });
    setBusy(false);
    if (!ok || !data?.invite) return toast(errorText(data, "Couldn't send the invitation."), "error");
    const invite = data.invite as PendingInvite;
    setPending((prev) => [invite, ...prev.filter((p) => p.id !== invite.id)]);
    setEmail("");
    toast(data.emailSent ? `Invitation sent to ${invite.email}.` : "Invitation created — email isn’t set up, so copy the link and send it yourself.", data.emailSent ? "success" : "info");
    router.refresh();
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast("Invitation link copied.", "success");
    } catch {
      toast("Couldn’t copy — select the link instead.", "error");
    }
  }

  async function revoke(id: string) {
    const { ok, data } = await call(`/api/signal/team/invites/${id}`, "DELETE");
    if (!ok) return toast(errorText(data, "Couldn't cancel that invitation."), "error");
    setPending((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <Card style={{ gap: 14 }}>
      <CardHead label="Invite someone" />
      <span style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          className={s.input}
          type="email"
          value={email}
          placeholder="name@agency.com"
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && email.trim()) send();
          }}
          aria-label="Email address to invite"
          style={{ flex: "1 1 240px", minWidth: 0 }}
        />
        <select className={s.input} value={role} onChange={(e) => setRole(e.target.value as Exclude<Role, "owner">)} aria-label="Role" style={{ width: "auto" }}>
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        <Button variant="primary" onClick={send} disabled={busy || !email.trim()}>
          {busy ? "Sending…" : "Send invitation"}
        </Button>
      </span>
      <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
        They’ll need to sign in with this exact email address to accept. {ROLE_BLURB[role]}
      </span>

      {pending.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Mono className={s.cardLabel} style={{ fontSize: 10, paddingBottom: 6 }}>
            Waiting to accept · {pending.length}
          </Mono>
          {pending.map((p) => (
            <div key={p.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid var(--ws-hairline)" }}>
              <span style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{p.email}</span>
                <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                  {ROLE_LABEL[p.role]} · {expiresIn(p.expiresAt)}
                </span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => copy(p.link)}>
                Copy link
              </Button>
              <Button variant="linkDanger" size="sm" onClick={() => revoke(p.id)}>
                Cancel
              </Button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------

export function ClientsCard({ clients: initial, archived: initialArchived, role, limit }: { clients: SignalClient[]; archived: SignalClient[]; role: Role; limit: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [clients, setClients] = useState(initial);
  const [archived, setArchived] = useState(initialArchived);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const canManage = can.manageClients(role);
  // The plan's cap on client workspaces (null: none).
  const atCap = limit !== null && clients.length >= limit;

  async function add() {
    const name = cleanName(newName, MAX_CLIENT_NAME);
    if (!name) return;
    setBusy(true);
    const { ok, data } = await call("/api/signal/clients", "POST", { name });
    setBusy(false);
    if (!ok || !data?.client) return toast(errorText(data, "Couldn't add that workspace."), "error");
    const client = data.client as SignalClient;
    setClients((prev) => (prev.some((c) => c.id === client.id) ? prev : [...prev, client].sort((a, b) => a.name.localeCompare(b.name))));
    setNewName("");
    router.refresh();
  }

  async function rename(id: string) {
    const name = cleanName(editName, MAX_CLIENT_NAME);
    if (!name) return;
    setBusy(true);
    const { ok, data } = await call(`/api/signal/clients/${id}`, "PATCH", { name });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn't rename that workspace."), "error");
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)).sort((a, b) => a.name.localeCompare(b.name)));
    setEditing(null);
    router.refresh();
  }

  // Archiving is the everyday way to retire a client: nothing is deleted, the
  // workspace leaves the switcher and the plan's count, and it can be restored.
  async function archive(client: SignalClient) {
    const ok = await confirm({
      title: `Archive ${client.name}?`,
      description: `It leaves your workspace list and stops counting towards your plan. Its ${client.assetCount} creative${client.assetCount === 1 ? "" : "s"}, reports and history are kept, and you can restore it at any time.`,
      confirmLabel: "Archive workspace",
    });
    if (!ok) return;
    const result = await call(`/api/signal/clients/${client.id}`, "PATCH", { archived: true });
    if (!result.ok) return toast(errorText(result.data, "Couldn't archive that workspace."), "error");
    setClients((prev) => prev.filter((c) => c.id !== client.id));
    setArchived((prev) => [...prev, client].sort((a, b) => a.name.localeCompare(b.name)));
    router.refresh();
  }

  async function restore(client: SignalClient) {
    const result = await call(`/api/signal/clients/${client.id}`, "PATCH", { archived: false });
    if (!result.ok) return toast(errorText(result.data, "Couldn't restore that workspace."), "error");
    setArchived((prev) => prev.filter((c) => c.id !== client.id));
    setClients((prev) => [...prev, client].sort((a, b) => a.name.localeCompare(b.name)));
    toast(`${client.name} is back in your workspaces.`, "success");
    router.refresh();
  }

  async function remove(client: SignalClient) {
    if (client.assetCount > 0) {
      toast(`${client.name} still has ${client.assetCount} creative${client.assetCount === 1 ? "" : "s"} in it. Delete ${client.assetCount === 1 ? "that" : "those"} first.`, "error");
      return;
    }
    const ok = await confirm({
      title: `Delete ${client.name}?`,
      description: "It has no creative in it.",
      confirmLabel: "Delete workspace",
      danger: true,
    });
    if (!ok) return;
    const result = await call(`/api/signal/clients/${client.id}`, "DELETE");
    if (!result.ok) return toast(errorText(result.data, "Couldn't delete that workspace."), "error");
    setClients((prev) => prev.filter((c) => c.id !== client.id));
    router.refresh();
  }

  return (
    <Card style={{ gap: 6 }}>
      <span id="workspaces" style={{ scrollMarginTop: 120 }} />
      <CardHead label={limit === null ? `Workspaces · ${clients.length}` : `Workspaces · ${clients.length} of ${limit}`} />
      <span style={{ fontSize: 13, color: "var(--ws-ink-45)", lineHeight: 1.45, paddingBottom: 6 }}>
        Each client has its own workspace. Its creative, reports and history are kept together, and the library shows one workspace at a time.
      </span>
      {clients.length === 0 && <span style={{ fontSize: 14, color: "var(--ws-ink-60)", padding: "6px 0" }}>No workspaces yet. Add one below, or when you upload.</span>}
      {clients.map((c) => (
        <div key={c.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "11px 0", borderTop: "1px solid var(--ws-hairline)" }}>
          {editing === c.id ? (
            <span style={{ display: "flex", gap: 8, flex: "1 1 240px" }}>
              <input
                autoFocus
                className={s.input}
                value={editName}
                maxLength={MAX_CLIENT_NAME}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") rename(c.id);
                  if (e.key === "Escape") setEditing(null);
                }}
                aria-label={`New name for ${c.name}`}
                style={{ flex: 1, minWidth: 0 }}
              />
              <Button variant="primary" size="sm" onClick={() => rename(c.id)} disabled={busy}>
                Save
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </span>
          ) : (
            <>
              <Link href={`/signal?client=${encodeURIComponent(c.id)}`} style={{ flex: "1 1 200px", fontSize: 14, fontWeight: 700 }}>
                {c.name}
              </Link>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {c.assetCount} asset{c.assetCount === 1 ? "" : "s"}
              </span>
              {canManage && (
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setEditing(c.id);
                    setEditName(c.name);
                  }}
                >
                  Rename
                </Button>
              )}
              {canManage && (
                <Button variant="link" size="sm" onClick={() => archive(c)}>
                  Archive
                </Button>
              )}
              {can.deleteAnything(role) && c.assetCount === 0 && (
                <Button variant="linkDanger" size="sm" onClick={() => remove(c)}>
                  Delete
                </Button>
              )}
            </>
          )}
        </div>
      ))}
      {canManage && atCap && (
        <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.45, paddingTop: 10, borderTop: "1px solid var(--ws-hairline)" }}>
          {limit !== null && clients.length > limit
            ? `This organisation has ${clients.length} workspaces and its plan includes ${limit}. Every existing workspace stays as it is and keeps working; you just can't add more until the plan changes.`
            : `Your plan includes ${limit} brand workspace${limit === 1 ? "" : "s"}, and all of them are in use.`}{" "}
          <a href="mailto:hello@creos-labs.com?subject=More%20Signal%20workspaces" style={{ fontWeight: 600 }}>
            Talk to us
          </a>{" "}
          to add more.
        </span>
      )}
      {canManage && !atCap && (
        <span style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: clients.length ? "1px solid var(--ws-hairline)" : "none" }}>
          <input
            className={s.input}
            value={newName}
            maxLength={MAX_CLIENT_NAME}
            placeholder="New workspace name (usually a client)"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") add();
            }}
            aria-label="New workspace name"
            style={{ flex: 1, minWidth: 0 }}
          />
          <Button variant="primary" onClick={add} disabled={busy || !cleanName(newName, MAX_CLIENT_NAME)}>
            Add client
          </Button>
        </span>
      )}
      {archived.length > 0 && (
        <details style={{ paddingTop: 10, borderTop: "1px solid var(--ws-hairline)" }}>
          <summary style={{ cursor: "pointer", fontSize: 13, color: "var(--ws-ink-60)" }}>Archived · {archived.length}</summary>
          {archived.map((c) => (
            <div key={c.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "10px 0" }}>
              <span style={{ flex: "1 1 200px", fontSize: 14, color: "var(--ws-ink-60)" }}>{c.name}</span>
              <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>
                {c.assetCount} asset{c.assetCount === 1 ? "" : "s"} kept
              </span>
              {canManage && (
                <Button variant="link" size="sm" onClick={() => restore(c)}>
                  Restore
                </Button>
              )}
            </div>
          ))}
        </details>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Reports: how exported PDFs and shared pages are branded
// ---------------------------------------------------------------------
export function ReportBrandingCard({ initial, plan, allowed, canEdit }: { initial: ReportPrefs; plan: OrgPlan; allowed: ReportMode[]; canEdit: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [prefs, setPrefs] = useState<ReportPrefs>(initial);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const { ok, data } = await call("/api/signal/team/org", "PATCH", { reportBranding: prefs });
    setBusy(false);
    if (!ok) return toast(errorText(data, "Couldn't save the report settings."), "error");
    toast("Report settings saved.", "success");
    router.refresh();
  }

  const set = (patch: Partial<ReportPrefs>) => setPrefs((p) => ({ ...p, ...patch }));
  return (
    <Card style={{ padding: 24, gap: 16 }}>
      <CardHead label="Reports" right={<Chip variant="outline">{PLAN_LABEL[plan]} plan</Chip>} />
      <span style={{ fontSize: 14, color: "var(--ws-ink-60)", lineHeight: 1.5 }}>
        How exported PDFs and shared report pages are branded. Your logo and name come from the workspace above.
      </span>
      <div role="radiogroup" aria-label="Report branding" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {REPORT_MODES.map((m) => {
          const ok = allowed.includes(m.id);
          return (
            <label key={m.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", opacity: ok ? 1 : 0.5, cursor: ok && canEdit ? "pointer" : "default" }}>
              <input type="radio" name="mode" checked={prefs.mode === m.id} disabled={!ok || !canEdit} onChange={() => set({ mode: m.id })} />
              <span style={{ display: "flex", flexDirection: "column" }}>
                <b style={{ fontSize: 14 }}>
                  {m.label}
                  {!ok && <span style={{ fontWeight: 400, color: "var(--ws-ink-45)" }}> · not included in your plan</span>}
                </b>
                <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>{m.blurb}</span>
              </span>
            </label>
          );
        })}
      </div>
      {prefs.mode !== "signal" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
            Accent colour
            <input type="color" value={prefs.accent ?? SIGNAL_ACCENT} disabled={!canEdit} onChange={(e) => set({ accent: e.target.value })} aria-label="Accent colour" />
            {prefs.accent && (
              <Button variant="linkDanger" onClick={() => set({ accent: null })} disabled={!canEdit}>
                Reset
              </Button>
            )}
          </label>
          {prefs.mode === "white_label" && (
            <input className={s.input} placeholder="Footer line, e.g. Northwind · Confidential" maxLength={MAX_FOOTER} value={prefs.footer ?? ""} disabled={!canEdit} onChange={(e) => set({ footer: e.target.value || null })} aria-label="Footer line" />
          )}
          <input className={s.input} placeholder="Contact line (optional), e.g. hello@agency.com" maxLength={MAX_CONTACT} value={prefs.contact ?? ""} disabled={!canEdit} onChange={(e) => set({ contact: e.target.value || null })} aria-label="Contact line" />
        </div>
      )}
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: canEdit ? "pointer" : "default" }}>
        <input type="checkbox" checked={prefs.linkPreview === "named"} disabled={!canEdit} onChange={(e) => set({ linkPreview: e.target.checked ? "named" : "private" })} />
        <span style={{ display: "flex", flexDirection: "column" }}>
          <b style={{ fontSize: 14 }}>Show the client name in link previews</b>
          <span style={{ fontSize: 13, color: "var(--ws-ink-45)" }}>Off by default. When off, chat apps and social networks that unfurl a shared link see only “Creative report”, with no names and no image. Previews never include a thumbnail of the creative.</span>
        </span>
      </label>
      {canEdit && (
        <div>
          <Button variant="primary" onClick={save} disabled={busy}>
            {busy ? "Saving…" : "Save report settings"}
          </Button>
        </div>
      )}
    </Card>
  );
}
