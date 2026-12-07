-- Per-account entitlement overrides.
--
-- A plan sets an account's defaults (see src/lib/signal/entitlements.ts). This
-- column holds an account's own exceptions on top of that: a founding partner, a
-- development account, an Enterprise customer, or an arrangement such as
-- unlimited analyses at cost. Keys that are present win over the plan; a limit
-- set to null means unlimited. The app validates what is written here and
-- ignores anything it doesn't recognise when reading. Safe to run more than once.

alter table organisations add column if not exists entitlements jsonb not null default '{}'::jsonb;

-- Brand now includes Signal-branded reports only; co-branding and white-label are
-- Agency and above. Accounts already on Brand that were using co-branded reports
-- keep that, so nothing they rely on changes under them. (Anything else they were
-- sent in the past is untouched: only the settings applied from now on differ.)
update organisations
set entitlements = entitlements || '{"customBranding": true}'::jsonb
where plan in ('trial', 'brand')
  and report_branding is not null
  and report_branding ->> 'mode' = 'co_branded'
  and not (entitlements ? 'customBranding');
