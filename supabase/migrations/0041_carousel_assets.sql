-- Carousels: several images analysed together as one creative. Additive; safe to run more than once. NOT for release until the
-- carousel analysis is built (docs/signal-carousels.md): the app only offers carousels when NEXT_PUBLIC_CAROUSELS=on.
--
-- 1. An asset can now be a carousel. Its row is the one creative (one score, one analysis credit); its slides are rows below.
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.signal_assets'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%format%' and pg_get_constraintdef(oid) ilike '%video%'
  loop
    execute format('alter table public.signal_assets drop constraint %I', c);
  end loop;
end $$;
alter table signal_assets add constraint signal_assets_format_check check (format in ('video', 'static', 'carousel'));

-- 2. The slides, in order. One row per slide: where its file is stored and its size. Written by the server only.
create table if not exists signal_asset_slides (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references signal_assets(id) on delete cascade,
  position integer not null check (position between 1 and 10),
  filename text not null,
  storage_path text not null,
  width integer,
  height integer,
  -- What was judged and measured about this slide (message, text legibility, product framing, edge clearance), written by the analysis.
  analysis jsonb,
  created_at timestamptz not null default now(),
  unique (asset_id, position)
);
create index if not exists signal_asset_slides_asset_idx on signal_asset_slides (asset_id, position);
create index if not exists signal_asset_slides_path_idx on signal_asset_slides (storage_path);

alter table signal_asset_slides enable row level security;
-- A slide is visible exactly when its asset is (the asset policy applies inside the sub-select).
drop policy if exists "select own slides" on signal_asset_slides;
create policy "select own slides" on signal_asset_slides for select using (
  exists (select 1 from signal_assets a where a.id = asset_id)
);

-- A finding about one slide of a carousel names it.
alter table signal_findings add column if not exists slide integer;

-- 3. The daily cleanup must not delete a slide's file: a slide is the report's picture. It may delete the slides of a run that failed
--    for good (nothing will show them), like any other original.
create or replace function public.abandoned_uploads(older_than interval, max_rows integer)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'signal-assets'
    and o.created_at < now() - older_than
    and o.name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$'
    and not exists (
      select 1 from public.signal_assets a
      where a.storage_path = o.name
        and not (
          (a.format = 'video' and a.status = 'done')
          or (a.status = 'failed' and a.retry_after is null)
        )
    )
    and not exists (
      select 1 from public.signal_asset_slides s
      join public.signal_assets a on a.id = s.asset_id
      where s.storage_path = o.name
        and not (a.status = 'failed' and a.retry_after is null)
    )
  order by o.created_at
  limit greatest(1, least(max_rows, 1000));
$$;

revoke all on function public.abandoned_uploads(interval, integer) from public, anon, authenticated;
grant execute on function public.abandoned_uploads(interval, integer) to service_role;
