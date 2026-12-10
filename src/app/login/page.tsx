"use client";

import { useRouter } from "next/navigation";
import { LoginScreen } from "@/components/auth/login-screen";
import { safeNext } from "@/lib/safe-next";

export default function LoginPage() {
  const router = useRouter();

  return (
    <LoginScreen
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
  );
}
