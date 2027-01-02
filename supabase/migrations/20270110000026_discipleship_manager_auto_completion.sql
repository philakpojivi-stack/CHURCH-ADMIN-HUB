-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0026: Discipleship Schools manager
-- ownership, view-only Cell Leader tracker, automatic completion and overall
-- member progress
--
-- * Only the Discipleship and Foundation School Manager can create or edit
--   Discipleship School classes and lessons. Cell Leaders are view-only
--   trackers in Discipleship Schools (they keep access to Cell Ministry and
--   Baptism, and track member progress automatically from school records).
-- * Every enrolled student is automatically marked complete for a class once
--   all non-cancelled lessons in that class are completed and the student is
--   marked present for each of them. The generated completion record stays
--   pending verification for Super Administrator approval.
-- * Cell Ministry progress now carries an overall Discipleship Schools
--   status (`not_started`, `in_progress`, `completed`) that updates
--   automatically as each school status changes. Newly registered members
--   start at `not_started` so their progress is tracked before they enrol.
-- * Super Administrators keep full read access to every record and can
--   review each enrolled member from the Discipleship Schools backend.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Role helper and Discipleship Schools permission ownership
-- ---------------------------------------------------------------------------
create or replace function public.current_user_has_role(p_role_name text)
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
    join public.roles r on r.id = ur.role_id
    where u.auth_user_id = (select auth.uid())
      and u.account_status = 'active'
      and r.role_name = p_role_name
  );
$$;

revoke all on function public.current_user_has_role(text) from public, anon;
grant execute on function public.current_user_has_role(text)
  to authenticated, service_role;

-- New class / new lesson management belongs only to the Discipleship and
-- Foundation School Manager.
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and p.permission_key = 'foundation_school.manage_classes'
  and r.role_name <> 'Discipleship and Foundation School Manager';

-- Cell Leaders are view-only trackers for Discipleship Schools. They keep
-- foundation_school.view and can still view their cell members' progress.
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and r.role_name = 'Cell Leader'
  and p.permission_key in (
    'foundation_school.manage_students',
    'foundation_school.record_attendance',
    'cells.manage_progress'
  );

-- Guarantee the Discipleship and Foundation School Manager holds the full
-- Discipleship Schools operational set.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'foundation_school.view',
  'foundation_school.manage_students',
  'foundation_school.manage_classes',
  'foundation_school.record_attendance',
  'foundation_school.verify_completion'
)
where r.role_name = 'Discipleship and Foundation School Manager'
on conflict (role_id, permission_id) do nothing;

-- Make sure Cell Leaders keep read access for their view-only tracker.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key = 'foundation_school.view'
where r.role_name = 'Cell Leader'
on conflict (role_id, permission_id) do nothing;

-- Only the Discipleship and Foundation School Manager role may insert or
-- update classes and lessons, even if another role is later granted the
-- manage_classes permission.
drop policy if exists fs_classes_insert on public.foundation_school_classes;
create policy fs_classes_insert
  on public.foundation_school_classes for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  );

drop policy if exists fs_classes_update on public.foundation_school_classes;
create policy fs_classes_update
  on public.foundation_school_classes for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  );

drop policy if exists fs_lessons_insert on public.foundation_school_lessons;
create policy fs_lessons_insert
  on public.foundation_school_lessons for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  );

drop policy if exists fs_lessons_update on public.foundation_school_lessons;
create policy fs_lessons_update
  on public.foundation_school_lessons for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_classes')
    and public.current_user_has_role('Discipleship and Foundation School Manager')
  );

-- ---------------------------------------------------------------------------
-- 2. Overall Discipleship Schools progress for every Cell Ministry member
-- ---------------------------------------------------------------------------
alter table public.cell_member_progress
  add column discipleship_schools_status text not null default 'not_started',
  add column discipleship_completed_at timestamptz;

alter table public.cell_member_progress
  add constraint cell_member_progress_overall_check check (
    discipleship_schools_status in ('not_started', 'in_progress', 'completed')
  );

create or replace function public.set_discipleship_schools_overall_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.discipleship_schools_status := case
    when new.new_members_school_status = 'completed'
      and new.foundation_school_status = 'completed'
      and new.discipleship_class_status = 'completed'
      then 'completed'
    when new.new_members_school_status <> 'not_started'
      or new.foundation_school_status <> 'not_started'
      or new.discipleship_class_status <> 'not_started'
      then 'in_progress'
    else 'not_started'
  end;

  if new.discipleship_schools_status = 'completed' then
    if tg_op = 'INSERT' then
      new.discipleship_completed_at := coalesce(new.discipleship_completed_at, now());
    elsif old.discipleship_schools_status is distinct from 'completed' then
      new.discipleship_completed_at := coalesce(new.discipleship_completed_at, now());
    else
      new.discipleship_completed_at := coalesce(
        new.discipleship_completed_at,
        old.discipleship_completed_at,
        now()
      );
    end if;
  else
    new.discipleship_completed_at := null;
  end if;

  return new;
end;
$$;

drop trigger if exists cell_member_progress_set_overall_status
  on public.cell_member_progress;
create trigger cell_member_progress_set_overall_status
  before insert or update
  on public.cell_member_progress
  for each row execute function public.set_discipleship_schools_overall_status();

-- Backfill overall status for existing members. Newly registered members with
-- no school records stay at 'not_started' so their progress is visible.
update public.cell_member_progress
set
  discipleship_schools_status = case
    when new_members_school_status = 'completed'
      and foundation_school_status = 'completed'
      and discipleship_class_status = 'completed'
      then 'completed'
    when new_members_school_status <> 'not_started'
      or foundation_school_status <> 'not_started'
      or discipleship_class_status <> 'not_started'
      then 'in_progress'
    else 'not_started'
  end,
  discipleship_completed_at = case
    when new_members_school_status = 'completed'
      and foundation_school_status = 'completed'
      and discipleship_class_status = 'completed'
      then coalesce(updated_at, created_at, now())
    else null
  end;

revoke all on function public.set_discipleship_schools_overall_status()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Automatic student completion once every class lesson is completed and
--    attended present
-- ---------------------------------------------------------------------------
create or replace function public.evaluate_fs_student_auto_completion(
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class_id uuid;
  v_student_status text;
  v_total_lessons integer := 0;
  v_completed_lessons integer := 0;
  v_present_lessons integer := 0;
begin
  select s.class_id, s.student_status
    into v_class_id, v_student_status
  from public.foundation_school_students s
  where s.id = p_student_id;

  if v_class_id is null
    or v_student_status not in ('enrolled', 'active')
  then
    return false;
  end if;

  select
    count(*),
    count(*) filter (where l.lesson_status = 'completed'),
    count(*) filter (
      where l.lesson_status = 'completed'
        and exists (
          select 1
          from public.foundation_school_attendance a
          where a.student_id = p_student_id
            and a.lesson_id = l.id
            and a.attendance_status = 'present'
        )
    )
  into v_total_lessons, v_completed_lessons, v_present_lessons
  from public.foundation_school_lessons l
  where l.class_id = v_class_id
    and l.lesson_status <> 'cancelled';

  if v_total_lessons = 0
    or v_completed_lessons <> v_total_lessons
    or v_present_lessons <> v_total_lessons
  then
    return false;
  end if;

  update public.foundation_school_students
  set
    student_status = 'completed',
    completion_status = 'completed'
  where id = p_student_id
    and (
      student_status <> 'completed'
      or completion_status <> 'completed'
    );

  insert into public.foundation_school_completions (
    student_id,
    completion_date,
    completion_status,
    verification_status,
    remarks
  )
  values (
    p_student_id,
    current_date,
    'completed',
    'pending',
    'Automatically marked complete: all class lessons completed and attended.'
  )
  on conflict (student_id) do update
  set
    completion_status = 'completed',
    completion_date = case
      when public.foundation_school_completions.completion_status = 'completed'
        then public.foundation_school_completions.completion_date
      else current_date
    end,
    remarks = case
      when public.foundation_school_completions.remarks is null
        or btrim(public.foundation_school_completions.remarks) = ''
        then excluded.remarks
      else public.foundation_school_completions.remarks
    end
  where public.foundation_school_completions.completion_status <> 'completed';

  return true;
end;
$$;

create or replace function public.trigger_fs_auto_completion_on_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.evaluate_fs_student_auto_completion(old.student_id);
    return old;
  end if;

  perform public.evaluate_fs_student_auto_completion(new.student_id);
  if tg_op = 'UPDATE'
    and old.student_id is distinct from new.student_id
  then
    perform public.evaluate_fs_student_auto_completion(old.student_id);
  end if;
  return new;
end;
$$;

create or replace function public.trigger_fs_auto_completion_on_lesson()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new_class uuid;
  v_old_class uuid;
  r record;
begin
  if tg_op <> 'DELETE' then
    v_new_class := new.class_id;
  end if;
  if tg_op <> 'INSERT' then
    v_old_class := old.class_id;
  end if;

  if v_new_class is not null then
    for r in
      select s.id
      from public.foundation_school_students s
      where s.class_id = v_new_class
    loop
      perform public.evaluate_fs_student_auto_completion(r.id);
    end loop;
  end if;

  if v_old_class is not null and v_old_class is distinct from v_new_class then
    for r in
      select s.id
      from public.foundation_school_students s
      where s.class_id = v_old_class
    loop
      perform public.evaluate_fs_student_auto_completion(r.id);
    end loop;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists foundation_school_attendance_auto_complete
  on public.foundation_school_attendance;
create trigger foundation_school_attendance_auto_complete
  after insert or update or delete on public.foundation_school_attendance
  for each row execute function public.trigger_fs_auto_completion_on_attendance();

drop trigger if exists foundation_school_lessons_auto_complete
  on public.foundation_school_lessons;
create trigger foundation_school_lessons_auto_complete
  after insert or update or delete on public.foundation_school_lessons
  for each row execute function public.trigger_fs_auto_completion_on_lesson();

revoke all on function public.evaluate_fs_student_auto_completion(uuid)
  from public, anon, authenticated;
revoke all on function public.trigger_fs_auto_completion_on_attendance()
  from public, anon, authenticated;
revoke all on function public.trigger_fs_auto_completion_on_lesson()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Expose overall progress and registration date in the shared RPC
-- ---------------------------------------------------------------------------
drop function if exists public.get_cell_ministry_member_progress();

create function public.get_cell_ministry_member_progress()
returns table (
  member_id uuid,
  cell_id uuid,
  cell_name text,
  person_id uuid,
  full_name text,
  phone text,
  email text,
  new_members_school_status text,
  foundation_school_status text,
  discipleship_class_status text,
  discipleship_schools_status text,
  baptism_status text,
  discipleship_completed_at timestamptz,
  member_since timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id,
    m.cell_id,
    c.name,
    m.person_id,
    m.full_name,
    m.phone,
    m.email,
    coalesce(p.new_members_school_status, 'not_started'),
    coalesce(p.foundation_school_status, 'not_started'),
    coalesce(p.discipleship_class_status, 'not_started'),
    coalesce(p.discipleship_schools_status, 'not_started'),
    coalesce(p.baptism_status, 'not_baptised'),
    p.discipleship_completed_at,
    m.created_at,
    coalesce(p.updated_at, m.updated_at)
  from public.cell_members m
  join public.cells c on c.id = m.cell_id
  left join public.cell_member_progress p on p.member_id = m.id
  where public.current_user_can_view_cell(m.cell_id)
     or public.current_user_has_permission('cells.view_all')
     or (
       (
         public.current_user_has_permission('baptism.view')
         or public.current_user_has_permission('foundation_school.view')
       )
       and not public.current_user_has_permission('cells.view')
     )
  order by c.name, m.full_name;
$$;

revoke all on function public.get_cell_ministry_member_progress()
  from public, anon;
grant execute on function public.get_cell_ministry_member_progress()
  to authenticated, service_role;
