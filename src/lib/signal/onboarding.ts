import { cache } from "react";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveOrg } from "./org";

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
      admin.from("organisations").select("onboarded_at, onboarding_dismissed_at").eq("id", org.id).maybeSingle(),
      admin.from("signal_clients").select("id", { count: "exact", head: true }).eq("org_id", org.id),
      admin.from("organisation_members").select("user_id", { count: "exact", head: true }).eq("org_id", org.id),
      admin.from("organisation_invites").select("id", { count: "exact", head: true }).eq("org_id", org.id).is("accepted_at", null),
      admin.from("signal_assets").select("id", { count: "exact", head: true }).eq("org_id", org.id),
    ]);
    if (row.error || !row.data) return null;
    return {
      orgId: org.id,
      onboarded: Boolean(row.data.onboarded_at),
      dismissed: Boolean(row.data.onboarding_dismissed_at),
      hasLogo: Boolean(org.logoPath),
      hasClient: (clients.count ?? 0) > 0,
      teamSize: (members.count ?? 0) + (invites.count ?? 0),
      assetCount: assets.count ?? 0,
    };
  } catch {
    return null;
  }
});

// Owners of a brand-new account are taken through the welcome setup before
// anything else. Everyone else (teammates, existing accounts) is never gated.
export async function redirectToWelcomeIfNew() {
  const [active, state] = await Promise.all([getActiveOrg(), getOnboarding()]);
  if (active && state && active.role === "owner" && !state.onboarded) redirect("/signal/welcome");
}

export type ChecklistItem = { id: string; label: string; hint: string; done: boolean; href: string; cta: string };

export function checklistItems(state: OnboardingState): ChecklistItem[] {
  return [
    { id: "client", label: "Create a client workspace", hint: "One per client keeps their creative and reports separate.", done: state.hasClient, href: "/signal/team#workspaces", cta: "Add workspace" },
    { id: "analyse", label: "Analyse your first creative", hint: "Upload a video or image and get a scored report.", done: state.assetCount > 0, href: "/signal/analyze", cta: "Analyse" },
    { id: "logo", label: "Add your logo", hint: "Used on reports you export for clients.", done: state.hasLogo, href: "/signal/team", cta: "Upload logo" },
    { id: "team", label: "Invite a teammate", hint: "Optional. Share the account with your team.", done: state.teamSize > 1, href: "/signal/team", cta: "Invite" },
  ];
}
