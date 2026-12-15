-- Knowledge graph: allow 'node' rows (fields, subjects, topics, projects, aims, tags) in observatory_records.
-- Additive: existing rows and older app versions are unaffected (they ignore kinds they do not know).
-- Run once in the Supabase SQL editor before deploying the app version that syncs the graph.
alter table public.observatory_records drop constraint if exists observatory_records_kind_check;
alter table public.observatory_records add constraint observatory_records_kind_check
  check (kind in ('session', 'goal', 'plan', 'review', 'prefs', 'tombstone', 'node'));
