-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0016: Cell leaders
-- Adds a restricted Cell Leader role, cell-scoped permissions and tables for
-- cells, cell members and cell attendance (Sunday, Wednesday, special
-- programmes) tracked by date. RLS scopes cell leaders to their own cells
-- while Super Administrators with cells.view_all / cells.manage_all can see
-- and manage every cell. Audit triggers record all activity.
-- No cell data is seeded here.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Permissions and role
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, module, description) values
  ('cells.view', 'cells', 'View own cell, cell members and cell attendance records.'),
  ('cells.manage', 'cells', 'Create and manage own cell, cell members and cell attendance records.'),
  ('cells.view_all', 'cells', 'View all cell leaders, cells, cell members and cell attendance records.'),
  ('cells.manage_all', 'cells', 'Manage all cells, cell members and cell attendance records.'),
  ('people.reference_view', 'people', 'View person names and contact details for ministry module records without accessing the People register.'),
  ('users.reference_view', 'users', 'View active user names for ministry assignments without accessing User Management.')
on conflict (permission_key) do nothing;

insert into public.roles (role_name, description) values
  ('Cell Leader', 'Restricted ministry user account: Cell Ministry (own cell, members and attendance), Evangelism, Baptism and Foundation School.')
on conflict (role_name) do nothing;

-- Cell Leader: restricted ministry user. Own-cell access only (RLS enforces
-- ownership); operational access to Evangelism, Baptism and Foundation School.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'cells.view', 'cells.manage',
  'people.reference_view', 'users.reference_view',
  'evangelism.view', 'evangelism.manage', 'evangelism.assign_followup',
  'baptism.view', 'baptism.manage',
  'foundation_school.view', 'foundation_school.manage_students',
  'foundation_school.manage_classes', 'foundation_school.record_attendance'
)
where r.role_name = 'Cell Leader'
on conflict (role_id, permission_id) do nothing;

-- Super Administrator: full oversight and management of every cell.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'cells.view', 'cells.manage', 'cells.view_all', 'cells.manage_all',
  'people.reference_view', 'users.reference_view'
)
where r.role_name = 'Super Administrator'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.cells (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  leader_user_id uuid not null references public.users(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cells_name_not_blank check (length(btrim(name)) > 0),
  constraint cells_name_length check (length(name) <= 120),
  constraint cells_description_length check (
    description is null or length(description) <= 500
  )
);

create unique index cells_leader_name_unique
  on public.cells (leader_user_id, lower(name));
create index cells_leader_user_idx on public.cells (leader_user_id);
create index cells_created_by_idx on public.cells (created_by);

create trigger cells_set_updated_at
  before update on public.cells
  for each row execute function public.set_updated_at();

create table public.cell_members (
  id uuid primary key default gen_random_uuid(),
  cell_id uuid not null references public.cells(id) on delete cascade,
  full_name text not null,
  phone text,
  email text,
  notes text,
  added_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cell_members_name_not_blank check (length(btrim(full_name)) > 0),
  constraint cell_members_name_length check (length(full_name) <= 120),
  constraint cell_members_phone_length check (phone is null or length(phone) <= 40),
  constraint cell_members_email_length check (email is null or length(email) <= 254),
  constraint cell_members_notes_length check (notes is null or length(notes) <= 500)
);

create index cell_members_cell_idx on public.cell_members (cell_id);
create index cell_members_added_by_idx on public.cell_members (added_by);

create trigger cell_members_set_updated_at
  before update on public.cell_members
  for each row execute function public.set_updated_at();

create table public.cell_attendance (
  id uuid primary key default gen_random_uuid(),
  cell_id uuid not null references public.cells(id) on delete cascade,
  service_type text not null,
  service_date date not null default current_date,
  male_count integer not null default 0,
  female_count integer not null default 0,
  teens_count integer not null default 0,
  children_count integer not null default 0,
  first_timers_count integer not null default 0,
  total_count integer generated always as (
    male_count + female_count + teens_count + children_count
  ) stored,
  notes text,
  recorded_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cell_attendance_service_type_check check (
    service_type in ('sunday_service', 'wednesday_service', 'special_programme')
  ),
  constraint cell_attendance_date_reasonable check (
    service_date >= date '1900-01-01'
  ),
  constraint cell_attendance_male_non_negative check (male_count >= 0),
  constraint cell_attendance_female_non_negative check (female_count >= 0),
  constraint cell_attendance_teens_non_negative check (teens_count >= 0),
  constraint cell_attendance_children_non_negative check (children_count >= 0),
  constraint cell_attendance_first_timers_non_negative check (
    first_timers_count >= 0
  ),
  constraint cell_attendance_first_timers_within_total check (
    first_timers_count <= male_count + female_count + teens_count + children_count
  ),
  constraint cell_attendance_notes_length check (
    notes is null or length(notes) <= 500
  ),
  constraint cell_attendance_unique_entry unique (cell_id, service_type, service_date)
);

create index cell_attendance_cell_date_idx
  on public.cell_attendance (cell_id, service_date desc);
create index cell_attendance_recorded_by_idx on public.cell_attendance (recorded_by);

create trigger cell_attendance_set_updated_at
  before update on public.cell_attendance
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers (module: cells)
-- ---------------------------------------------------------------------------
create trigger audit_cells_changes
  after insert or update or delete on public.cells
  for each row execute function public.audit_trigger_function('cells');

create trigger audit_cell_members_changes
  after insert or update or delete on public.cell_members
  for each row execute function public.audit_trigger_function('cells');

create trigger audit_cell_attendance_changes
  after insert or update or delete on public.cell_attendance
  for each row execute function public.audit_trigger_function('cells');

-- ---------------------------------------------------------------------------
-- Authorisation helpers (SECURITY DEFINER to avoid recursive RLS lookups)
-- ---------------------------------------------------------------------------
create or replace function public.current_user_can_view_cell(p_cell_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cells c
    where c.id = p_cell_id
      and (
        public.current_user_has_permission('cells.view_all')
        or (
          c.leader_user_id = public.current_app_user_id()
          and public.current_user_has_permission('cells.view')
        )
      )
  );
$$;

create or replace function public.current_user_can_manage_cell(p_cell_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cells c
    where c.id = p_cell_id
      and (
        public.current_user_has_permission('cells.manage_all')
        or (
          c.leader_user_id = public.current_app_user_id()
          and public.current_user_has_permission('cells.manage')
        )
      )
  );
$$;

revoke all on function public.current_user_can_view_cell(uuid) from public, anon;
revoke all on function public.current_user_can_manage_cell(uuid) from public, anon;
grant execute on function public.current_user_can_view_cell(uuid)
  to authenticated, service_role;
grant execute on function public.current_user_can_manage_cell(uuid)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table privileges and Row Level Security
-- ---------------------------------------------------------------------------
alter table public.cells enable row level security;
alter table public.cell_members enable row level security;
alter table public.cell_attendance enable row level security;

revoke all on public.cells, public.cell_members, public.cell_attendance from anon;

grant select, insert, update on public.cells to authenticated;
revoke delete on public.cells from authenticated;
grant select, insert, update, delete on public.cell_members to authenticated;
grant select, insert, update, delete on public.cell_attendance to authenticated;

-- cells
create policy cells_select_own_or_all
  on public.cells for select to authenticated
  using (
    public.current_user_has_permission('cells.view_all')
    or (
      leader_user_id = public.current_app_user_id()
      and public.current_user_has_permission('cells.view')
    )
  );

create policy cells_insert_own_or_all
  on public.cells for insert to authenticated
  with check (
    created_by = public.current_app_user_id()
    and (
      public.current_user_has_permission('cells.manage_all')
      or (
        leader_user_id = public.current_app_user_id()
        and public.current_user_has_permission('cells.manage')
      )
    )
  );

create policy cells_update_own_or_all
  on public.cells for update to authenticated
  using (
    public.current_user_has_permission('cells.manage_all')
    or (
      leader_user_id = public.current_app_user_id()
      and public.current_user_has_permission('cells.manage')
    )
  )
  with check (
    public.current_user_has_permission('cells.manage_all')
    or (
      leader_user_id = public.current_app_user_id()
      and public.current_user_has_permission('cells.manage')
    )
  );

-- cell_members
create policy cell_members_select_accessible_cell
  on public.cell_members for select to authenticated
  using (public.current_user_can_view_cell(cell_id));

create policy cell_members_insert_manage_cell
  on public.cell_members for insert to authenticated
  with check (
    public.current_user_can_manage_cell(cell_id)
    and added_by = public.current_app_user_id()
  );

create policy cell_members_update_manage_cell
  on public.cell_members for update to authenticated
  using (public.current_user_can_manage_cell(cell_id))
  with check (public.current_user_can_manage_cell(cell_id));

create policy cell_members_delete_manage_cell
  on public.cell_members for delete to authenticated
  using (public.current_user_can_manage_cell(cell_id));

-- cell_attendance
create policy cell_attendance_select_accessible_cell
  on public.cell_attendance for select to authenticated
  using (public.current_user_can_view_cell(cell_id));

create policy cell_attendance_insert_manage_cell
  on public.cell_attendance for insert to authenticated
  with check (
    public.current_user_can_manage_cell(cell_id)
    and recorded_by = public.current_app_user_id()
  );

create policy cell_attendance_update_manage_cell
  on public.cell_attendance for update to authenticated
  using (public.current_user_can_manage_cell(cell_id))
  with check (public.current_user_can_manage_cell(cell_id));

create policy cell_attendance_delete_manage_cell
  on public.cell_attendance for delete to authenticated
  using (public.current_user_can_manage_cell(cell_id));

-- ---------------------------------------------------------------------------
-- Ministry module reference access
-- Cell Leaders / ministry users work in Evangelism, Baptism and Foundation
-- School (which link to persons and assignee accounts) without receiving the
-- People register or User Management permissions. These policies are additive
-- (permissive OR) to the existing people.view / users.view policies.
-- ---------------------------------------------------------------------------
create policy persons_select_ministry_reference
  on public.persons for select to authenticated
  using (public.current_user_has_permission('people.reference_view'));

create policy users_select_ministry_reference
  on public.users for select to authenticated
  using (
    account_status = 'active'
    and public.current_user_has_permission('users.reference_view')
  );
