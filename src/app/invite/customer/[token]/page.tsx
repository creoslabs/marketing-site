import type { Metadata } from "next";
import Link from "next/link";
import { getCustomerInvite } from "@/lib/auth-signup";
import { PLAN_LABEL } from "@/app/signal/report-branding";
import { BrandLockup } from "@/components/brand";
import { InviteSignup } from "@/components/invite-signup";

// Public: the token in the URL is the only thing that grants access. The same
// page for a link that never existed, expired, or was already used.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "You're invited — Signal",
  robots: { index: false, follow: false, nocache: true },
};

export default async function CustomerInvitePage(props: PageProps<"/invite/customer/[token]">) {
  const { token } = await props.params;
  const invite = await getCustomerInvite(token);
  return (
    <div className="ws" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 16 }}>
        <Link href="/" aria-label="Creos Labs home" style={{ display: "flex" }}>
          <BrandLockup height={22} />
        </Link>
        {invite ? (
          <>
            <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>Create your Signal account</h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>
              You’ve been invited to Signal on the <b>{PLAN_LABEL[invite.plan]}</b> plan. This creates your own agency account. You’ll add a workspace for each client, and your team, clients and reports stay private to you.
            </p>
            <InviteSignup kind="customer" token={token} email={invite.email} defaultWorkspaceName={invite.workspaceName ?? ""} />
          </>
        ) : (
          <>
            <h1 style={{ margin: "12px 0 0", fontSize: 26, letterSpacing: "-0.02em" }}>This invitation isn’t available</h1>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ws-ink-60)" }}>It may have expired or already been used. Ask whoever invited you for a new one.</p>
            <Link href="/login" style={{ fontWeight: 600 }}>
              Sign in →
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
