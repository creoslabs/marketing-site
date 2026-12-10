"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ActionButton, Field, TextInput } from "@/components/signal/signal-ui";
import { AuthError, AuthFields, AuthForm, AuthIntro, AuthLink, AuthNote, AuthShell } from "@/components/signal/auth";
import { MIN_PASSWORD, validatePassword } from "@/lib/auth-rules";

// Where the reset link lands. Supabase signs the person in with a short-lived recovery session from the link; this just lets them
// choose the new password. `previewReady` (fixture only) skips the session check: undefined = the real check.
export function ResetScreen({ previewReady }: { previewReady?: boolean }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isReady = previewReady ?? ready;

  useEffect(() => {
    if (previewReady !== undefined) return;
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => s.session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, [previewReady]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const pw = validatePassword(password);
    if (!pw.ok) return setError(pw.error);
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setBusy(false);
      return setError(updateError.message);
    }
    router.push("/workspace");
    router.refresh();
  }

  return (
    <AuthShell>
      <AuthIntro title="Choose a new password" />
      {!isReady ? (
        <AuthNote>
          Open the link from your reset email to continue. If it has expired, <AuthLink href="/login/forgot">request a new one</AuthLink>.
        </AuthNote>
      ) : (
        <AuthForm label="Choose a new password" onSubmit={submit}>
          <AuthFields>
            <Field label="New password" htmlFor="reset-password" scale="lg" hint={`At least ${MIN_PASSWORD} characters.`}>
              <TextInput id="reset-password" scale="lg" type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Confirm new password" htmlFor="reset-confirm" scale="lg">
              <TextInput id="reset-confirm" scale="lg" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </AuthFields>
          <AuthError>{error}</AuthError>
          <ActionButton type="submit" scale="lg" full disabled={busy}>
            {busy ? "Saving…" : "Save password"}
          </ActionButton>
        </AuthForm>
      )}
    </AuthShell>
  );
}
