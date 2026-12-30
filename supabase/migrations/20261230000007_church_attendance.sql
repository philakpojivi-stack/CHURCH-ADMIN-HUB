-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0007: Church service attendance
-- Blueprint refs: 3.2 C (tables 11-14), 4.5, 6.2, 8.2, 11.3, 17
-- Creates: service_types (seeded configuration), service_sessions,
--          attendance_batches, attendance_records, register workflow and
--          lock triggers, batch recording RPC, attendance reporting RPCs,
--          audit triggers and RLS policies.
-- No people, sessions, batches or attendance records are seeded.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Service types (approved configuration data)
-- ---------------------------------------------------------------------------
create table public.service_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  system_key text unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_types_name_not_blank check (length(btrim(name)) > 0),
  constraint service_types_system_key_not_blank check (
    system_key is null or length(btrim(system_key)) > 0
  )
);

create trigger service_types_set_updated_at
  before update on public.service_types
  for each row execute function public.set_updated_at();

insert into public.service_types (name, system_key, description) values
  ('Sunday Service', 'sunday_service', 'Weekly Sunday service.'),
  ('Wednesday Service', 'wednesday_service', 'Weekly Wednesday service.'),
  ('Special Church Service', 'special_church_service', 'Special church-wide service.'),
  ('Special Programme', 'special_programme', 'Attendance at an approved special programme.'),
  ('Other approved service', 'other_approved_service', 'Any other approved church service.')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Service sessions (one register per service session)
-- ---------------------------------------------------------------------------
create table public.service_sessions (
  id uuid primary key default gen_random_uuid(),
  service_type_id uuid not null references public.service_types(id) on delete restrict,
  service_date date not null default current_date,
  service_title text not null,
  start_time time,
  end_time time,
  venue text,
  notes text,
  attendance_status text not null default 'draft',
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_sessions_title_not_blank check (length(btrim(service_title)) > 0),
  constraint service_sessions_status_check check (
    attendance_status in ('draft', 'submitted', 'complete', 'cancelled')
  ),
  constraint service_sessions_time_check check (
    start_time is null or end_time is null or end_time > start_time
  ),
  constraint service_sessions_date_reasonable check (service_date >= date '1900-01-01'),
  constraint service_sessions_verified_fields_check check (
    (attendance_status = 'complete' and verified_by is not null and verified_at is not null)
    or (attendance_status <> 'complete' and verified_by is null and verified_at is null)
  )
);

create index service_sessions_date_idx on public.service_sessions (service_date desc);
create index service_sessions_type_idx on public.service_sessions (service_type_id);
create index service_sessions_status_idx on public.service_sessions (attendance_status);
create index service_sessions_created_by_idx on public.service_sessions (created_by);

create trigger service_sessions_set_updated_at
  before update on public.service_sessions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Attendance batches (batch entry and approved spreadsheet import groups)
-- ---------------------------------------------------------------------------
create table public.attendance_batches (
  id uuid primary key default gen_random_uuid(),
  service_session_id uuid not null references public.service_sessions(id) on delete restrict,
  batch_name text not null,
  submitted_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  submitted_at timestamptz not null default now(),
  verification_status text not null default 'pending',
  constraint attendance_batches_name_not_blank check (length(btrim(batch_name)) > 0),
  constraint attendance_batches_status_check check (
    verification_status in ('pending', 'verified')
  ),
  constraint attendance_batches_id_session_unique unique (id, service_session_id)
);

create index attendance_batches_session_idx on public.attendance_batches (service_session_id);
create index attendance_batches_submitted_by_idx on public.attendance_batches (submitted_by);

-- ---------------------------------------------------------------------------
-- Attendance records (one record per person per session)
-- ---------------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  service_session_id uuid not null references public.service_sessions(id) on delete restrict,
  person_id uuid not null references public.persons(id) on delete restrict,
  attendance_status text not null default 'present',
  check_in_time timestamptz,
  entry_method text not null default 'manual',
  batch_id uuid,
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_records_status_check check (
    attendance_status in ('present', 'absent', 'excused')
  ),
  constraint attendance_records_method_check check (
    entry_method in ('manual', 'batch', 'import')
  ),
  constraint attendance_records_batch_check check (
    (entry_method = 'manual' and batch_id is null)
    or (entry_method in ('batch', 'import') and batch_id is not null)
  ),
  constraint attendance_records_unique unique (service_session_id, person_id),
  constraint attendance_records_batch_fkey foreign key (batch_id, service_session_id)
    references public.attendance_batches (id, service_session_id) on delete restrict
);

create index attendance_records_person_idx on public.attendance_records (person_id);
create index attendance_records_batch_idx on public.attendance_records (batch_id);
create index attendance_records_session_status_idx
  on public.attendance_records (service_session_id, attendance_status);
create index attendance_records_recorded_by_idx on public.attendance_records (recorded_by);

create trigger attendance_records_set_updated_at
  before update on public.attendance_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Register workflow enforcement
--   draft -> submitted (attendance.record; at least one entry required)
--   submitted -> draft (attendance.verify, returned for correction)
--   submitted -> complete (attendance.verify; sets verified_by/verified_at)
--   complete -> submitted (attendance.verify, reopened for correction)
--   draft/submitted -> cancelled (attendance.create_session)
-- Metadata edits are allowed only in draft/submitted by attendance.create_session.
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
       or new.notes is distinct from old.notes then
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
      if v_record_count = 0 then
        raise exception 'Record at least one attendance entry before submitting the register.';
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
    if not public.current_user_has_permission('attendance.create_session') then
      raise exception 'You do not have permission to edit service session details.';
    end if;
  end if;

  return new;
end;
$$;

create trigger service_sessions_enforce_workflow
  before insert or update on public.service_sessions
  for each row execute function public.enforce_service_session_workflow();

revoke all on function public.enforce_service_session_workflow() from public, anon, authenticated;

-- Keep batch verification status aligned with the register status.
create or replace function public.sync_attendance_batches_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.attendance_status = 'complete' and old.attendance_status is distinct from 'complete' then
    update public.attendance_batches
      set verification_status = 'verified'
      where service_session_id = new.id;
  elsif new.attendance_status <> 'complete' and old.attendance_status = 'complete' then
    update public.attendance_batches
      set verification_status = 'pending'
      where service_session_id = new.id;
  end if;
  return null;
end;
$$;

create trigger service_sessions_sync_batch_verification
  after update of attendance_status on public.service_sessions
  for each row execute function public.sync_attendance_batches_verification();

revoke all on function public.sync_attendance_batches_verification() from public, anon, authenticated;

-- Attendance entries are immutable while the register is complete or
-- cancelled, and identity/linkage columns cannot be rewritten on update.
create or replace function public.enforce_attendance_record_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_session_id uuid;
begin
  if tg_op = 'DELETE' then
    v_session_id := old.service_session_id;
  else
    v_session_id := new.service_session_id;
  end if;

  select s.attendance_status into v_status
  from public.service_sessions s
  where s.id = v_session_id;

  if v_status is null then
    raise exception 'The service session could not be found.';
  end if;
  if v_status not in ('draft', 'submitted') then
    raise exception 'This attendance register is locked because the session is complete or cancelled.';
  end if;

  if tg_op = 'UPDATE' then
    if new.service_session_id <> old.service_session_id
       or new.person_id <> old.person_id
       or new.recorded_by is distinct from old.recorded_by
       or new.entry_method <> old.entry_method
       or new.batch_id is distinct from old.batch_id
       or new.created_at <> old.created_at then
      raise exception 'Attendance record identity, person, recorder and entry method cannot be changed.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger attendance_records_enforce_lock
  before insert or update or delete on public.attendance_records
  for each row execute function public.enforce_attendance_record_lock();

revoke all on function public.enforce_attendance_record_lock() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Audit triggers (module: attendance)
-- ---------------------------------------------------------------------------
create trigger audit_service_types_changes
  after insert or update or delete on public.service_types
  for each row execute function public.audit_trigger_function('attendance');

create trigger audit_service_sessions_changes
  after insert or update or delete on public.service_sessions
  for each row execute function public.audit_trigger_function('attendance');

create trigger audit_attendance_batches_changes
  after insert or update or delete on public.attendance_batches
  for each row execute function public.audit_trigger_function('attendance');

create trigger audit_attendance_records_changes
  after insert or update or delete on public.attendance_records
  for each row execute function public.audit_trigger_function('attendance');

-- ---------------------------------------------------------------------------
-- Table privileges and Row Level Security
-- ---------------------------------------------------------------------------
alter table public.service_types enable row level security;
alter table public.service_sessions enable row level security;
alter table public.attendance_batches enable row level security;
alter table public.attendance_records enable row level security;

revoke all on public.service_types, public.service_sessions,
  public.attendance_batches, public.attendance_records from anon;

-- Service types are seeded configuration and are read-only to application
-- sessions until the Settings module provides a management screen.
grant select on public.service_types to authenticated;
revoke insert, update, delete on public.service_types from authenticated;

-- Service sessions are retained; there is no application delete grant.
grant select, insert, update on public.service_sessions to authenticated;
revoke delete on public.service_sessions from authenticated;

-- Batches are inserted by recording actions; verification status is synced by
-- trigger only. There is no application update or delete grant.
grant select, insert on public.attendance_batches to authenticated;
revoke update, delete on public.attendance_batches from authenticated;

-- Attendance rows can be edited/removed only while the register is open
-- (draft/submitted); the RLS policies and lock trigger enforce this.
grant select, insert, update, delete on public.attendance_records to authenticated;

-- service_types
create policy service_types_select_attendance_view
  on public.service_types for select to authenticated
  using (public.current_user_has_permission('attendance.view'));

-- service_sessions
create policy service_sessions_select_attendance_view
  on public.service_sessions for select to authenticated
  using (public.current_user_has_permission('attendance.view'));

create policy service_sessions_insert_attendance_create
  on public.service_sessions for insert to authenticated
  with check (
    public.current_user_has_permission('attendance.create_session')
    and created_by = public.current_app_user_id()
    and attendance_status = 'draft'
    and verified_by is null
    and verified_at is null
  );

create policy service_sessions_update_attendance
  on public.service_sessions for update to authenticated
  using (
    public.current_user_has_permission('attendance.create_session')
    or public.current_user_has_permission('attendance.record')
    or public.current_user_has_permission('attendance.verify')
  )
  with check (
    public.current_user_has_permission('attendance.create_session')
    or public.current_user_has_permission('attendance.record')
    or public.current_user_has_permission('attendance.verify')
  );

-- attendance_batches
create policy attendance_batches_select_attendance_view
  on public.attendance_batches for select to authenticated
  using (public.current_user_has_permission('attendance.view'));

create policy attendance_batches_insert_attendance_record
  on public.attendance_batches for insert to authenticated
  with check (
    public.current_user_has_permission('attendance.record')
    and submitted_by = public.current_app_user_id()
    and verification_status = 'pending'
    and exists (
      select 1
      from public.service_sessions s
      where s.id = attendance_batches.service_session_id
        and s.attendance_status in ('draft', 'submitted')
    )
  );

-- attendance_records
create policy attendance_records_select_attendance_view
  on public.attendance_records for select to authenticated
  using (public.current_user_has_permission('attendance.view'));

create policy attendance_records_insert_attendance_record
  on public.attendance_records for insert to authenticated
  with check (
    public.current_user_has_permission('attendance.record')
    and recorded_by = public.current_app_user_id()
    and exists (
      select 1
      from public.service_sessions s
      where s.id = attendance_records.service_session_id
        and s.attendance_status in ('draft', 'submitted')
    )
  );

create policy attendance_records_update_attendance_edit
  on public.attendance_records for update to authenticated
  using (
    public.current_user_has_permission('attendance.edit')
    and exists (
      select 1
      from public.service_sessions s
      where s.id = attendance_records.service_session_id
        and s.attendance_status in ('draft', 'submitted')
    )
  )
  with check (
    public.current_user_has_permission('attendance.edit')
    and exists (
      select 1
      from public.service_sessions s
      where s.id = attendance_records.service_session_id
        and s.attendance_status in ('draft', 'submitted')
    )
  );

create policy attendance_records_delete_attendance_edit
  on public.attendance_records for delete to authenticated
  using (
    public.current_user_has_permission('attendance.edit')
    and exists (
      select 1
      from public.service_sessions s
      where s.id = attendance_records.service_session_id
        and s.attendance_status in ('draft', 'submitted')
    )
  );

-- ---------------------------------------------------------------------------
-- Batch recording / approved spreadsheet import RPC
-- Creates one batch and inserts all new person entries atomically. People
-- already on the register are skipped and reported in skipped_count. If no
-- new entries are added the whole call rolls back (no empty batch remains).
-- SECURITY INVOKER: RLS policies above still apply to every statement.
-- ---------------------------------------------------------------------------
create or replace function public.record_attendance_batch(
  p_service_session_id uuid,
  p_person_ids uuid[],
  p_attendance_status text,
  p_batch_name text,
  p_entry_method text
)
returns table (batch_id uuid, inserted_count integer, skipped_count integer)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_status text;
  v_batch_id uuid;
  v_requested integer;
  v_inserted integer;
  v_batch_name text;
begin
  if not public.current_user_has_permission('attendance.record') then
    raise exception 'You do not have permission to record attendance.';
  end if;

  if p_attendance_status not in ('present', 'absent', 'excused') then
    raise exception 'Invalid attendance status.';
  end if;
  if p_entry_method not in ('batch', 'import') then
    raise exception 'Invalid batch entry method.';
  end if;

  v_batch_name := btrim(coalesce(p_batch_name, ''));
  if v_batch_name = '' then
    raise exception 'Enter a batch name.';
  end if;

  select s.attendance_status into v_status
  from public.service_sessions s
  where s.id = p_service_session_id;

  if v_status is null then
    raise exception 'The service session could not be found.';
  end if;
  if v_status not in ('draft', 'submitted') then
    raise exception 'This attendance register is locked because the session is complete or cancelled.';
  end if;

  if p_person_ids is null or cardinality(p_person_ids) = 0 then
    raise exception 'Select at least one person.';
  end if;
  if exists (select 1 from unnest(p_person_ids) as pid where pid is null) then
    raise exception 'Select valid people.';
  end if;

  select count(distinct pid)::integer into v_requested
  from unnest(p_person_ids) as pid;

  insert into public.attendance_batches (service_session_id, batch_name)
  values (p_service_session_id, v_batch_name)
  returning id into v_batch_id;

  insert into public.attendance_records (
    service_session_id, person_id, attendance_status, entry_method, batch_id
  )
  select
    p_service_session_id, selected.pid, p_attendance_status, p_entry_method, v_batch_id
  from (select distinct pid from unnest(p_person_ids) as pid) as selected
  on conflict (service_session_id, person_id) do nothing;

  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    raise exception 'No new attendance records were added. Everyone selected is already on this register.';
  end if;

  return query select v_batch_id, v_inserted, (v_requested - v_inserted);
end;
$$;

revoke all on function public.record_attendance_batch(uuid, uuid[], text, text, text) from public, anon;
grant execute on function public.record_attendance_batch(uuid, uuid[], text, text, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Reporting RPCs (SECURITY INVOKER; RLS on underlying tables applies)
-- All verified figures count only registers with attendance_status = 'complete'.
-- "attendance_entries" counts present attendance records (attendance instances);
-- "unique_attendees" counts distinct people present. Absence totals are only
-- reported from complete registers.
-- ---------------------------------------------------------------------------

-- Per-session summary list used by the dashboard, sessions list, reports and
-- register selector.
create or replace function public.get_attendance_session_summaries(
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
  batch_count integer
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
      where ab.service_session_id = s.id) as batch_count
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

-- Aggregate verified figures for dashboard and reports. A first-time attendee
-- is a person in the filtered verified present set whose earliest present
-- attendance across all verified (complete) registers is one of those filtered
-- sessions. Returning attendees are the remaining unique attendees.
create or replace function public.get_attendance_overview(
  p_date_from date default null,
  p_date_to date default null,
  p_service_type_id uuid default null
)
returns table (
  verified_sessions integer,
  pending_sessions integer,
  cancelled_sessions integer,
  verified_entries integer,
  unique_attendees integer,
  first_time_attendees integer,
  returning_attendees integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with filtered_sessions as (
    select s.id, s.service_date, s.service_type_id, s.attendance_status
    from public.service_sessions s
    where (p_date_from is null or s.service_date >= p_date_from)
      and (p_date_to is null or s.service_date <= p_date_to)
      and (p_service_type_id is null or s.service_type_id = p_service_type_id)
  ),
  verified as (
    select fs.id
    from filtered_sessions fs
    where fs.attendance_status = 'complete'
  ),
  present_records as (
    select ar.person_id, v.id as session_id
    from public.attendance_records ar
    join verified v on v.id = ar.service_session_id
    where ar.attendance_status = 'present'
  ),
  filtered_people as (
    select distinct pr.person_id
    from present_records pr
  ),
  first_sessions as (
    select distinct on (ar.person_id)
      ar.person_id,
      s.id as session_id
    from public.attendance_records ar
    join public.service_sessions s on s.id = ar.service_session_id
    where ar.attendance_status = 'present'
      and s.attendance_status = 'complete'
    order by ar.person_id, s.service_date asc, s.start_time asc nulls first,
      s.created_at asc, ar.created_at asc
  ),
  first_time as (
    select fp.person_id
    from filtered_people fp
    join first_sessions fs on fs.person_id = fp.person_id
    join verified v on v.id = fs.session_id
  )
  select
    (select count(*)::integer from verified) as verified_sessions,
    (select count(*)::integer from filtered_sessions fs
      where fs.attendance_status in ('draft', 'submitted')) as pending_sessions,
    (select count(*)::integer from filtered_sessions fs
      where fs.attendance_status = 'cancelled') as cancelled_sessions,
    (select count(*)::integer from present_records) as verified_entries,
    (select count(*)::integer from filtered_people) as unique_attendees,
    (select count(*)::integer from first_time) as first_time_attendees,
    (select (count(*) - (select count(*) from first_time))::integer
      from filtered_people) as returning_attendees;
$$;

revoke all on function public.get_attendance_overview(date, date, uuid) from public, anon;
grant execute on function public.get_attendance_overview(date, date, uuid) to authenticated;

-- Monthly and per-service-type verified breakdown with both attendance
-- instances (entries) and unique attendees.
create or replace function public.get_attendance_breakdown(
  p_date_from date default null,
  p_date_to date default null,
  p_service_type_id uuid default null
)
returns table (
  breakdown_type text,
  breakdown_key text,
  breakdown_label text,
  session_count integer,
  attendance_entries integer,
  unique_attendees integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    b.breakdown_type,
    b.breakdown_key,
    b.breakdown_label,
    b.session_count,
    b.attendance_entries,
    b.unique_attendees
  from (
    select
      'month'::text as breakdown_type,
      to_char(s.service_date, 'YYYY-MM') as breakdown_key,
      to_char(s.service_date, 'YYYY-MM') as breakdown_label,
      count(distinct s.id)::integer as session_count,
      count(ar.id)::integer as attendance_entries,
      count(distinct ar.person_id)::integer as unique_attendees
    from public.service_sessions s
    join public.attendance_records ar
      on ar.service_session_id = s.id and ar.attendance_status = 'present'
    where s.attendance_status = 'complete'
      and (p_date_from is null or s.service_date >= p_date_from)
      and (p_date_to is null or s.service_date <= p_date_to)
      and (p_service_type_id is null or s.service_type_id = p_service_type_id)
    group by to_char(s.service_date, 'YYYY-MM')

    union all

    select
      'service_type'::text as breakdown_type,
      st.id::text as breakdown_key,
      st.name as breakdown_label,
      count(distinct s.id)::integer as session_count,
      count(ar.id)::integer as attendance_entries,
      count(distinct ar.person_id)::integer as unique_attendees
    from public.service_sessions s
    join public.service_types st on st.id = s.service_type_id
    join public.attendance_records ar
      on ar.service_session_id = s.id and ar.attendance_status = 'present'
    where s.attendance_status = 'complete'
      and (p_date_from is null or s.service_date >= p_date_from)
      and (p_date_to is null or s.service_date <= p_date_to)
      and (p_service_type_id is null or s.service_type_id = p_service_type_id)
    group by st.id, st.name
  ) as b
  order by b.breakdown_type, b.breakdown_label;
$$;

revoke all on function public.get_attendance_breakdown(date, date, uuid) from public, anon;
grant execute on function public.get_attendance_breakdown(date, date, uuid) to authenticated;
