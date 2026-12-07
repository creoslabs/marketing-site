"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button, appStyles as s } from "@/components/app/ui";
import { MIN_PASSWORD } from "@/lib/auth-rules";

// Create the account an invitation is for. The address is fixed by the
// invitation; the person only chooses a password (and, for a customer
// invitation, what to call their workspace). Then they're signed in, and a
// workspace invitation is accepted.
export function InviteSignup({
  kind,
  token,
  email,
  orgName,
  defaultWorkspaceName,
}: {
  kind: "team" | "customer";
  token: string;
  email: string;
  orgName?: string;
  defaultWorkspaceName?: string;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [workspace, setWorkspace] = useState(defaultWorkspaceName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const url = kind === "customer" ? `/api/invites/customer/${token}/signup` : `/api/invites/${token}/signup`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, workspaceName: kind === "customer" ? workspace : undefined }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setBusy(false);
      return setError(data?.error ?? "Couldn't create the account.");
    }
    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
    if (signInError) {
      setBusy(false);
      return setError("Your account was created, but signing in failed. Try signing in from the login page.");
    }
    if (kind === "team") {
      const accept = await fetch(`/api/invites/${token}/accept`, { method: "POST" });
      if (!accept.ok) {
        const body = await accept.json().catch(() => null);
        setBusy(false);
        return setError(body?.error ?? "Your account was created, but joining failed. Reload this page to try again.");
      }
    }
    router.push("/signal");
    router.refresh();
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
        Email
        <input className={s.input} value={email} readOnly aria-readonly="true" />
      </label>
      {kind === "customer" && (
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
          Workspace name
          <input className={s.input} value={workspace} maxLength={60} onChange={(e) => setWorkspace(e.target.value)} placeholder="Your agency or brand" />
        </label>
      )}
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
        Choose a password
        <input className={s.input} type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <span style={{ fontSize: 12, color: "var(--ws-ink-45)" }}>At least {MIN_PASSWORD} characters.</span>
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
        Confirm password
        <input className={s.input} type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {error && (
        <span role="alert" style={{ fontSize: 14, color: "var(--ws-warn)", lineHeight: 1.4 }}>
          {error}{" "}
          {/already exists/i.test(error) && (
            <Link href={`/login${kind === "team" ? `?next=${encodeURIComponent(`/invite/${token}`)}` : ""}`} style={{ fontWeight: 600 }}>
              Sign in →
            </Link>
          )}
        </span>
      )}
      <div>
        <Button variant="primary" type="submit" disabled={busy}>
          {busy ? "Creating…" : kind === "customer" ? "Create my workspace" : `Create account and join ${orgName ?? "workspace"}`}
        </Button>
      </div>
    </form>
  );
}
