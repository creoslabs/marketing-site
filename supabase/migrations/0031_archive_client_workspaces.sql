-- Archiving client workspaces.
--
-- Routine client management should not mean deleting anything. An archived
-- workspace disappears from the switcher and stops counting towards the plan's
-- workspace limit, but its creative, reports and history are all kept, and it can
-- be restored. Safe to run more than once.

alter table signal_clients add column if not exists archived_at timestamptz;

create index if not exists signal_clients_org_active_idx on signal_clients (org_id) where archived_at is null;
