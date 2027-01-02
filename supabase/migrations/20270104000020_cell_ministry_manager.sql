-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0020: Cell Ministry Manager role
-- Adds a Cell Ministry-only oversight account. It sees and manages every
-- cell, member, review (confirm/verify) and attendance summary, but has no
-- access to Foundation School, Baptism, Evangelism, People, Attendance,
-- User Management or any other module. Attendance recording stays with the
-- Cell Leader role only.
-- ============================================================================

insert into public.roles (role_name, description) values
  (
    'Cell Ministry Manager',
    'Cell Ministry oversight account: all cell leaders, cells, members, confirmations/verifications and attendance summaries only. No access to other modules.'
  )
on conflict (role_name) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'cells.view', 'cells.manage', 'cells.view_all', 'cells.manage_all',
  'people.reference_view', 'users.reference_view'
)
where r.role_name = 'Cell Ministry Manager'
on conflict (role_id, permission_id) do nothing;
