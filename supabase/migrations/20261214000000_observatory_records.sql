-- Study Observatory cloud sync.
-- One row per record (session, goal, day plan, weekly review, preferences, deletion marker).
-- Every row belongs to the signed-in user; Row Level Security makes other users' rows invisible.

create table if not exists public.observatory_records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('session', 'goal', 'plan', 'review', 'prefs', 'tombstone')),
  id         text        not null check (length(id) between 1 and 200),
  data       jsonb       not null,
  -- Client edit time (epoch ms). For the same record the newer edit wins.
  updated_at bigint      not null,
  -- Server time the row last changed. Devices pull rows changed since their last pull.
  synced_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, kind, id)
);

create index if not exists observatory_records_pull on public.observatory_records (user_id, synced_at);

alter table public.observatory_records enable row level security;

drop policy if exists "Own records: read" on public.observatory_records;
drop policy if exists "Own records: insert" on public.observatory_records;
drop policy if exists "Own records: update" on public.observatory_records;
drop policy if exists "Own records: delete" on public.observatory_records;

create policy "Own records: read" on public.observatory_records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own records: insert" on public.observatory_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own records: update" on public.observatory_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own records: delete" on public.observatory_records
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Anonymous visitors get nothing; signed-in users only reach their own rows through the policies above.
revoke all on public.observatory_records from anon;
grant select, insert, update, delete on public.observatory_records to authenticated;

-- Stamp server time, and never let an older edit overwrite a newer one
-- (e.g. a device that was offline pushes a stale copy after another device's edit).
create or replace function public.observatory_records_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.updated_at = old.updated_at and new.data = old.data then
    return old;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists observatory_records_stamp on public.observatory_records;
create trigger observatory_records_stamp
  before insert or update on public.observatory_records
  for each row execute function public.observatory_records_stamp();
