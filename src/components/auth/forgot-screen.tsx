"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { ActionButton, Field, TextInput } from "@/components/signal/signal-ui";
import { AuthFields, AuthForm, AuthIntro, AuthLink, AuthLinks, AuthShell, AuthStatus } from "@/components/signal/auth";

// Sends a reset link. The answer is the same whether or not the address has an account, so this page can't be used to find out who does.
// `initialSent` shows the confirmation state (used by the design fixture).
export function ForgotScreen({ initialSent = false }: { initialSent?: boolean }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(initialSent);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    } catch {
      // Same outcome on any failure: nothing is revealed.
    }
    setSent(true);
    setBusy(false);
  }

  return (
    <AuthShell>
      <AuthIntro title="Reset your password" lede={sent ? undefined : "Enter your email and we'll send you a link to choose a new one."} />
      {sent ? (
        <AuthStatus>If an account exists for that address, a reset link is on its way. It can take a minute to arrive.</AuthStatus>
      ) : (
        <AuthForm label="Reset your password" onSubmit={submit}>
          <AuthFields>
            <Field label="Email" htmlFor="forgot-email" scale="lg">
              <TextInput id="forgot-email" scale="lg" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
            </Field>
          </AuthFields>
          <ActionButton type="submit" scale="lg" full disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </ActionButton>
        </AuthForm>
      )}
      <AuthLinks>
        <AuthLink href="/login">Back to sign in</AuthLink>
      </AuthLinks>
    </AuthShell>
  );
}
