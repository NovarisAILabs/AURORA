-- AURORA's isolated, disposable RLS verification table.
-- Run once in Supabase SQL Editor. It contains no application data.
create table if not exists public.aurora_rls_probe (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  payload text not null,
  created_at timestamptz not null default now()
);

alter table public.aurora_rls_probe enable row level security;
revoke all on table public.aurora_rls_probe from anon;
grant select, insert, update, delete on table public.aurora_rls_probe to authenticated;

drop policy if exists "aurora_rls_probe_owner_only" on public.aurora_rls_probe;
create policy "aurora_rls_probe_owner_only"
  on public.aurora_rls_probe
  for all
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

comment on table public.aurora_rls_probe is
  'Disposable AURORA integration test table; contains only temporary RLS probe rows.';
