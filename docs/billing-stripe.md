# Signal billing through Stripe

Owners of invited accounts subscribe to Signal from **Workspace > Billing**. Signup stays invite-only. Payment, card changes, invoices, plan
switches and cancelling all happen on Stripe's own pages (Checkout and the Customer Portal). Stripe tells the app what changed, and the
app sets the account's plan to match.

## How it works

| Piece | Where | What it does |
|---|---|---|
| Plans to prices | `src/lib/billing/plans.ts`, `prices.ts` | A plan's price is the one with its **lookup key** (`signal_brand_monthly_aud` and so on), else the default price of the active product with metadata `signal_plan` = the plan. No price ids in env. |
| Checkout | `POST /api/billing/checkout` | Owner only. Makes the account's Stripe customer the first time, then opens Checkout for the chosen plan. Refused for Enterprise and custom (overridden) accounts, and when a subscription is already live. |
| Portal | `POST /api/billing/portal` | Owner only. Opens Stripe's Customer Portal for the account's customer. |
| Webhook | `POST /api/billing/webhook` | Verifies Stripe's signature, re-reads the subscription from Stripe, and saves it to `organisations` (migration 0044). |
| Plan rules | `src/lib/billing/sync.ts` | `active`, `trialing`, `past_due`: the price's plan. `canceled`, `unpaid`, `incomplete_expired`, `paused`: **trial** limits (workspaces and history kept). `incomplete`: no change. An Enterprise plan is never changed. |
| Return from Checkout | `src/lib/billing/view.ts` | The Billing page reads the finished Checkout session and applies it straight away, so the owner doesn't wait for the webhook. |

**Who can pay** is decided per account: Admin > Customers > Accounts > **Can pay online** (`organisations.billing_online`, migration 0045).
Off by default, so a new or early access account is never asked to pay; the plan you set in Admin is free until you switch it on. People
named in `STRIPE_BILLING_TESTERS` can always pay, and `STRIPE_BILLING_TESTERS=*` opens it to every account. An account with a live
subscription can always reach its card, invoices and cancelling, whatever the switch says.

Entitlement overrides (founding partner, "unlimited at cost") are untouched by Stripe. Those accounts can't open Checkout. Admin won't
change the plan of an account that pays through Stripe (the dropdown is locked and shows its Stripe status): Stripe would keep charging the
old plan and put it back. Change it from the owner's Billing page or in Stripe.

## Set up (test mode first)

1. Run migration `supabase/migrations/0044_stripe_billing.sql` in Supabase.
2. In Stripe (test mode), copy the secret key into `.env.local` as `STRIPE_SECRET_KEY=sk_test_...`.
3. Create the products, prices and portal configuration:

   ```bash
   npx tsx scripts/stripe-setup.ts
   ```

   Add the id it prints as `STRIPE_PORTAL_CONFIGURATION=bpc_...`.
4. Webhook. Locally, with the Stripe CLI:

   ```bash
   stripe listen --forward-to localhost:3000/api/billing/webhook
   ```

   Put the `whsec_...` it prints in `STRIPE_WEBHOOK_SECRET`. On Vercel, add an endpoint in the Stripe dashboard at
   `https://www.creos-labs.com/api/billing/webhook` with these events: `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`.
5. Sign in as an account owner, open Billing, subscribe with the test card `4242 4242 4242 4242`, then try a plan change, a cancel, and
   a failed renewal (test clock or the `4000 0000 0000 0341` card).

## Test on the real site (Stripe test mode)

Production runs with **test** keys. Only people named in `STRIPE_BILLING_TESTERS` (and accounts you switch on in Admin, so leave those
off while testing) see online payment, and no real money moves. Your founder account has entitlement overrides, so it can't subscribe: test with a second owner account. Everything in
Stripe below is done in the dashboard with **Test mode** switched on (top right).

### A. Stripe: products and prices

Product catalog > Add product, three times, one column of this table each:

| Field | Signal Brand | Signal Agency | Signal Agency Pro |
|---|---|---|---|
| **Name** | Signal Brand | Signal Agency | Signal Agency Pro |
| **Description** | Creative assurance for in-house marketing teams. Score, assess and improve static and video ads for every supported platform and placement, with timestamped feedback and the highest-impact recommendation. 1 brand workspace, 100 analyses a month, unlimited team members. | Advanced creative intelligence for performance and creative agencies. Everything in Brand, plus beat-by-beat video analysis, detailed revision briefs, alternative hooks and CTAs, cross-placement comparisons and white-labelled reports. 5 client workspaces, 400 analyses a month shared across them, unlimited team members. | Creative intelligence at scale for agencies with larger client portfolios. Everything in Agency, plus a portfolio overview across all your clients, with more workspaces on request. 15 client workspaces, 1,000 analyses a month shared across them, unlimited team members. |
| **Price** | 49.00 AUD | 149.00 AUD | 299.00 AUD |
| **Pricing** | Recurring, Monthly | Recurring, Monthly | Recurring, Monthly |
| **Include tax in price** | No | No | No |
| **Statement descriptor** | CREOS LABS SIGNAL | CREOS LABS SIGNAL | CREOS LABS SIGNAL |
| **Unit label** | (empty) | (empty) | (empty) |
| **Metadata (required)** | `signal_plan` = `brand` | `signal_plan` = `agency` | `signal_plan` = `agency_pro` |
| **Lookup key (optional)** | `signal_brand_monthly_aud` | `signal_agency_monthly_aud` | `signal_agency_pro_monthly_aud` |
| **Marketing features** (one "Add feature" each; leave "lost benefit variation" empty) | 1 brand workspace<br>100 analyses a month<br>Static and video creative assessments<br>All supported advertising platforms<br>Platform and placement-specific scoring<br>Timestamped visual feedback<br>Highest-impact creative recommendation<br>Creative library and revision history<br>Standard PDF assessment reports<br>Unlimited team members | Everything in Brand<br>5 client workspaces<br>400 analyses a month, shared across workspaces<br>Beat-by-beat video analysis<br>Detailed creative revision briefs<br>Alternative hooks and CTA recommendations<br>Cross-placement creative comparisons<br>Benchmarking against each brand’s own history<br>Detailed technical PDF reports<br>White-labelled reports and custom agency branding<br>Unlimited team members | Everything in Agency<br>15 client workspaces<br>1,000 analyses a month, shared across workspaces<br>Portfolio overview across all your clients<br>White-label reporting across all workspaces<br>Additional workspaces on request<br>Unlimited team members |

Notes:
- The app recognises each plan by the product's **metadata** `signal_plan`, typed exactly as above. The price must be the product's default
  price (the first price on a new product is). A lookup key also works and wins if both are set; in the dashboard it's under the price's
  "More pricing options", then "Advanced".
- Prices exclude GST, so "Include tax in price" is No. The statement descriptor is what customers see on their bank statement. There's no
  unit label because plans are a flat monthly price with unlimited team members.
- The description and features only claim what each plan includes today (`src/components/site/signal-plans.ts`). If a plan changes, update
  this table, `scripts/stripe-setup.ts` and Stripe.
- Instead of sections A and B, `STRIPE_SECRET_KEY=sk_test_... npx tsx scripts/stripe-setup.ts` does the same, and prints a portal id for
  `STRIPE_PORTAL_CONFIGURATION`.

### B. Stripe: Customer Portal

Settings > Billing > Customer portal:
- Turn on: update payment methods; update customer information (name, email, billing address, tax ID); invoice history.
- Cancellations: on, **at the end of the billing period**; collect a reason if you like.
- Subscriptions: let customers switch plans, add the three Signal products (each with its one price), prorate changes.
  Without this, the portal shows no "Update plan" and the Billing page's Switch buttons fall back to the plain portal.
- Pausing: leave **off**. The app treats a paused subscription as unpaid, so the account drops to trial limits at once.
- Business information: a headline, and the links `https://www.creos-labs.com/privacy` and `https://www.creos-labs.com/terms`.
- Save. The app uses this default configuration, so `STRIPE_PORTAL_CONFIGURATION` isn't needed.

### C. Stripe: payments, emails, branding

- Settings > Billing > Revenue recovery > Retries: Smart Retries on; when all retries fail, **cancel the subscription** (that is what moves
  an unpaid account to trial limits).
- Settings > Billing > Revenue recovery > Emails, and Settings > Business > Customer emails: send receipts for successful payments and
  emails for failed payments and expiring cards.
- Settings > Business > Public details and Branding: business name, support email, logo, colours (shown on Checkout, the portal,
  receipts and invoices).
- Settings > Billing > Invoices: invoice prefix, and your ABN in the footer or as a tax ID, if you want it on invoices.
- GST, optional: Settings > Tax, add your Australian registration and origin address, then set `STRIPE_AUTOMATIC_TAX=on` in Vercel.

### D. Stripe: keys and webhook

- Developers > API keys: copy the **Secret key** (`sk_test_...`).
- Developers > Webhooks > Add endpoint: URL `https://www.creos-labs.com/api/billing/webhook`; events `checkout.session.completed`,
  `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`,
  `customer.subscription.resumed`. After saving, reveal and copy the **Signing secret** (`whsec_...`).

### E. Supabase, Vercel, deploy

1. Supabase > SQL editor: run `supabase/migrations/0044_stripe_billing.sql`.
2. Vercel > Settings > Environment Variables, **Production**: `STRIPE_SECRET_KEY` (the `sk_test_` key), `STRIPE_WEBHOOK_SECRET`,
   `STRIPE_BILLING_TESTERS` (the test account's email), and `STRIPE_AUTOMATIC_TAX=on` only if you set up tax.
3. Deploy the code (merge to main and push). A deploy after step 2 picks up the variables; if the code is already live, redeploy.

### F. Test

1. Admin > Customers > Invitations: invite the test email on the Trial plan, and accept it.
2. As that account, Workspace > Billing: Subscribe to a plan with card `4242 4242 4242 4242`, any future date, any CVC. Check the plan,
   usage limit, card and invoice.
3. Manage subscription: switch plan, update the card, cancel (the page shows the end date).
4. To see an ended subscription, cancel it immediately on the subscription's page in the Stripe dashboard: Billing should drop to Trial. (A failed renewal is hard to force on a live subscription; it is covered by the
   unit tests and `/qa/billing?state=pastdue`.)
5. If something doesn't update, Stripe > Webhooks > the endpoint lists each delivery and the response; Vercel's logs show lines tagged
   `[billing]`.

## Customers: from early access to paying

Signal stays invite-only. Payment is always by the account **owner**, from Workspace > Billing, by card through Stripe. Nothing is charged
until an owner subscribes, and no plan changes on its own except when a paid subscription ends (then: trial limits).

### A new person

1. They use "Request early access" on the website. The email lands in the Supabase `waitlist` table (Table editor > waitlist). It isn't
   shown in Admin.
2. You invite them: Admin > Customers > Invitations. Email, plan **Trial**, link valid 7, 14 or 30 days, optional workspace name, tick
   "send" to email the link.
3. They open the link, create their account and organisation, and are its owner. Trial: 1 brand workspace, 10 analyses a month, Signal
   reports. A trial has no end date.
4. To give them a plan for free, set it on their row in Admin > Accounts and leave **Can pay online** off.
5. When they should start paying, switch **Can pay online** on and Save. They open Billing, pick Brand, Agency or Agency Pro and pay in
   Stripe Checkout. The plan changes as soon as they return.
6. From then on Stripe bills monthly; they manage the card, invoices, plan and cancelling from "Manage subscription".

### Someone already using Signal

Find the account in Admin > Customers. Nothing changes for them until you switch **Can pay online** on for their row. Once it's on, what
they see on Billing depends on how the account is set up:

| Account today | On Billing they see | What to do |
|---|---|---|
| Trial | Choose a plan, with Subscribe buttons | Tell them to subscribe when ready. |
| Brand, Agency or Agency Pro set by hand, no overrides | Their plan, plus Choose a plan to start paying by card | They keep the plan free until they subscribe. Give them a date; after it, set anyone who hasn't subscribed to Trial in Admin. |
| A plan with overrides ("custom", e.g. Founding partner, Unlimited at cost) | "Custom arrangement", no Subscribe | They can't pay online while overrides are on. If they should move to a standard plan: agree it with them, then Admin > the account > preset "Clear overrides", and they subscribe. If the arrangement stays, nothing changes. |
| Enterprise | No Subscribe | Invoice by hand, outside this flow. |

A discount for early customers: Stripe > Product catalog > Coupons, create a coupon, add a promotion code, and send them the code.
Checkout has a "promotion code" field.

Roll out a few accounts at a time by switching them on in Admin; no redeploy is needed. To open payment to every account at once, set
`STRIPE_BILLING_TESTERS=*` and redeploy.

### Telling them

A short email from you is enough, for example: "Signal is moving to paid plans on <date>. Your account, workspaces and reports stay as
they are. To keep <plan>, open Workspace > Billing and choose a plan; you pay by card through Stripe, monthly, in AUD (plus GST if it
applies). Questions: hello@creos-labs.com."

## Environment

| Variable | Needed | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` | Yes | Without it, online payment is off and Billing reads as before. |
| `STRIPE_WEBHOOK_SECRET` | Yes | Signing secret of the webhook endpoint. |
| `STRIPE_PORTAL_CONFIGURATION` | Recommended | From `stripe-setup.ts`. Without it, Stripe uses the account's default portal settings. |
| `STRIPE_BILLING_TESTERS` | Optional | Comma-separated emails of people who can always pay online (you, while testing), on top of the accounts switched on in Admin. `*` opens it to every account. Unset: only switched-on accounts. Locally, set it to `*` or your email to see the online Billing page. |
| `STRIPE_AUTOMATIC_TAX` | Optional | `on` charges GST through Stripe Tax. Set up Stripe Tax (registration, origin address) in the dashboard first. Prices are created tax-exclusive. |
| `NEXT_PUBLIC_SITE_URL` | Already set | Where Checkout and the portal send people back to. |

## Before going live

- In Stripe's settings, turn on retries and choose what happens after the final failed retry: **cancel the subscription**. That is what
  drops an unpaid account to trial limits.
- Turn on customer emails for receipts and failed payments.
- Decide on GST. Prices say "excluding GST". If you're registered, set up Stripe Tax and set `STRIPE_AUTOMATIC_TAX=on`.
- Clear the test accounts' Stripe ids: test-mode customers don't exist in live mode, so Checkout would fail for them. In the SQL editor:
  `update organisations set stripe_customer_id = null, stripe_subscription_id = null, subscription_status = null, stripe_price_id = null,
  current_period_end = null, subscription_cancel_at = null, billing_synced_at = null where stripe_customer_id is not null;`
  and set those accounts' plans back in Admin.
- Keep `STRIPE_BILLING_TESTERS` naming only yourself, and switch accounts on in Admin when it's their turn to pay (or set it to `*` to open
  payment to everyone).
- Run `npx tsx scripts/stripe-setup.ts --live` with the live key. Add the live webhook endpoint and its secret to Vercel production.
