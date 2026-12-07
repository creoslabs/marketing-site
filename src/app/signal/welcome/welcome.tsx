"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, appStyles as s } from "@/components/app/ui";

type Step = 0 | 1 | 2;
type Invite = { email: string; role: "member" | "viewer" | "admin" };

async function send(url: string, method: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: await res.json().catch(() => null) };
}
const errorOf = (data: Record<string, unknown> | null, fallback: string) => (typeof data?.error === "string" ? data.error : fallback);

const STEPS = ["Your agency", "First client", "Your team"];

// The first-run setup for a new account: name the agency, create the first client
// workspace, optionally invite teammates, then go straight to analysing.
export function Welcome({ firstName, agencyName, existingClient }: { firstName: string; agencyName: string; existingClient: { id: string; name: string } | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(0);
  const [agency, setAgency] = useState(agencyName);
  const [client, setClient] = useState(existingClient?.name ?? "");
  const [clientId, setClientId] = useState<string | null>(existingClient?.id ?? null);
  const [invites, setInvites] = useState<Invite[]>([{ email: "", role: "member" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveAgency() {
    setError(null);
    if (!agency.trim()) return setError("Give your agency a name.");
    setBusy(true);
    const r = await send("/api/signal/team/org", "PATCH", { name: agency });
    setBusy(false);
    if (!r.ok) return setError(errorOf(r.data, "Couldn't save the name."));
    setStep(1);
  }

  async function saveClient() {
    setError(null);
    if (!client.trim()) return setError("Name your first client.");
    setBusy(true);
    const r = await send("/api/signal/clients", "POST", { name: client });
    if (!r.ok) {
      setBusy(false);
      return setError(errorOf(r.data, "Couldn't create the workspace."));
    }
    const id = (r.data?.client as { id?: string } | undefined)?.id ?? null;
    setClientId(id);
    // Work happens in this workspace from here on.
    if (id) await send("/api/signal/scope", "POST", { client: id });
    setBusy(false);
    setStep(2);
  }

  async function finish(sendInvites: boolean) {
    setError(null);
    setBusy(true);
    if (sendInvites) {
      const filled = invites.filter((i) => i.email.trim());
      for (const i of filled) {
        const r = await send("/api/signal/team/invites", "POST", i);
        if (!r.ok) {
          setBusy(false);
          return setError(`${i.email}: ${errorOf(r.data, "couldn't send that invite.")}`);
        }
      }
    }
    const done = await send("/api/signal/onboarding", "POST", { action: "complete" });
    if (!done.ok) {
      setBusy(false);
      return setError(errorOf(done.data, "Couldn't finish setup."));
    }
    router.push(clientId ? `/signal/analyze?client=${encodeURIComponent(clientId)}` : "/signal/analyze");
    router.refresh();
  }

  const field = { display: "flex", flexDirection: "column" as const, gap: 4, fontSize: 13, color: "var(--ws-ink-60)" };

  return (
    <div style={{ maxWidth: 560, width: "100%", margin: "40px auto", display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: "-0.01em" }}>Welcome{firstName ? `, ${firstName}` : ""}</h1>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "var(--ws-ink-60)" }}>Three quick steps and you’re ready to score your first creative.</p>
      </div>

      <ol style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0 }} aria-label="Setup progress">
        {STEPS.map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: i === step ? 700 : 500, color: i <= step ? "var(--ws-ink)" : "var(--ws-ink-45)" }}>
            <span style={{ height: 3, borderRadius: 2, background: i <= step ? "var(--ws-accent)" : "var(--ws-hairline-strong)" }} />
            {i + 1}. {name}
          </li>
        ))}
      </ol>

      <Card style={{ gap: 16, padding: 24 }}>
        {step === 0 && (
          <>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>What should we call your agency?</div>
              <div style={{ fontSize: 14, color: "var(--ws-ink-60)", marginTop: 4, lineHeight: 1.45 }}>This is your organisation. It appears on exported reports unless you choose otherwise.</div>
            </div>
            <label style={field}>
              Agency or company name
              <input className={s.input} value={agency} maxLength={60} autoFocus onChange={(e) => setAgency(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void saveAgency()} placeholder="Your agency" />
            </label>
          </>
        )}
        {step === 1 && (
          <>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>Create your first client workspace</div>
              <div style={{ fontSize: 14, color: "var(--ws-ink-60)", marginTop: 4, lineHeight: 1.45 }}>Each client gets their own workspace, so their creative, reports and history stay separate. You can add more any time.</div>
            </div>
            <label style={field}>
              Client name
              <input className={s.input} value={client} maxLength={60} autoFocus onChange={(e) => setClient(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void saveClient()} placeholder="e.g. Acme Co" disabled={Boolean(existingClient)} />
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>Invite your team</div>
              <div style={{ fontSize: 14, color: "var(--ws-ink-60)", marginTop: 4, lineHeight: 1.45 }}>Optional. Teammates get an email invitation and join your account. You can do this later in Settings.</div>
            </div>
            {invites.map((inv, i) => (
              <div key={i} style={{ display: "flex", gap: 8 }}>
                <input className={s.input} style={{ flex: 1 }} type="email" value={inv.email} onChange={(e) => setInvites((p) => p.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} placeholder="teammate@company.com" aria-label={`Teammate ${i + 1} email`} />
                <select className={s.input} value={inv.role} onChange={(e) => setInvites((p) => p.map((x, j) => (j === i ? { ...x, role: e.target.value as Invite["role"] } : x)))} aria-label="Role">
                  <option value="member">Member</option>
                  <option value="viewer">Viewer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            ))}
            {invites.length < 5 && (
              <div>
                <Button variant="link" size="sm" onClick={() => setInvites((p) => [...p, { email: "", role: "member" }])}>
                  + Add another
                </Button>
              </div>
            )}
          </>
        )}

        {error && <span role="alert" style={{ fontSize: 14, color: "var(--ws-warn)", lineHeight: 1.4 }}>{error}</span>}

        <div style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <span>{step > 0 && <Button variant="ghost" size="sm" disabled={busy} onClick={() => { setError(null); setStep((step - 1) as Step); }}>Back</Button>}</span>
          <span style={{ display: "flex", gap: 10 }}>
            {step === 2 && <Button variant="ghost" disabled={busy} onClick={() => void finish(false)}>Skip for now</Button>}
            {step === 0 && <Button variant="primary" disabled={busy} onClick={() => void saveAgency()}>{busy ? "Saving…" : "Continue"}</Button>}
            {step === 1 && (existingClient ? <Button variant="primary" onClick={() => setStep(2)}>Continue</Button> : <Button variant="primary" disabled={busy} onClick={() => void saveClient()}>{busy ? "Creating…" : "Create workspace"}</Button>)}
            {step === 2 && <Button variant="primary" disabled={busy} onClick={() => void finish(true)}>{busy ? "Finishing…" : invites.some((i) => i.email.trim()) ? "Send invites and start" : "Start analysing"}</Button>}
          </span>
        </div>
      </Card>
    </div>
  );
}
