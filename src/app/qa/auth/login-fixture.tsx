"use client";

import { LoginScreen } from "@/components/auth/login-screen";

// A function cannot cross from the server fixture page to the client screen, so the no-op lives here.
export function LoginFixture() {
  return <LoginScreen onSuccess={() => {}} />;
}
