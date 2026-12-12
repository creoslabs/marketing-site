-- An organisation must always keep at least one owner, enforced by the database.
--
-- The team routes already refuse to remove or demote the last owner, but they read the owner count and then write, so two owners
-- removing or demoting each other at the same moment could both pass the check and leave the organisation with none. This trigger
-- takes a lock per organisation, so such changes happen one at a time, and re-checks inside it.
--
-- It does not get in the way of:
--   - an organisation being deleted (its members go with it), or
--   - the only member of an organisation going away (a personal workspace deleted with its owner's account).
-- It does stop an account deletion (which removes that person's memberships) when they are the last owner of an organisation that
-- still has other members: make someone else an owner first.
--
-- Safe to run more than once.

create or replace function public.keep_one_owner() returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Only an owner row that is being removed, demoted or moved matters.
  if old.role <> 'owner' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' and new.org_id = old.org_id then
    return new;
  end if;

  -- One owner change per organisation at a time, so each check sees the other's result.
  perform pg_advisory_xact_lock(hashtext('org-owner:' || old.org_id::text));

  if not exists (select 1 from organisations where id = old.org_id)
     or exists (select 1 from organisation_members where org_id = old.org_id and role = 'owner' and user_id <> old.user_id)
     or not exists (select 1 from organisation_members where org_id = old.org_id and user_id <> old.user_id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  raise exception 'An organisation needs at least one owner.' using errcode = 'P0001';
end;
$$;

drop trigger if exists keep_one_owner on public.organisation_members;
create trigger keep_one_owner
  before delete or update of role, org_id on public.organisation_members
  for each row execute function public.keep_one_owner();
