-- Plans: trial, brand, agency, agency_pro, enterprise.
--   brand       1 brand workspace,   100 analyses a month
--   agency      5 brand workspaces,  400 shared analyses a month, white-label reports
--   agency_pro  15 brand workspaces, 1,000 shared analyses a month
--   enterprise  set per customer (see the overrides below)
-- The old 'team' plan becomes 'brand'. Safe to run more than once.

-- organisations.plan
alter table organisations drop constraint if exists organisations_plan_check;
update organisations set plan = 'brand' where plan = 'team';
alter table organisations alter column plan set default 'brand';
alter table organisations
  add constraint organisations_plan_check check (plan in ('trial','brand','agency','agency_pro','enterprise'));

-- customer_invites.plan
alter table customer_invites drop constraint if exists customer_invites_plan_check;
update customer_invites set plan = 'brand' where plan = 'team';
alter table customer_invites
  add constraint customer_invites_plan_check check (plan in ('trial','brand','agency','agency_pro','enterprise'));

-- A per-account override for the number of client workspaces, like
-- monthly_analysis_limit does for analyses. Null means the plan's own cap
-- (enterprise has none by default).
alter table organisations add column if not exists max_workspaces integer
  check (max_workspaces is null or max_workspaces >= 0);
