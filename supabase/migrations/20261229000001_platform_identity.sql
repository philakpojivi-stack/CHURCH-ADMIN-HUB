-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0001: Platform identity
-- Blueprint refs: 3.2 A (tables 1-5), 5 (roles & permissions), 8.2 (authorisation)
-- Creates: roles, permissions, users, user_roles, role_permissions
--          plus authorisation helper functions and Row Level Security policies.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  role_name text not null unique,
  description text,
  is_system_role boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint roles_name_not_blank check (length(btrim(role_name)) > 0)
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  permission_key text not null unique,
  module text not null,
  description text,
  created_at timestamptz not null default now(),
  constraint permissions_key_not_blank check (length(btrim(permission_key)) > 0),
  constraint permissions_module_not_blank check (length(btrim(module)) > 0)
);

create table public.users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text,
  profile_photo text,
  account_status text not null default 'active',
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_account_status_check check (account_status in ('active', 'suspended')),
  constraint users_full_name_not_blank check (length(btrim(full_name)) > 0),
  constraint users_email_not_blank check (length(btrim(email)) > 0)
);

create unique index users_email_lower_idx on public.users (lower(email));
create index users_account_status_idx on public.users (account_status);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  assigned_by uuid references public.users(id) on delete set null,
  assigned_at timestamptz not null default now(),
  constraint user_roles_user_role_unique unique (user_id, role_id)
);

create index user_roles_role_id_idx on public.user_roles (role_id);
create index user_roles_assigned_by_idx on public.user_roles (assigned_by);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  constraint role_permissions_role_permission_unique unique (role_id, permission_id)
);

create index role_permissions_permission_id_idx on public.role_permissions (permission_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create trigger roles_set_updated_at
  before update on public.roles
  for each row execute function public.set_updated_at();

create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorisation helpers
-- All helpers are SECURITY DEFINER so policies can look up the signed-in
-- app user and their permissions without recursive RLS evaluation.
-- Suspended accounts never resolve as authorised because both helpers
-- require users.account_status = 'active'.
-- ---------------------------------------------------------------------------
create or replace function public.current_app_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from public.users u
  where u.auth_user_id = (select auth.uid())
    and u.account_status = 'active'
  limit 1;
$$;

create or replace function public.current_user_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users u
    join public.user_roles ur on ur.user_id = u.id
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where u.auth_user_id = (select auth.uid())
      and u.account_status = 'active'
      and p.permission_key = p_permission
  );
$$;

revoke all on function public.current_app_user_id() from public, anon;
revoke all on function public.current_user_has_permission(text) from public, anon;
grant execute on function public.current_app_user_id() to authenticated, service_role;
grant execute on function public.current_user_has_permission(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.users enable row level security;
alter table public.user_roles enable row level security;
alter table public.role_permissions enable row level security;

-- Internal tables are not reachable by anonymous visitors at all.
revoke all on public.roles, public.permissions, public.users, public.user_roles, public.role_permissions from anon;
-- Authenticated users never physically delete core identity records
-- (user_roles and role_permissions keep delete grants for their RLS-guarded
-- management policies, e.g. removing a role from an administrator).
revoke delete on public.roles, public.permissions, public.users from authenticated;

-- roles
create policy roles_select_active_users
  on public.roles for select to authenticated
  using (public.current_app_user_id() is not null);

create policy roles_insert_system_config
  on public.roles for insert to authenticated
  with check (public.current_user_has_permission('system.configure'));

create policy roles_update_system_config
  on public.roles for update to authenticated
  using (public.current_user_has_permission('system.configure'))
  with check (public.current_user_has_permission('system.configure'));

-- permissions
create policy permissions_select_active_users
  on public.permissions for select to authenticated
  using (public.current_app_user_id() is not null);

create policy permissions_insert_system_config
  on public.permissions for insert to authenticated
  with check (public.current_user_has_permission('system.configure'));

create policy permissions_update_system_config
  on public.permissions for update to authenticated
  using (public.current_user_has_permission('system.configure'))
  with check (public.current_user_has_permission('system.configure'));

-- users
create policy users_select_self_or_authorised
  on public.users for select to authenticated
  using (
    id = public.current_app_user_id()
    or public.current_user_has_permission('users.view')
    or public.current_user_has_permission('users.manage')
  );

create policy users_insert_users_manage
  on public.users for insert to authenticated
  with check (public.current_user_has_permission('users.manage'));

create policy users_update_users_manage
  on public.users for update to authenticated
  using (public.current_user_has_permission('users.manage'))
  with check (public.current_user_has_permission('users.manage'));

-- user_roles
create policy user_roles_select_self_or_authorised
  on public.user_roles for select to authenticated
  using (
    user_id = public.current_app_user_id()
    or public.current_user_has_permission('users.view')
    or public.current_user_has_permission('users.manage')
  );

create policy user_roles_insert_users_manage
  on public.user_roles for insert to authenticated
  with check (public.current_user_has_permission('users.manage'));

create policy user_roles_update_users_manage
  on public.user_roles for update to authenticated
  using (public.current_user_has_permission('users.manage'))
  with check (public.current_user_has_permission('users.manage'));

create policy user_roles_delete_users_manage
  on public.user_roles for delete to authenticated
  using (public.current_user_has_permission('users.manage'));

-- role_permissions
create policy role_permissions_select_active_users
  on public.role_permissions for select to authenticated
  using (public.current_app_user_id() is not null);

create policy role_permissions_insert_system_config
  on public.role_permissions for insert to authenticated
  with check (public.current_user_has_permission('system.configure'));

create policy role_permissions_update_system_config
  on public.role_permissions for update to authenticated
  using (public.current_user_has_permission('system.configure'))
  with check (public.current_user_has_permission('system.configure'));

create policy role_permissions_delete_system_config
  on public.role_permissions for delete to authenticated
  using (public.current_user_has_permission('system.configure'));
