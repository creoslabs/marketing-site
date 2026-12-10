"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/ws-toast";
import { useConfirm } from "@/components/ws-confirm";
import { Button, cx } from "@/components/app/ui";
import { Disclosure } from "@/components/app/controls";
import { Cell, Checkbox, Field, OptionCard, Panel, PanelHead, Pill, SelectInput, Table, TableHead, TableRow, TextInput } from "@/components/signal/signal-ui";
import u from "./settings-panels.module.css";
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
    <Panel>
      <PanelHead overline="Organisation" title={savedName} sub="The name and logo your team, PDFs and shared reports use." action={<Pill tone="neutral">{ROLE_LABEL[role]}</Pill>} />
      <div className={u.stack}>
        <div className={u.inline}>
          <Field label="Name" htmlFor="org-name">
            <TextInput id="org-name" value={name} maxLength={60} disabled={!canEdit} onChange={(e) => setName(e.target.value)} />
          </Field>
          {canEdit && name.trim() !== savedName && (
            <Button variant="primary" onClick={saveName} disabled={busy || !cleanName(name, 60)}>
              Save
            </Button>
          )}
        </div>

        <div className={u.logoRow}>
          <span className={u.logoLabel}>Logo · used on PDFs and shared reports</span>
          <span className={u.logoControls}>
            <span className={u.logoTile}>
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a signed Storage URL or local preview, not a static asset next/image can optimize
                <img src={logoUrl} alt="Account logo" className={u.logoImg} />
              ) : (
                <span className={u.muted}>No logo</span>
              )}
            </span>
            {canEdit && (
              <>
                <label className={u.fileButton} aria-disabled={busy}>
                  {logoUrl ? "Replace" : "Upload"}
                  <input type="file" accept={LOGO_TYPES.join(",")} disabled={busy} className={u.hiddenInput} onChange={(e) => uploadLogo(e.target.files?.[0])} />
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

        {workspaces.length > 1 && (
          <Field label={`You’re in ${workspaces.length} organisations`} htmlFor="org-switch">
            <SelectInput id="org-switch" value={orgId} onChange={(e) => switchTo(e.target.value)} aria-label="Switch organisation">
              {workspaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </SelectInput>
          </Field>
        )}
      </div>
    </Panel>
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
    <Panel flush>
      <PanelHead overline="Members" title={`${members.length} ${members.length === 1 ? "person" : "people"}`} sub="Owners and admins can change roles." />
      <Table label="Team members" columns="minmax(0, 3fr) minmax(0, 1.4fr) 90px">
        <TableHead>
          <Cell header>Name</Cell>
          <Cell header>Role</Cell>
          <Cell header />
        </TableHead>
        {members.map((m) => {
          const self = m.userId === myId;
          const choices = ROLES.filter((r) => r === m.role || canChangeRole(myRole, m.role, r, self));
          const editable = choices.length > 1;
          return (
            <TableRow key={m.userId}>
              <Cell main>
                <span className={u.ellipsis}>
                  {m.name}
                  {self ? " (you)" : ""}
                </span>
                <small className={u.ellipsis}>{m.email}</small>
              </Cell>
              <Cell>
                {editable ? (
                  <SelectInput className={u.roleSelect} value={m.role} disabled={busyId === m.userId} onChange={(e) => changeRole(m, e.target.value as Role)} aria-label={`Role for ${m.name}`}>
                    {choices.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABEL[r]}
                      </option>
                    ))}
                  </SelectInput>
                ) : (
                  <Pill tone={m.role === "owner" ? "accent" : "neutral"}>{ROLE_LABEL[m.role]}</Pill>
                )}
              </Cell>
              <Cell>
                {canRemoveMember(myRole, m.role, self) && (
                  <Button variant="linkDanger" size="sm" onClick={() => remove(m)} disabled={busyId === m.userId}>
                    {self ? "Leave" : "Remove"}
                  </Button>
                )}
              </Cell>
            </TableRow>
          );
        })}
      </Table>
      <div className={u.panelFoot}>
        <Disclosure summary="What each role can do">
          <ul className={u.roleList}>
            {ROLES.map((r) => (
              <li key={r}>
                <b>{ROLE_LABEL[r]}</b> — {ROLE_BLURB[r]}
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
    </Panel>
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
    <>
      <Panel>
        <PanelHead overline="Invite" title="Add a teammate" sub="They need to sign in with this exact email address to accept." />
        <form
          className={u.inviteForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim() && !busy) send();
          }}
        >
          <Field label="Email address" htmlFor="invite-email">
            <TextInput id="invite-email" type="email" value={email} placeholder="name@agency.com" onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Role" htmlFor="invite-role" hint={ROLE_BLURB[role]}>
            <SelectInput id="invite-role" value={role} onChange={(e) => setRole(e.target.value as Exclude<Role, "owner">)}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </SelectInput>
          </Field>
          <Button variant="primary" type="submit" disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Send invitation"}
          </Button>
        </form>
      </Panel>

      {pending.length > 0 && (
        <Panel flush>
          <PanelHead overline="Invitations" title={`${pending.length} waiting to accept`} />
          <Table label="Pending invitations" columns="minmax(0, 3fr) minmax(0, 1.4fr) 170px">
            <TableHead>
              <Cell header>Email</Cell>
              <Cell header>Role</Cell>
              <Cell header />
            </TableHead>
            {pending.map((p) => (
              <TableRow key={p.id}>
                <Cell main>
                  <span className={u.ellipsis}>{p.email}</span>
                  <small>{expiresIn(p.expiresAt)}</small>
                </Cell>
                <Cell>
                  <Pill tone="neutral">{ROLE_LABEL[p.role]}</Pill>
                </Cell>
                <Cell>
                  <Button variant="ghost" size="sm" onClick={() => copy(p.link)}>
                    Copy link
                  </Button>
                  <Button variant="linkDanger" size="sm" onClick={() => revoke(p.id)}>
                    Cancel
                  </Button>
                </Cell>
              </TableRow>
            ))}
          </Table>
        </Panel>
      )}
    </>
  );
}

// ---------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------

export function ClientsCard({ clients: initial, archived: initialArchived, role, limit, portfolioHref }: { clients: SignalClient[]; archived: SignalClient[]; role: Role; limit: number | null; portfolioHref?: string }) {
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
    <>
      <Panel flush>
        <PanelHead
          overline="Client workspaces"
          title={limit === null ? `${clients.length}` : `${clients.length} of ${limit}`}
          sub="Each client has its own workspace. Its creative, reports and history are kept together, and the library shows one workspace at a time."
          action={
            portfolioHref ? (
              <Button variant="ghost" size="sm" href={portfolioHref}>
                All workspaces overview
              </Button>
            ) : undefined
          }
        />
        {clients.length === 0 ? (
          <p className={u.emptyLine}>No workspaces yet. Add one below, or when you upload.</p>
        ) : (
          <Table label="Client workspaces" columns="minmax(0, 3fr) minmax(0, 1fr) 230px">
            <TableHead>
              <Cell header>Workspace</Cell>
              <Cell header>Creatives</Cell>
              <Cell header />
            </TableHead>
            {clients.map((c) => (
              <TableRow key={c.id}>
                {editing === c.id ? (
                  <Cell wide>
                    <span className={u.editRow}>
                      <TextInput
                        autoFocus
                        value={editName}
                        maxLength={MAX_CLIENT_NAME}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") rename(c.id);
                          if (e.key === "Escape") setEditing(null);
                        }}
                        aria-label={`New name for ${c.name}`}
                      />
                      <Button variant="primary" size="sm" onClick={() => rename(c.id)} disabled={busy}>
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </span>
                  </Cell>
                ) : (
                  <>
                    <Cell main>
                      <Link href={`/signal?client=${encodeURIComponent(c.id)}`} className={u.rowLink}>
                        {c.name}
                      </Link>
                    </Cell>
                    <Cell>{c.assetCount}</Cell>
                    <Cell>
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
                    </Cell>
                  </>
                )}
              </TableRow>
            ))}
          </Table>
        )}
        {canManage && atCap && (
          <p className={u.panelFoot}>
            {limit !== null && clients.length > limit
              ? `This organisation has ${clients.length} workspaces and its plan includes ${limit}. Every existing workspace stays as it is and keeps working; you just can't add more until the plan changes.`
              : `Your plan includes ${limit} brand workspace${limit === 1 ? "" : "s"}, and all of them are in use.`}{" "}
            <a href="mailto:hello@creos-labs.com?subject=More%20Signal%20workspaces" className={u.inlineLink}>
              Talk to us
            </a>{" "}
            to add more.
          </p>
        )}
        {canManage && !atCap && (
          <form
            className={cx(u.panelFoot, u.addRow)}
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Field label="New workspace" htmlFor="new-workspace">
              <TextInput id="new-workspace" value={newName} maxLength={MAX_CLIENT_NAME} placeholder="Usually a client's name" onChange={(e) => setNewName(e.target.value)} />
            </Field>
            <Button variant="primary" type="submit" disabled={busy || !cleanName(newName, MAX_CLIENT_NAME)}>
              Add client
            </Button>
          </form>
        )}
      </Panel>

      {archived.length > 0 && (
        <Panel>
          <Disclosure summary={`Archived · ${archived.length}`}>
            <ul className={u.archived}>
              {archived.map((c) => (
                <li key={c.id}>
                  <span className={u.archivedName}>{c.name}</span>
                  <span className={u.muted}>
                    {c.assetCount} creative{c.assetCount === 1 ? "" : "s"} kept
                  </span>
                  {canManage && (
                    <Button variant="link" size="sm" onClick={() => restore(c)}>
                      Restore
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </Disclosure>
        </Panel>
      )}
    </>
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
    <Panel>
      <PanelHead overline="Reports" title="Report branding" sub="How exported PDFs and shared report pages are branded. Your logo and name come from the organisation settings." action={<Pill tone="neutral">{PLAN_LABEL[plan]} plan</Pill>} />
      <div className={u.stack}>
        <div role="radiogroup" aria-label="Report branding" className={u.options}>
          {REPORT_MODES.map((m) => {
            const ok = allowed.includes(m.id);
            return <OptionCard key={m.id} name="report-mode" checked={prefs.mode === m.id} disabled={!ok || !canEdit} onSelect={() => set({ mode: m.id })} title={m.label} note={ok ? m.blurb : `${m.blurb} Not included in your plan.`} />;
          })}
        </div>
        {prefs.mode !== "signal" && (
          <div className={u.stack}>
            <Field label="Accent colour" htmlFor="report-accent">
              <span className={u.colorRow}>
                <input id="report-accent" type="color" className={u.color} value={prefs.accent ?? SIGNAL_ACCENT} disabled={!canEdit} onChange={(e) => set({ accent: e.target.value })} />
                {prefs.accent && (
                  <Button variant="linkDanger" size="sm" onClick={() => set({ accent: null })} disabled={!canEdit}>
                    Reset
                  </Button>
                )}
              </span>
            </Field>
            {prefs.mode === "white_label" && (
              <Field label="Footer line" htmlFor="report-footer">
                <TextInput id="report-footer" placeholder="e.g. Northwind · Confidential" maxLength={MAX_FOOTER} value={prefs.footer ?? ""} disabled={!canEdit} onChange={(e) => set({ footer: e.target.value || null })} />
              </Field>
            )}
            <Field label="Contact line (optional)" htmlFor="report-contact">
              <TextInput id="report-contact" placeholder="e.g. hello@agency.com" maxLength={MAX_CONTACT} value={prefs.contact ?? ""} disabled={!canEdit} onChange={(e) => set({ contact: e.target.value || null })} />
            </Field>
          </div>
        )}
        <Checkbox checked={prefs.linkPreview === "named"} disabled={!canEdit} onChange={(e) => set({ linkPreview: e.target.checked ? "named" : "private" })}>
          <b>Show the client name in link previews.</b> Off by default. When off, chat apps and social networks that unfurl a shared link see only “Creative report”, with no names and no image. Previews never include a thumbnail of the creative.
        </Checkbox>
        {canEdit && (
          <div>
            <Button variant="primary" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save report settings"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
