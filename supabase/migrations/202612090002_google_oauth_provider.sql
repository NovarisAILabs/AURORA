-- Extend the private per-user OAuth tables to support Google Workspace.
alter table public.aurora_oauth_states drop constraint if exists aurora_oauth_states_provider_check;
alter table public.aurora_oauth_states add constraint aurora_oauth_states_provider_check check (provider in ('github', 'google'));
alter table public.aurora_provider_connections drop constraint if exists aurora_provider_connections_provider_check;
alter table public.aurora_provider_connections add constraint aurora_provider_connections_provider_check check (provider in ('github', 'google'));
