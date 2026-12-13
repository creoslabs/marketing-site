-- Signal subscriptions paid through Stripe. An owner subscribes from Workspace > Billing (Stripe Checkout) and manages the card, invoices,
-- plan changes and cancelling in Stripe's Customer Portal. Stripe tells the app what changed through a webhook (/api/billing/webhook), and
-- the server copies the subscription's state onto the account here and sets organisations.plan to match. Nothing in the browser can write
-- these columns: organisations is select-only for members (0024), and every write is the service role.
--
-- When a subscription ends (cancelled, or payment finally fails), the account drops to the trial plan's limits; its workspaces, history and
-- reports are kept. An Enterprise plan is never changed by Stripe.
--
-- Additive; safe to run more than once.

alter table organisations add column if not exists stripe_customer_id text;
alter table organisations add column if not exists stripe_subscription_id text;
-- Stripe's own status: active, trialing, past_due, incomplete, incomplete_expired, canceled, unpaid, paused.
alter table organisations add column if not exists subscription_status text;
alter table organisations add column if not exists stripe_price_id text;
alter table organisations add column if not exists current_period_end timestamptz;
-- When a subscription is set to end (the owner cancelled in the portal), the date it ends. Null when it renews.
alter table organisations add column if not exists subscription_cancel_at timestamptz;
alter table organisations add column if not exists billing_synced_at timestamptz;

create unique index if not exists organisations_stripe_customer_idx on organisations(stripe_customer_id) where stripe_customer_id is not null;
create index if not exists organisations_stripe_subscription_idx on organisations(stripe_subscription_id) where stripe_subscription_id is not null;

comment on column organisations.stripe_customer_id is 'Stripe customer (cus_...) for this account. Set the first time an owner opens Checkout.';
comment on column organisations.subscription_status is 'Copied from Stripe by the webhook. organisations.plan follows it; see src/lib/billing/sync.ts.';
