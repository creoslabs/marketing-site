import type { Metadata } from "next";
import { getUser, getDisplayName } from "@/lib/supabase/data";
import { createClient } from "@/lib/supabase/server";
import { AccountScreen } from "./account-screen";

export const metadata: Metadata = {
  title: "Account — Creos Labs",
  robots: { index: false, follow: false },
};

function providerLabel(user: Awaited<ReturnType<typeof getUser>>): string {
  const provider = user?.app_metadata?.provider;
  if (!provider || provider === "email") return "Email and password";
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

export default async function AccountPage() {
  const user = await getUser();
  let disabledNotifications: string[] = [];
  if (user) {
    const supabase = await createClient();
    const { data } = await supabase.from("notification_preferences").select("categories").eq("user_id", user.id).maybeSingle();
    const categories = (data?.categories as Record<string, boolean>) ?? {};
    disabledNotifications = Object.entries(categories)
      .filter(([, enabled]) => enabled === false)
      .map(([key]) => key);
  }

  const email = user?.email ?? "";
  const name = getDisplayName(user);
  const isEmailProvider = !user?.app_metadata?.provider || user.app_metadata.provider === "email";
  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return <AccountScreen name={name} email={email} initials={initials} signInMethod={providerLabel(user)} isEmailProvider={isEmailProvider} disabledNotifications={disabledNotifications} />;
}
