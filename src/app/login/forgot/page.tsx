"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { BrandLockup } from "@/components/brand";
import { LiquidButton } from "@/components/ui/button";

// Sends a reset link. The answer is the same whether or not the address has an
// account, so this page can't be used to find out who does.
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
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
    <main className="relative flex min-h-screen items-center justify-center px-6">
      <div className="relative w-full max-w-sm">
        <Link href="/" aria-label="Creos Labs home" className="inline-flex">
          <BrandLockup height={24} />
        </Link>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight">Reset your password</h1>
        {sent ? (
          <p className="mt-4 text-sm text-muted">If an account exists for that address, a reset link is on its way. It can take a minute to arrive.</p>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@email.com"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-[15px] text-foreground outline-none placeholder:text-muted focus-visible:border-accent-blue"
            />
            <LiquidButton type="submit" size="lg" disabled={busy} className="w-full rounded-full">
              {busy ? "Sending…" : "Send reset link"}
            </LiquidButton>
          </form>
        )}
        <p className="mt-6 text-sm">
          <Link href="/login" className="text-muted underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
