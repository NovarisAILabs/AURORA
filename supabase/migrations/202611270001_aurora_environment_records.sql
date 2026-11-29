-- AURORA Universal Environment Engine: account-isolated cloud records.
-- Run once in Supabase SQL Editor. RLS is mandatory; never expose service-role keys.
create table if not exists public.aurora_environment_records (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 3 and 100),
  record_type text not null check (record_type in ('environment','role','mission','adaptation')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.aurora_environment_records enable row level security;
revoke all on public.aurora_environment_records from anon;
grant select, insert, update, delete on public.aurora_environment_records to authenticated;
drop policy if exists "Users read their own AURORA environments" on public.aurora_environment_records;
create policy "Users read their own AURORA environments" on public.aurora_environment_records for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users insert their own AURORA environments" on public.aurora_environment_records;
create policy "Users insert their own AURORA environments" on public.aurora_environment_records for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update their own AURORA environments" on public.aurora_environment_records;
create policy "Users update their own AURORA environments" on public.aurora_environment_records for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete their own AURORA environments" on public.aurora_environment_records;
create policy "Users delete their own AURORA environments" on public.aurora_environment_records for delete to authenticated using (auth.uid() = user_id);
