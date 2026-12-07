// Invites a new customer to Signal. They get a link; opening it lets them create
// their account and an agency account of their own (never added to yours).
//
//   npx tsx scripts/invite-customer.ts jane@agency.com
//   npx tsx scripts/invite-customer.ts jane@agency.com --plan agency --name "Northwind" --days 14
//   npx tsx scripts/invite-customer.ts jane@agency.com --site https://www.creos-labs.com --send
//
// --plan   trial (default) | brand | agency | agency_pro | enterprise
// --name   suggested account name (they can change it)
// --days   how long the link works (default 14)
// --site   the address the link should point at (default NEXT_PUBLIC_SITE_URL)
// --send   also email the link (needs RESEND_API_KEY and EMAIL_FROM)
//
// Reads .env.local. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

import { createAdminClient } from "../src/lib/supabase/admin";
import { newCustomerToken } from "../src/lib/auth-signup";
import { normaliseEmail } from "../src/lib/signal/team";
import { isOrgPlan, PLAN_LABEL } from "../src/app/signal/report-branding";
import { PLAN_ANALYSIS_LIMIT } from "../src/lib/signal/usage";
import { sendResend } from "../src/lib/integrations/adapters/email";

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const email = normaliseEmail(args.find((a) => !a.startsWith("--") && !["--plan", "--name", "--days", "--site"].includes(args[args.indexOf(a) - 1])));
  if (!email) return console.error("Usage: npx tsx scripts/invite-customer.ts <email> [--plan trial|brand|agency|agency_pro|enterprise] [--name \"Workspace\"] [--days 14] [--site https://…] [--send]");
  const plan = flag(args, "--plan") ?? "trial";
  if (!isOrgPlan(plan)) return console.error(`Unknown plan "${plan}". Use trial, brand, agency, agency_pro or enterprise.`);
  const days = Math.max(1, Math.min(90, Number(flag(args, "--days") ?? 14) || 14));
  const name = flag(args, "--name")?.trim().slice(0, 60) || null;
  const site = (flag(args, "--site") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

  const admin = createAdminClient();
  const token = newCustomerToken();
  const { error } = await admin.from("customer_invites").insert({
    token,
    email,
    plan,
    workspace_name: name,
    expires_at: new Date(Date.now() + days * 86_400_000).toISOString(),
  });
  if (error) return console.error(/customer_invites/.test(error.message) ? "Run migration 0027 in Supabase first." : error.message);

  const link = `${site}/invite/customer/${token}`;
  console.log(`\nInvited ${email} on the ${PLAN_LABEL[plan]} plan (${PLAN_ANALYSIS_LIMIT[plan]} analyses a month). Works for ${days} days.\n\n  ${link}\n`);

  if (args.includes("--send")) {
    try {
      await sendResend(email, {
        subject: "You're invited to Signal",
        text: `You've been invited to Signal by Creos Labs.\n\nCreate your account: ${link}\n\nThe link works for ${days} days. If you weren't expecting this, ignore it.`,
        html: `<p>You've been invited to Signal by Creos Labs.</p><p><a href="${link}">Create your account</a></p><p style="color:#77746d;font-size:12px">The link works for ${days} days. If you weren't expecting this, ignore it.</p>`,
      });
      console.log("Email sent.");
    } catch (e) {
      console.error(`Couldn't send the email (${e instanceof Error ? e.message : e}). Send the link yourself.`);
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
