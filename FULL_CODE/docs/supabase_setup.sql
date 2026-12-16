-- ASHA Saathi optional cloud sync. Run once in the Supabase SQL editor of YOUR project.
-- Each signed-in user can insert and read only their own rows (row level security).
-- Use fictional/training data only.
create table if not exists public.field_records (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  time       timestamptz not null,
  source     text, kind text, member_id text, item text, village text, detail text,
  created_at timestamptz not null default now()
);
alter table public.field_records enable row level security;
create policy "insert own records" on public.field_records
  for insert to authenticated with check (user_id = auth.uid());
create policy "read own records" on public.field_records
  for select to authenticated using (user_id = auth.uid());
