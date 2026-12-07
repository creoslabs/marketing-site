import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanName } from "@/app/signal/data";

// Bump when the terms or privacy policy change in a way people must agree to again.
export const TERMS_VERSION = "2026-12";
const MAX_NAME = 80;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any>;

// What an invited person submits alongside their password: who they are, and
// that they've agreed to the terms. Agreement is required, not assumed.
export function parseSignupDetails(body: unknown): { ok: true; fullName: string; } | { ok: false; error: string } {
  const b = (body ?? {}) as { fullName?: unknown; acceptedTerms?: unknown };
  const fullName = cleanName(b.fullName, MAX_NAME);
  if (!fullName) return { ok: false, error: "Enter your name." };
  if (b.acceptedTerms !== true) return { ok: false, error: "Please accept the terms and privacy policy to continue." };
  return { ok: true, fullName };
}

// Records the person's name and their agreement to the current terms. Failure
// to write the profile never blocks sign-up (the account is what matters), so
// this reports rather than throws.
export async function saveProfile(admin: Db, userId: string, details: { fullName: string; acceptedTerms: boolean }): Promise<boolean> {
  const { error } = await admin.from("profiles").upsert(
    {
      user_id: userId,
      display_name: details.fullName,
      ...(details.acceptedTerms ? { terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION } : {}),
    },
    { onConflict: "user_id" },
  );
  return !error;
}
