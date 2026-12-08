-- AURORA account workspaces and privileged admin workspace.
-- All access is authenticated with the user's Supabase JWT. Never use service-role
-- credentials in the browser or mobile application.
create table if not exists public.aurora_user_workspaces (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workspace_key text not null check (workspace_key ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, workspace_key)
);
alter table public.aurora_user_workspaces enable row level security;
revoke all on public.aurora_user_workspaces from anon;
grant select, insert, update, delete on public.aurora_user_workspaces to authenticated;
drop policy if exists "Users read own workspaces" on public.aurora_user_workspaces;
create policy "Users read own workspaces" on public.aurora_user_workspaces
 for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users create own workspaces" on public.aurora_user_workspaces;
create policy "Users create own workspaces" on public.aurora_user_workspaces
 for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users update own workspaces" on public.aurora_user_workspaces;
create policy "Users update own workspaces" on public.aurora_user_workspaces
 for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own workspaces" on public.aurora_user_workspaces;
create policy "Users delete own workspaces" on public.aurora_user_workspaces
 for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.aurora_admin_workspaces (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workspace_key text not null check (workspace_key ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(snapshot) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, workspace_key)
);
alter table public.aurora_admin_workspaces enable row level security;
revoke all on public.aurora_admin_workspaces from anon;
grant select, insert, update, delete on public.aurora_admin_workspaces to authenticated;
-- Admin privilege must be assigned in trusted Supabase app_metadata by an
-- administrator-controlled process. User-editable user_metadata is never trusted.
drop policy if exists "Admins read admin workspaces" on public.aurora_admin_workspaces;
create policy "Admins read admin workspaces" on public.aurora_admin_workspaces
 for select to authenticated using (
   auth.uid() = user_id and (auth.jwt() -> 'app_metadata' ->> 'aurora_role') = 'admin'
 );
drop policy if exists "Admins create admin workspaces" on public.aurora_admin_workspaces;
create policy "Admins create admin workspaces" on public.aurora_admin_workspaces
 for insert to authenticated with check (
   auth.uid() = user_id and (auth.jwt() -> 'app_metadata' ->> 'aurora_role') = 'admin'
 );
drop policy if exists "Admins update admin workspaces" on public.aurora_admin_workspaces;
create policy "Admins update admin workspaces" on public.aurora_admin_workspaces
 for update to authenticated using (
   auth.uid() = user_id and (auth.jwt() -> 'app_metadata' ->> 'aurora_role') = 'admin'
 ) with check (
   auth.uid() = user_id and (auth.jwt() -> 'app_metadata' ->> 'aurora_role') = 'admin'
 );
drop policy if exists "Admins delete admin workspaces" on public.aurora_admin_workspaces;
create policy "Admins delete admin workspaces" on public.aurora_admin_workspaces
 for delete to authenticated using (
   auth.uid() = user_id and (auth.jwt() -> 'app_metadata' ->> 'aurora_role') = 'admin'
 );

comment on table public.aurora_user_workspaces is 'Private per-account AURORA workspace snapshots; RLS derives ownership from auth.uid().';
comment on table public.aurora_admin_workspaces is 'Private administrator workspace snapshots; RLS requires trusted app_metadata aurora_role=admin.';
