-- Who may pay online, per account.
--
-- Off by default: an account sees Subscribe, plan switching and the Stripe portal only once the platform admin switches this on for it
-- (Admin -> Accounts -> "Can pay online"), so early access accounts on a plan set by hand are never asked to pay. People named in the
-- STRIPE_BILLING_TESTERS environment variable can pay whatever this says, and STRIPE_BILLING_TESTERS=* opens payment to every account.
-- Organisations stay select-only for members (0024); only the service role writes this.

alter table organisations add column if not exists billing_online boolean not null default false;
