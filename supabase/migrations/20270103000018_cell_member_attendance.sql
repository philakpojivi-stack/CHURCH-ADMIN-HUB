-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0018: Member-level cell attendance
-- Tracks each cell member as present or absent for a service type and date
-- (Sunday, Wednesday, special programme). Attendance summaries (present /
-- absent) are derived from these records per cell, service and date.
-- RLS reuses the cell access helpers: cell leaders manage their own cell,
-- while Super Administrators with cells.manage_all manage every cell.
-- ============================================================================

insert into public.permissions (permission_key, module, description) values
  (
    'cells.record_attendance',
    'cells',
    'Track member attendance for own cell services. Super Administrators view attendance summaries without recording them.'
  )
on conflict (permission_key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = 'cells.record_attendance'
where r.role_name = 'Cell Leader'
on conflict (role_id, permission_id) do nothing;

alter table public.cell_members
  add constraint cell_members_id_cell_unique unique (id, cell_id);

create table public.cell_member_attendance (
  id uuid primary key default gen_random_uuid(),
  cell_id uuid not null references public.cells(id) on delete cascade,
  member_id uuid not null,
  service_type text not null,
  service_date date not null default current_date,
  status text not null,
  recorded_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cell_member_attendance_member_cell_fkey
    foreign key (member_id, cell_id)
    references public.cell_members(id, cell_id)
    on delete cascade,
  constraint cell_member_attendance_service_type_check check (
    service_type in ('sunday_service', 'wednesday_service', 'special_programme')
  ),
  constraint cell_member_attendance_date_reasonable check (
    service_date >= date '1900-01-01'
  ),
  constraint cell_member_attendance_status_check check (
    status in ('present', 'absent')
  ),
  constraint cell_member_attendance_unique_entry
    unique (member_id, service_type, service_date)
);

create index cell_member_attendance_cell_date_idx
  on public.cell_member_attendance (cell_id, service_date desc);
create index cell_member_attendance_member_idx
  on public.cell_member_attendance (member_id);
create index cell_member_attendance_recorded_by_idx
  on public.cell_member_attendance (recorded_by);

create trigger cell_member_attendance_set_updated_at
  before update on public.cell_member_attendance
  for each row execute function public.set_updated_at();

create trigger audit_cell_member_attendance_changes
  after insert or update or delete on public.cell_member_attendance
  for each row execute function public.audit_trigger_function('cells');

alter table public.cell_member_attendance enable row level security;
revoke all on public.cell_member_attendance from anon;
grant select, insert, update, delete on public.cell_member_attendance
  to authenticated;

create policy cell_member_attendance_select_accessible_cell
  on public.cell_member_attendance for select to authenticated
  using (public.current_user_can_view_cell(cell_id));

create policy cell_member_attendance_insert_manage_cell
  on public.cell_member_attendance for insert to authenticated
  with check (
    public.current_user_has_permission('cells.record_attendance')
    and public.current_user_can_manage_cell(cell_id)
    and recorded_by = public.current_app_user_id()
  );

create policy cell_member_attendance_update_manage_cell
  on public.cell_member_attendance for update to authenticated
  using (
    public.current_user_has_permission('cells.record_attendance')
    and public.current_user_can_manage_cell(cell_id)
  )
  with check (
    public.current_user_has_permission('cells.record_attendance')
    and public.current_user_can_manage_cell(cell_id)
    and recorded_by = public.current_app_user_id()
  );

create policy cell_member_attendance_delete_manage_cell
  on public.cell_member_attendance for delete to authenticated
  using (
    public.current_user_has_permission('cells.record_attendance')
    and public.current_user_can_manage_cell(cell_id)
  );
