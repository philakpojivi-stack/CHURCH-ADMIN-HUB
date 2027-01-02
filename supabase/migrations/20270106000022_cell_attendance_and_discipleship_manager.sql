-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0022: Super Administrator attendance
-- input and Discipleship & Foundation School Manager role
--
-- * Super Administrators see every record and approve entries (confirm /
--   verify cell members) but do not register cell members. They can manually
--   input cell member attendance figures for any service.
-- * Cell Leaders and Cell Ministry Managers register/manage cell members.
-- * Discipleship and Foundation School Manager oversees Foundation School,
--   Baptism and Evangelism and tracks Discipleship Class progress across
--   cell members.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Permissions
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, module, description) values
  (
    'cells.register_members',
    'cells',
    'Register, edit and remove cell members for own cell or all cells. Super Administrators approve entries instead of registering members.'
  ),
  (
    'cells.manage_progress',
    'cells',
    'Update Foundation School, Discipleship Class and Baptism progress for cell members.'
  )
on conflict (permission_key) do nothing;

-- Super Administrators can manually input cell member attendance figures.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = 'cells.record_attendance'
where r.role_name = 'Super Administrator'
on conflict (role_id, permission_id) do nothing;

-- Super Administrators do not register people directly; cell leaders register
-- members (which creates linked persons records) and Super Administrators
-- review/approve. They keep read access to every record.
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and r.role_name = 'Super Administrator'
  and p.permission_key in (
    'people.create', 'people.edit', 'people.manage_categories'
  );

-- Cell Leaders and Cell Ministry Managers register/manage cell members and
-- update member ministry progress.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p
  on p.permission_key in ('cells.register_members', 'cells.manage_progress')
where r.role_name in ('Cell Leader', 'Cell Ministry Manager')
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Discipleship and Foundation School Manager role
-- Oversees Foundation School, Baptism and Evangelism and tracks Discipleship
-- Class progress across cell members. No People register, Attendance,
-- User Management, Settings or Audit Logs access.
-- ---------------------------------------------------------------------------
insert into public.roles (role_name, description) values
  (
    'Discipleship and Foundation School Manager',
    'Oversees Foundation School, Baptism and Evangelism, and tracks Discipleship Class progress for cell members.'
  )
on conflict (role_name) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'cells.view', 'cells.view_all', 'cells.manage_progress',
  'people.reference_view', 'users.reference_view',
  'evangelism.view', 'evangelism.manage', 'evangelism.assign_followup',
  'baptism.view', 'baptism.manage', 'baptism.verify', 'baptism.complete',
  'foundation_school.view',
  'foundation_school.manage_students',
  'foundation_school.manage_classes',
  'foundation_school.record_attendance',
  'foundation_school.verify_completion'
)
where r.role_name = 'Discipleship and Foundation School Manager'
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. RLS updates
-- ---------------------------------------------------------------------------

-- Cell member registration requires cells.register_members. Oversight update
-- policies still allow cells.manage_all holders to confirm/verify members.
drop policy if exists cell_members_insert_manage_cell on public.cell_members;
drop policy if exists cell_members_update_manage_cell on public.cell_members;
drop policy if exists cell_members_delete_manage_cell on public.cell_members;

create policy cell_members_insert_manage_cell
  on public.cell_members for insert to authenticated
  with check (
    public.current_user_has_permission('cells.register_members')
    and public.current_user_can_manage_cell(cell_id)
    and added_by = public.current_app_user_id()
  );

create policy cell_members_update_manage_cell
  on public.cell_members for update to authenticated
  using (
    public.current_user_can_manage_cell(cell_id)
    and (
      public.current_user_has_permission('cells.register_members')
      or public.current_user_has_permission('cells.manage_all')
    )
  )
  with check (
    public.current_user_can_manage_cell(cell_id)
    and (
      public.current_user_has_permission('cells.register_members')
      or public.current_user_has_permission('cells.manage_all')
    )
  );

create policy cell_members_delete_manage_cell
  on public.cell_members for delete to authenticated
  using (
    public.current_user_has_permission('cells.register_members')
    and public.current_user_can_manage_cell(cell_id)
  );

-- Member ministry progress can be updated by Cell Leaders, Cell Ministry
-- Managers and the Discipleship and Foundation School Manager.
drop policy if exists cell_member_progress_insert on public.cell_member_progress;
drop policy if exists cell_member_progress_update on public.cell_member_progress;

create policy cell_member_progress_insert
  on public.cell_member_progress for insert to authenticated
  with check (
    public.current_user_has_permission('cells.manage_progress')
    and public.current_user_can_view_cell(cell_id)
    and updated_by = public.current_app_user_id()
  );

create policy cell_member_progress_update
  on public.cell_member_progress for update to authenticated
  using (
    public.current_user_has_permission('cells.manage_progress')
    and public.current_user_can_view_cell(cell_id)
  )
  with check (
    public.current_user_has_permission('cells.manage_progress')
    and public.current_user_can_view_cell(cell_id)
    and updated_by = public.current_app_user_id()
  );
