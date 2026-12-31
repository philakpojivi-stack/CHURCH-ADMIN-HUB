-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0015: Attendance headcount and goals
-- Adds aggregate headcount fields to service sessions (Male, Female, Teens,
-- Children, First timers and a stored total), attendance goals per service
-- type or church-wide, goal-management permission, workflow updates for
-- aggregate-only registers and updated summary RPC. No attendance data is
-- seeded here.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Session headcount fields
-- ---------------------------------------------------------------------------
alter table public.service_sessions
  add column male_count integer,
  add column female_count integer,
  add column teens_count integer,
  add column children_count integer,
  add column first_timers_count integer,
  add column headcount_total integer generated always as (
    coalesce(male_count, 0)
    + coalesce(female_count, 0)
    + coalesce(teens_count, 0)
    + coalesce(children_count, 0)
  ) stored,
  add column headcount_recorded boolean generated always as (
    male_count is not null
    or female_count is not null
    or teens_count is not null
    or children_count is not null
    or first_timers_count is not null
  ) stored;

alter table public.service_sessions
  add constraint service_sessions_male_count_non_negative
    check (male_count is null or male_count >= 0),
  add constraint service_sessions_female_count_non_negative
    check (female_count is null or female_count >= 0),
  add constraint service_sessions_teens_count_non_negative
    check (teens_count is null or teens_count >= 0),
  add constraint service_sessions_children_count_non_negative
    check (children_count is null or children_count >= 0),
  add constraint service_sessions_first_timers_count_non_negative
    check (first_timers_count is null or first_timers_count >= 0);

-- ---------------------------------------------------------------------------
-- Register workflow enforcement (updated)
--   Headcount can be recorded/updated while the register is editable by roles
--   with attendance.record, attendance.edit or attendance.create_session.
--   Status changes and session metadata edits remain separate, and submitting
--   a register now requires at least one attendance entry OR a recorded
--   headcount so aggregate-only counts can be submitted.
-- ---------------------------------------------------------------------------
create or replace function public.enforce_service_session_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record_count integer;
begin
  if tg_op = 'INSERT' then
    if new.attendance_status <> 'draft' then
      raise exception 'New service sessions must start as draft.';
    end if;
    if new.verified_by is not null or new.verified_at is not null then
      raise exception 'Verification details are set only when a register is verified.';
    end if;
    return new;
  end if;

  if new.id <> old.id
     or new.created_by is distinct from old.created_by
     or new.created_at <> old.created_at then
    raise exception 'Service session identity and creation details cannot be changed.';
  end if;

  if new.attendance_status is distinct from old.attendance_status then
    if new.service_type_id is distinct from old.service_type_id
       or new.service_date is distinct from old.service_date
       or new.service_title is distinct from old.service_title
       or new.start_time is distinct from old.start_time
       or new.end_time is distinct from old.end_time
       or new.venue is distinct from old.venue
       or new.notes is distinct from old.notes
       or new.male_count is distinct from old.male_count
       or new.female_count is distinct from old.female_count
       or new.teens_count is distinct from old.teens_count
       or new.children_count is distinct from old.children_count
       or new.first_timers_count is distinct from old.first_timers_count then
      raise exception 'Update the session details separately from changing the register status.';
    end if;

    if not (
      (old.attendance_status = 'draft' and new.attendance_status in ('submitted', 'cancelled'))
      or (old.attendance_status = 'submitted' and new.attendance_status in ('draft', 'complete', 'cancelled'))
      or (old.attendance_status = 'complete' and new.attendance_status = 'submitted')
    ) then
      raise exception 'This register status change is not allowed.';
    end if;

    if old.attendance_status = 'draft' and new.attendance_status = 'submitted' then
      if not public.current_user_has_permission('attendance.record') then
        raise exception 'You do not have permission to submit an attendance register.';
      end if;
    elsif old.attendance_status = 'complete' and new.attendance_status = 'submitted' then
      if not public.current_user_has_permission('attendance.verify') then
        raise exception 'You do not have permission to reopen a verified register.';
      end if;
    elsif new.attendance_status in ('draft', 'complete') then
      if not public.current_user_has_permission('attendance.verify') then
        raise exception 'You do not have permission to verify or return an attendance register.';
      end if;
    elsif new.attendance_status = 'cancelled' then
      if not public.current_user_has_permission('attendance.create_session') then
        raise exception 'You do not have permission to cancel a service session.';
      end if;
    end if;

    if new.attendance_status = 'submitted' then
      select count(*) into v_record_count
      from public.attendance_records ar
      where ar.service_session_id = new.id;
      if v_record_count = 0 and not new.headcount_recorded then
        raise exception 'Record at least one attendance entry or a headcount before submitting the register.';
      end if;
    end if;

    if new.attendance_status = 'complete' then
      new.verified_by := public.current_app_user_id();
      new.verified_at := now();
    else
      new.verified_by := null;
      new.verified_at := null;
    end if;
  else
    if new.verified_by is distinct from old.verified_by
       or new.verified_at is distinct from old.verified_at then
      raise exception 'Verification details can only change through register verification.';
    end if;
    if old.attendance_status not in ('draft', 'submitted') then
      raise exception 'A complete or cancelled register cannot be edited.';
    end if;

    if new.service_type_id is distinct from old.service_type_id
       or new.service_date is distinct from old.service_date
       or new.service_title is distinct from old.service_title
       or new.start_time is distinct from old.start_time
       or new.end_time is distinct from old.end_time
       or new.venue is distinct from old.venue
       or new.notes is distinct from old.notes then
      if not public.current_user_has_permission('attendance.create_session') then
        raise exception 'You do not have permission to edit service session details.';
      end if;
    elsif new.male_count is distinct from old.male_count
       or new.female_count is distinct from old.female_count
       or new.teens_count is distinct from old.teens_count
       or new.children_count is distinct from old.children_count
       or new.first_timers_count is distinct from old.first_timers_count then
      if not (
        public.current_user_has_permission('attendance.record')
        or public.current_user_has_permission('attendance.edit')
        or public.current_user_has_permission('attendance.create_session')
      ) then
        raise exception 'You do not have permission to record attendance headcount.';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_service_session_workflow() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Attendance goals (per service type or all services, one per metric/scope)
-- ---------------------------------------------------------------------------
create table public.attendance_goals (
  id uuid primary key default gen_random_uuid(),
  service_type_id uuid references public.service_types(id) on delete cascade,
  metric text not null,
  target_value integer not null,
  notes text,
  created_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_goals_metric_check check (
    metric in ('total', 'male', 'female', 'teens', 'children', 'first_timers')
  ),
  constraint attendance_goals_target_positive check (target_value >= 1),
  constraint attendance_goals_notes_length check (
    notes is null or length(notes) <= 500
  )
);

create unique index attendance_goals_service_type_metric_unique
  on public.attendance_goals (service_type_id, metric)
  where service_type_id is not null;

create unique index attendance_goals_global_metric_unique
  on public.attendance_goals (metric)
  where service_type_id is null;

create trigger attendance_goals_set_updated_at
  before update on public.attendance_goals
  for each row execute function public.set_updated_at();

create trigger audit_attendance_goals_changes
  after insert or update or delete on public.attendance_goals
  for each row execute function public.audit_trigger_function('attendance');

alter table public.attendance_goals enable row level security;

revoke all on public.attendance_goals from anon;
grant select, insert, update, delete on public.attendance_goals to authenticated;

create policy attendance_goals_select_attendance_view
  on public.attendance_goals for select to authenticated
  using (public.current_user_has_permission('attendance.view'));

create policy attendance_goals_insert_manage_goals
  on public.attendance_goals for insert to authenticated
  with check (public.current_user_has_permission('attendance.manage_goals'));

create policy attendance_goals_update_manage_goals
  on public.attendance_goals for update to authenticated
  using (public.current_user_has_permission('attendance.manage_goals'))
  with check (public.current_user_has_permission('attendance.manage_goals'));

create policy attendance_goals_delete_manage_goals
  on public.attendance_goals for delete to authenticated
  using (public.current_user_has_permission('attendance.manage_goals'));

-- ---------------------------------------------------------------------------
-- Permissions: attendance.manage_goals
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, module, description) values
  ('attendance.manage_goals', 'attendance', 'Set attendance goals and growth targets.')
on conflict (permission_key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = 'attendance.manage_goals'
where r.role_name in (
  'Super Administrator',
  'General Administration Administrator',
  'Module Administrator'
)
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Updated per-session summary RPC including headcount fields
-- ---------------------------------------------------------------------------
drop function public.get_attendance_session_summaries(date, date, uuid, text, integer);

create function public.get_attendance_session_summaries(
  p_date_from date default null,
  p_date_to date default null,
  p_service_type_id uuid default null,
  p_status text default null,
  p_limit integer default null
)
returns table (
  session_id uuid,
  service_date date,
  service_title text,
  service_type_id uuid,
  service_type_name text,
  service_type_key text,
  start_time time,
  end_time time,
  venue text,
  notes text,
  attendance_status text,
  verified_at timestamptz,
  created_at timestamptz,
  present_count integer,
  absent_count integer,
  excused_count integer,
  total_count integer,
  batch_count integer,
  male_count integer,
  female_count integer,
  teens_count integer,
  children_count integer,
  first_timers_count integer,
  headcount_total integer,
  headcount_recorded boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    s.id as session_id,
    s.service_date as service_date,
    s.service_title as service_title,
    s.service_type_id as service_type_id,
    st.name as service_type_name,
    st.system_key as service_type_key,
    s.start_time as start_time,
    s.end_time as end_time,
    s.venue as venue,
    s.notes as notes,
    s.attendance_status as attendance_status,
    s.verified_at as verified_at,
    s.created_at as created_at,
    (select count(*)::integer from public.attendance_records ar
      where ar.service_session_id = s.id and ar.attendance_status = 'present') as present_count,
    (select count(*)::integer from public.attendance_records ar
      where ar.service_session_id = s.id and ar.attendance_status = 'absent') as absent_count,
    (select count(*)::integer from public.attendance_records ar
      where ar.service_session_id = s.id and ar.attendance_status = 'excused') as excused_count,
    (select count(*)::integer from public.attendance_records ar
      where ar.service_session_id = s.id) as total_count,
    (select count(*)::integer from public.attendance_batches ab
      where ab.service_session_id = s.id) as batch_count,
    s.male_count as male_count,
    s.female_count as female_count,
    s.teens_count as teens_count,
    s.children_count as children_count,
    s.first_timers_count as first_timers_count,
    s.headcount_total as headcount_total,
    s.headcount_recorded as headcount_recorded
  from public.service_sessions s
  join public.service_types st on st.id = s.service_type_id
  where (p_date_from is null or s.service_date >= p_date_from)
    and (p_date_to is null or s.service_date <= p_date_to)
    and (p_service_type_id is null or s.service_type_id = p_service_type_id)
    and (p_status is null or s.attendance_status = p_status)
  order by s.service_date desc, s.start_time desc nulls last, s.created_at desc
  limit p_limit;
$$;

revoke all on function public.get_attendance_session_summaries(date, date, uuid, text, integer)
  from public, anon;
grant execute on function public.get_attendance_session_summaries(date, date, uuid, text, integer)
  to authenticated;
