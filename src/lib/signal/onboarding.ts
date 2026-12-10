import { cache } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "./org";

type Flags = { onboarded_at?: string | null; onboarding_dismissed_at?: string | null };

// The account's onboarding flags. If migration 0028 (which adds them) hasn't
// been run, falls back to a plain read with no flags, so the "no workspace
// yet" prompt still works without it. Null when the account can't be read.
async function readFlags(admin: ReturnType<typeof createAdminClient>, orgId: string): Promise<Flags | null> {
  const full = await admin.from("organisations").select("onboarded_at, onboarding_dismissed_at").eq("id", orgId).maybeSingle();
  if (!full.error) return full.data ? (full.data as Flags) : null;
  const plain = await admin.from("organisations").select("id").eq("id", orgId).maybeSingle();
  return plain.error || !plain.data ? null : {};
}

export type OnboardingState = {
  orgId: string;
  // Set when an owner has finished the welcome setup.
  onboarded: boolean;
  dismissed: boolean;
  hasLogo: boolean;
  hasClient: boolean;
  teamSize: number; // members plus pending invites, you included
  assetCount: number;
};

// Where a new account stands. Null when it doesn't apply (no database yet, or
// the migration that adds the columns hasn't been run), in which case nothing
// is gated and no checklist shows.
export const getOnboarding = cache(async (): Promise<OnboardingState | null> => {
  const active = await getActiveOrg();
  if (!active) return null;
  try {
    const admin = createAdminClient();
    const { org } = active;
    const [row, clients, members, invites, assets] = await Promise.all([
      readFlags(admin, org.id),
      admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", org.id),
      admin.from("organisation_members").select("user_id", { count: "exact", head: true }).eq("org_id", org.id),
      admin.from("organisation_invites").select("id", { count: "exact", head: true }).eq("org_id", org.id).is("accepted_at", null),
      admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", org.id),
    ]);
    if (!row) return null;
    const flags = row;
    const hasFlags = "onboarded_at" in flags;
    return {
      orgId: org.id,
      onboarded: hasFlags ? Boolean(flags.onboarded_at) : true,
      dismissed: hasFlags ? Boolean(flags.onboarding_dismissed_at) : true,
      hasLogo: Boolean(org.logoPath),
      hasClient: (clients.count ?? 0) > 0,
      teamSize: (members.count ?? 0) + (invites.count ?? 0),
      assetCount: assets.count ?? 0,
    };
  } catch {
    return null;
  }
});

// Whether the owner still has to do the welcome setup: a brand-new account, or
// any account that has no client workspace yet (everything lives in one).
export function needsWelcome(role: string, state: OnboardingState): boolean {
  return role === "owner" && (!state.onboarded || !state.hasClient);
}

// Owners of a new account are taken through the welcome setup before anything
// else. Everyone else (teammates) is never gated.
export async function redirectToWelcomeIfNew() {
  const [active, state] = await Promise.all([getActiveOrg(), getOnboarding()]);
  if (active && state && needsWelcome(active.role, state)) redirect("/signal/welcome");
}

export type ChecklistItem = { id: string; label: string; hint: string; done: boolean; href: string; cta: string };

export function checklistItems(state: OnboardingState): ChecklistItem[] {
  return [
    { id: "client", label: "Create a client workspace", hint: "One per client keeps their creative and reports separate.", done: state.hasClient, href: "/signal/team?tab=workspaces", cta: "Add workspace" },
    { id: "analyse", label: "Analyse your first creative", hint: "Upload a video or image and get a scored report.", done: state.assetCount > 0, href: "/signal/analyze", cta: "Analyse" },
    { id: "logo", label: "Add your logo", hint: "Used on reports you export for clients.", done: state.hasLogo, href: "/signal/team", cta: "Upload logo" },
    { id: "team", label: "Invite a teammate", hint: "Optional. Share the account with your team.", done: state.teamSize > 1, href: "/signal/team", cta: "Invite" },
  ];
}
