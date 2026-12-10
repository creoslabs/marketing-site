"use client";

import { LoginForm } from "@/components/LoginForm";
import { AuthIntro, AuthLink, AuthLinks, AuthShell } from "@/components/signal/auth";

// Sign-in. `onSuccess` decides where the person goes next (see app/login/page.tsx).
export function LoginScreen({ onSuccess }: { onSuccess: () => void }) {
  return (
    <AuthShell>
      <AuthIntro title="Sign in" lede="Access is by invitation." />
      <LoginForm onSuccess={onSuccess} />
      <AuthLinks>
        <AuthLink href="/login/forgot">Forgot your password?</AuthLink>
      </AuthLinks>
    </AuthShell>
  );
}
