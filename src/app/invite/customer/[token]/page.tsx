import type { Metadata } from "next";
import { getCustomerInvite } from "@/lib/auth-signup";
import { PLAN_LABEL } from "@/app/signal/report-branding";
import { CustomerInviteSignup, InviteUnavailable } from "@/components/auth/invite-views";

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
  if (!invite) return <InviteUnavailable kind="customer" />;
  return <CustomerInviteSignup token={token} email={invite.email} planLabel={PLAN_LABEL[invite.plan]} defaultWorkspaceName={invite.workspaceName ?? ""} />;
}
