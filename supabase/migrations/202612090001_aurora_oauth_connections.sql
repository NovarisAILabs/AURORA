-- Per-user OAuth connection storage. Tokens are encrypted by the Worker before insertion.
-- These tables are service-role-only; browser clients never receive provider tokens.
create table if not exists public.aurora_oauth_states (
  state_hash text primary key check (length(state_hash) = 64),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('github')),
  code_verifier text not null,
  redirect_uri text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.aurora_oauth_states enable row level security;
revoke all on public.aurora_oauth_states from anon, authenticated;

create table if not exists public.aurora_provider_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('github')),
  account_id text not null,
  account_label text not null default '',
  scopes text[] not null default '{}',
  encrypted_access_token text not null,
  encrypted_refresh_token text,
  token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);
alter table public.aurora_provider_connections enable row level security;
revoke all on public.aurora_provider_connections from anon, authenticated;
comment on table public.aurora_provider_connections is 'Encrypted per-user provider credentials; accessible only through the trusted AURORA Worker service role.';
