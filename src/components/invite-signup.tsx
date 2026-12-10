"use client";

import { useState, type FormEvent } from "react";
import { identifyForAnalytics } from "@/lib/analytics-client";
import { createClient } from "@/lib/supabase/client";
import { ActionButton, Checkbox, Field, TextInput } from "@/components/signal/signal-ui";
import { AuthError, AuthFields, AuthForm, AuthLink } from "@/components/signal/auth";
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

  async function submit(e: FormEvent<HTMLFormElement>) {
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
    const { error: signInError } = await createClient().auth.signInWithPassword({ email, password });
    if (signInError) {
      setBusy(false);
      return setError("Your account was created, but signing in failed. Try signing in from the login page.");
    }
    void identifyForAnalytics({ fresh: true });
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
    <AuthForm label="Create your account" onSubmit={submit}>
      <AuthFields>
        <Field label="Email" htmlFor="invite-email" scale="lg">
          <TextInput id="invite-email" scale="lg" value={email} readOnly aria-readonly="true" />
        </Field>
        <Field label="Your name" htmlFor="invite-name" scale="lg">
          <TextInput id="invite-name" scale="lg" value={fullName} maxLength={80} autoComplete="name" onChange={(e) => setFullName(e.target.value)} placeholder="First and last name" />
        </Field>
        {kind === "customer" && (
          <Field label="Agency name" htmlFor="invite-agency" scale="lg">
            <TextInput id="invite-agency" scale="lg" value={workspace} maxLength={60} onChange={(e) => setWorkspace(e.target.value)} placeholder="Your agency or company" />
          </Field>
        )}
        <Field label="Choose a password" htmlFor="invite-password" scale="lg" hint={`At least ${MIN_PASSWORD} characters.`}>
          <TextInput id="invite-password" scale="lg" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm password" htmlFor="invite-confirm" scale="lg">
          <TextInput id="invite-confirm" scale="lg" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
      </AuthFields>
      <Checkbox checked={accepted} onChange={(e) => setAccepted(e.target.checked)}>
        I agree to the <AuthLink href="/terms" target="_blank" strong>Terms</AuthLink> and <AuthLink href="/privacy" target="_blank" strong>Privacy Policy</AuthLink>, including that the creative I upload is processed by AI providers to produce its analysis.
      </Checkbox>
      <AuthError>
        {error}{" "}
        {error && /already exists/i.test(error) && (
          <AuthLink href={`/login${kind === "team" ? `?next=${encodeURIComponent(`/invite/${token}`)}` : ""}`} strong>
            Sign in →
          </AuthLink>
        )}
      </AuthError>
      <ActionButton type="submit" scale="lg" full disabled={busy}>
        {busy ? "Creating…" : kind === "customer" ? "Create my account" : `Create account and join ${orgName ?? "workspace"}`}
      </ActionButton>
    </AuthForm>
  );
}
