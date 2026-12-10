"use client";

import { useState, type FormEvent } from "react";
import { identifyForAnalytics } from "@/lib/analytics-client";
import { createClient } from "@/lib/supabase/client";
import { ActionButton, Field, TextInput } from "@/components/signal/signal-ui";
import { AuthError, AuthFields, AuthForm } from "@/components/signal/auth";

export function LoginForm({
  onSuccess,
  submitLabel = "Sign in",
}: {
  onSuccess: () => void;
  submitLabel?: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    let supabase;
    try {
      supabase = createClient();
    } catch {
      setError("Supabase isn't configured yet — add your project URL and anon key to .env.local.");
      setLoading(false);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    void identifyForAnalytics({ fresh: true });

    onSuccess();
  }

  return (
    <AuthForm label="Sign in" onSubmit={handleSubmit}>
      <AuthFields>
        <Field label="Email" htmlFor="login-email" scale="lg">
          <TextInput id="login-email" scale="lg" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
        </Field>
        <Field label="Password" htmlFor="login-password" scale="lg">
          <TextInput id="login-password" scale="lg" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </AuthFields>
      <AuthError>{error}</AuthError>
      <ActionButton type="submit" scale="lg" full disabled={loading}>
        {loading ? "Signing in…" : submitLabel}
      </ActionButton>
    </AuthForm>
  );
}
