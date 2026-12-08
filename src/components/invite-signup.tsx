"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import posthog from "posthog-js";
import { createClient } from "@/lib/supabase/client";
import { Button, appStyles as s } from "@/components/app/ui";
import { useDashboardHref } from "@/lib/use-product-href";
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
  const dashboardHref = useDashboardHref("signal");
  const [fullName, setFullName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [workspace, setWorkspace] = useState(defaultWorkspaceName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) return setError("Enter your name.");
    if (!accepted) return setError("Please accept the terms and privacy policy to continue.");
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const url = kind === "customer" ? `/api/invites/customer/${token}/signup` : `/api/invites/${token}/signup`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, acceptedTerms: accepted, password, workspaceName: kind === "customer" ? workspace : undefined }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setBusy(false);
      return setError(data?.error ?? "Couldn't create the account.");
    }
    const { data: signInData, error: signInError } = await createClient().auth.signInWithPassword({ email, password });
    if (signInError) {
      setBusy(false);
      return setError("Your account was created, but signing in failed. Try signing in from the login page.");
    }
    // Supabase user id is the stable distinct id; email/name are person properties.
    if (signInData.user?.id) {
      posthog.identify(signInData.user.id, { email, name: fullName.trim() });
    }
    if (kind === "team") {
      const accept = await fetch(`/api/invites/${token}/accept`, { method: "POST" });
      if (!accept.ok) {
        const body = await accept.json().catch(() => null);
        setBusy(false);
        return setError(body?.error ?? "Your account was created, but joining failed. Reload this page to try again.");
      }
    }
    // A full navigation: the dashboard lives on the Signal subdomain, and a new
    // account lands in its welcome setup from there.
    window.location.assign(dashboardHref);
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
        Email
        <input className={s.input} value={email} readOnly aria-readonly="true" />
      </label>
      <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
        Your name
        <input className={s.input} value={fullName} maxLength={80} autoComplete="name" onChange={(e) => setFullName(e.target.value)} placeholder="First and last name" />
      </label>
      {kind === "customer" && (
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: "var(--ws-ink-60)" }}>
          Agency name
          <input className={s.input} value={workspace} maxLength={60} onChange={(e) => setWorkspace(e.target.value)} placeholder="Your agency or company" />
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
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, lineHeight: 1.45, color: "var(--ws-ink-60)" }}>
        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} style={{ marginTop: 3 }} />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" style={{ fontWeight: 600 }}>Terms</Link> and{" "}
          <Link href="/privacy" target="_blank" style={{ fontWeight: 600 }}>Privacy Policy</Link>, including that the creative I upload is processed by AI providers to produce its analysis.
        </span>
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
          {busy ? "Creating…" : kind === "customer" ? "Create my account" : `Create account and join ${orgName ?? "workspace"}`}
        </Button>
      </div>
    </form>
  );
}
