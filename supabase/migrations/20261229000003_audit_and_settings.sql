-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0003: Audit logs and system settings
-- Blueprint refs: 3.2 A.6 audit_logs, 3.2 I.44 system_settings, 8.7 audit rules
-- Audit logs are append-only for application users: writes happen only through
-- SECURITY DEFINER functions/triggers. consent_records is deferred to the
-- People foundation migration because it requires persons (see decision log).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete set null,
  action text not null,
  module text not null,
  record_type text,
  record_id text,
  previous_values jsonb,
  new_values jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create index audit_logs_user_id_idx on public.audit_logs (user_id);
create index audit_logs_module_idx on public.audit_logs (module);
create index audit_logs_record_idx on public.audit_logs (record_type, record_id);

create table public.system_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  description text,
  updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint system_settings_key_not_blank check (length(btrim(setting_key)) > 0)
);

create trigger system_settings_set_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit trigger function
-- Captures create/update/delete on sensitive tables. Updates that only touch
-- updated_at are ignored to avoid noise (e.g. last_login_at updates are
-- recorded as explicit auth events instead).
-- ---------------------------------------------------------------------------
create or replace function public.audit_trigger_function()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_record_id text;
  v_previous jsonb;
  v_new jsonb;
  v_module text;
begin
  v_module := coalesce(tg_argv[0], tg_table_name);
  v_user_id := public.current_app_user_id();

  if tg_op = 'UPDATE'
     and (to_jsonb(new) - 'updated_at') = (to_jsonb(old) - 'updated_at') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_record_id := to_jsonb(new) ->> 'id';
    v_new := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_record_id := to_jsonb(new) ->> 'id';
    v_previous := to_jsonb(old);
    v_new := to_jsonb(new);
  else
    v_record_id := to_jsonb(old) ->> 'id';
    v_previous := to_jsonb(old);
  end if;

  insert into public.audit_logs
    (user_id, action, module, record_type, record_id, previous_values, new_values)
  values
    (v_user_id, lower(tg_op), v_module, tg_table_name, v_record_id, v_previous, v_new);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.audit_trigger_function() from public, anon, authenticated;

-- Attach audit triggers to sensitive tables
create trigger audit_users_changes
  after insert or update or delete on public.users
  for each row execute function public.audit_trigger_function('users');

create trigger audit_roles_changes
  after insert or update or delete on public.roles
  for each row execute function public.audit_trigger_function('access');

create trigger audit_user_roles_changes
  after insert or update or delete on public.user_roles
  for each row execute function public.audit_trigger_function('access');

create trigger audit_role_permissions_changes
  after insert or update or delete on public.role_permissions
  for each row execute function public.audit_trigger_function('access');

create trigger audit_system_settings_changes
  after insert or update or delete on public.system_settings
  for each row execute function public.audit_trigger_function('settings');

-- ---------------------------------------------------------------------------
-- Record sign-in / sign-out events.
-- Called by the server immediately after a successful password sign-in and
-- immediately before sign-out. Also updates last_login_at on sign-in.
-- ---------------------------------------------------------------------------
create or replace function public.record_auth_event(p_event text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_status text;
begin
  if p_event is null or p_event not in ('login', 'logout') then
    raise exception 'Invalid auth event';
  end if;

  select u.id, u.account_status
    into v_user_id, v_status
  from public.users u
  where u.auth_user_id = (select auth.uid())
  limit 1;

  if v_user_id is null then
    raise exception 'Not authorised';
  end if;

  if p_event = 'login' and v_status = 'active' then
    update public.users
       set last_login_at = now()
     where id = v_user_id;
  end if;

  insert into public.audit_logs (user_id, action, module, record_type, record_id)
  values (v_user_id, p_event, 'auth', 'user', v_user_id::text);
end;
$$;

revoke all on function public.record_auth_event(text) from public, anon;
grant execute on function public.record_auth_event(text) to authenticated, service_role;

-- Current timestamp helper used by UI/diagnostics (non-sensitive).
create or replace function public.server_time()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;

grant execute on function public.server_time() to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

revoke all on public.audit_logs, public.system_settings from anon;
revoke insert, update, delete, truncate on public.audit_logs from authenticated;
revoke delete on public.system_settings from authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert, update on public.system_settings to authenticated;

-- audit_logs: readable only with audit_logs.view; append-only for app users
create policy audit_logs_select_authorised
  on public.audit_logs for select to authenticated
  using (public.current_user_has_permission('audit_logs.view'));

-- system_settings
create policy system_settings_select_settings_view
  on public.system_settings for select to authenticated
  using (public.current_user_has_permission('settings.view'));

create policy system_settings_insert_system_config
  on public.system_settings for insert to authenticated
  with check (public.current_user_has_permission('system.configure'));

create policy system_settings_update_system_config
  on public.system_settings for update to authenticated
  using (public.current_user_has_permission('system.configure'))
  with check (public.current_user_has_permission('system.configure'));
