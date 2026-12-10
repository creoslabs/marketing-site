import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AccountScreen } from "@/app/workspace/account/account-screen";
import { WorkspaceFrame } from "../workspace-frame";

export const metadata: Metadata = { title: "Account fixture", robots: { index: false, follow: false } };

// Your account on a made-up person inside the real workspace shell: /qa/account. Saving calls Supabase auth and will fail here.
// Development only: 404 in production.
export default async function AccountFixture() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <WorkspaceFrame>
      <AccountScreen name="Alex Morgan" email="alex@northline.co" initials="AM" signInMethod="Email and password" isEmailProvider disabledNotifications={["trend"]} />
    </WorkspaceFrame>
  );
}
