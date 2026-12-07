"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { BrandLockup } from "@/components/brand";
import { LiquidButton } from "@/components/ui/button";
import { MIN_PASSWORD, validatePassword } from "@/lib/auth-rules";

// Where the reset link lands. Supabase signs the person in with a short-lived
// recovery session from the link; this just lets them choose the new password.
export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => s.session && setReady(true));
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: FormEvent) {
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

  const input = "w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-[15px] text-foreground outline-none placeholder:text-muted focus-visible:border-accent-blue";
  return (
    <main className="relative flex min-h-screen items-center justify-center px-6">
      <div className="relative w-full max-w-sm">
        <Link href="/" aria-label="Creos Labs home" className="inline-flex">
          <BrandLockup height={24} />
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Choose a new password</h1>
        {!ready ? (
          <p className="mt-4 text-sm text-muted">
            Open the link from your reset email to continue. If it has expired,{" "}
            <Link href="/login/forgot" className="underline">
              request a new one
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
            <input type="password" required minLength={MIN_PASSWORD} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={`New password (${MIN_PASSWORD}+ characters)`} className={input} />
            <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm new password" className={input} />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <LiquidButton type="submit" size="lg" disabled={busy} className="w-full rounded-full">
              {busy ? "Saving…" : "Save password"}
            </LiquidButton>
          </form>
        )}
      </div>
    </main>
  );
}
