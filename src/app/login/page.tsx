"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";
import { BrandLockup } from "@/components/brand";
import { safeNext } from "@/lib/safe-next";

export default function LoginPage() {
  const router = useRouter();

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <div className="pointer-events-none absolute -top-64 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-white/10 blur-[140px]" />

      <div className="relative w-full max-w-sm">
        <Link href="/" aria-label="Creos Labs home" className="inline-flex">
          <BrandLockup height={24} />
        </Link>

        <h1 className="mt-8 text-3xl font-semibold tracking-tight">
          Sign in
        </h1>
        <p className="mt-2 text-sm text-muted">Access is by invitation.</p>

        <div className="mt-8">
          <LoginForm
            onSuccess={() => {
              // Back to wherever they were headed (an invitation, say), if the
              // link said so and it's a path on this site; otherwise the workspace.
              const next = safeNext(new URLSearchParams(window.location.search).get("next"));
              const target = next ?? "/workspace";
              // Signal and Outlier each live on their own subdomain. A full navigation lets the
              // site's redirect take the person there, with the same session, rather than a
              // client-side route change that would have to cross origins.
              if (/^\/(signal|outlier)(\/|\?|$)/.test(target)) {
                window.location.assign(target);
                return;
              }
              router.push(target);
              router.refresh();
            }}
          />
          <p className="mt-4 text-sm">
            <Link href="/login/forgot" className="text-muted underline">
              Forgot your password?
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
