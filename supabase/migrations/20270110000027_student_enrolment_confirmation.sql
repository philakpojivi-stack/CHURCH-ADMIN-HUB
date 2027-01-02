-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0027: Student enrolment by Cell Leaders,
-- new non-member students and Discipleship Manager confirmation
--
-- * Cell Leaders can enrol students (their own Cell Ministry members or brand
--   new students who are not church members) but cannot create classes or
--   lessons. Enrolments submitted by Cell Leaders are stored as pending until
--   the Discipleship and Foundation School Manager confirms them.
-- * A new permission `foundation_school.enrol_students` grants enrolment only
--   (not editing, attendance, assessments, completions or class/lesson
--   management) to Cell Leaders. The Discipleship and Foundation School
--   Manager keeps full student management and confirms pending enrolments.
-- * `enrol_new_fs_student` atomically creates the person record and student
--   enrolment for students who are not members of the church.
-- * Classes and lessons remain restricted to the Discipleship and Foundation
--   School Manager (migration 0026).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Enrolment permission
-- ---------------------------------------------------------------------------
insert into public.permissions (permission_key, module, description) values
  (
    'foundation_school.enrol_students',
    'foundation_school',
    'Enrol students in New Members School, Foundation School and School of Discipleship. Cell Leader enrolments require Discipleship and Foundation School Manager confirmation.'
  )
on conflict (permission_key) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p
  on p.permission_key = 'foundation_school.enrol_students'
where r.role_name in (
  'Cell Leader',
  'Discipleship and Foundation School Manager'
)
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Enrolment confirmation fields on students
-- ---------------------------------------------------------------------------
alter table public.foundation_school_students
  add column enrolment_status text not null default 'confirmed',
  add column enrolled_by uuid references public.users(id) on delete set null
    default public.current_app_user_id(),
  add column confirmed_by uuid references public.users(id) on delete set null,
  add column confirmed_at timestamptz;

alter table public.foundation_school_students
  add constraint fs_students_enrolment_status_check check (
    enrolment_status in ('pending', 'confirmed')
  );

alter table public.foundation_school_students
  add constraint fs_students_confirmation_state_check check (
    (enrolment_status = 'pending' and confirmed_by is null and confirmed_at is null)
    or enrolment_status = 'confirmed'
  );

create index fs_students_enrolment_status_idx
  on public.foundation_school_students (enrolment_status);

-- Existing enrolments were entered under the previous workflow and remain
-- confirmed. Record who created them where available.
update public.foundation_school_students
set enrolled_by = created_by
where enrolled_by is null
  and created_by is not null;

-- Cell Leader insertions default to pending; the Discipleship and Foundation
-- School Manager (and administrative roles) are confirmed immediately.
-- Confirmation changes are only allowed for the Discipleship and Foundation
-- School Manager.
create or replace function public.enforce_fs_student_enrolment_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_manager boolean;
begin
  v_is_manager := public.current_user_has_role(
    'Discipleship and Foundation School Manager'
  );

  if tg_op = 'INSERT' then
    new.enrolled_by := coalesce(new.enrolled_by, public.current_app_user_id());

    if public.current_user_has_role('Cell Leader') and not v_is_manager then
      new.enrolment_status := 'pending';
      new.confirmed_by := null;
      new.confirmed_at := null;
    else
      new.enrolment_status := 'confirmed';
      new.confirmed_by := coalesce(
        public.current_app_user_id(),
        new.confirmed_by
      );
      new.confirmed_at := coalesce(new.confirmed_at, now());
    end if;

    return new;
  end if;

  if new.enrolment_status is distinct from old.enrolment_status
    or new.confirmed_by is distinct from old.confirmed_by
    or new.confirmed_at is distinct from old.confirmed_at
  then
    if not (
      v_is_manager
      and public.current_user_has_permission('foundation_school.manage_students')
    ) then
      raise exception 'Only the Discipleship and Foundation School Manager can confirm or change student enrolment confirmation.';
    end if;

    if new.enrolment_status = 'confirmed' then
      new.confirmed_by := coalesce(
        public.current_app_user_id(),
        new.confirmed_by
      );
      new.confirmed_at := now();
    else
      new.confirmed_by := null;
      new.confirmed_at := null;
    end if;
  else
    new.confirmed_by := old.confirmed_by;
    new.confirmed_at := old.confirmed_at;
    new.enrolled_by := old.enrolled_by;
  end if;

  return new;
end;
$$;

drop trigger if exists fs_students_enforce_enrolment_confirmation
  on public.foundation_school_students;
create trigger fs_students_enforce_enrolment_confirmation
  before insert or update on public.foundation_school_students
  for each row execute function public.enforce_fs_student_enrolment_confirmation();

revoke all on function public.enforce_fs_student_enrolment_confirmation()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Student RLS for enrolment and manager confirmation
-- ---------------------------------------------------------------------------
drop policy if exists fs_students_insert on public.foundation_school_students;
create policy fs_students_insert
  on public.foundation_school_students for insert to authenticated
  with check (
    (
      public.current_user_has_permission('foundation_school.manage_students')
      or public.current_user_has_permission('foundation_school.enrol_students')
    )
    and public.current_user_can_register_ministry_person(person_id)
  );

drop policy if exists fs_students_update on public.foundation_school_students;
create policy fs_students_update
  on public.foundation_school_students for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_students')
    and (
      public.current_user_has_role('Discipleship and Foundation School Manager')
      or public.current_user_can_register_ministry_person(person_id)
    )
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    and (
      public.current_user_has_role('Discipleship and Foundation School Manager')
      or public.current_user_can_register_ministry_person(person_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Atomic person + student enrolment for new non-member students
-- ---------------------------------------------------------------------------
create or replace function public.enrol_new_fs_student(
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_class_id uuid,
  p_enrolment_date date,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person_id uuid;
  v_student_id uuid;
  v_first_name text := btrim(coalesce(p_first_name, ''));
  v_last_name text := btrim(coalesce(p_last_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
begin
  if not (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.enrol_students')
  ) then
    raise exception 'You do not have permission to enrol students.';
  end if;

  if v_first_name = '' or v_last_name = '' then
    raise exception 'First name and last name are required.';
  end if;

  if p_class_id is null or not exists (
    select 1 from public.foundation_school_classes c where c.id = p_class_id
  ) then
    raise exception 'Select a valid class cohort.';
  end if;

  insert into public.persons (
    first_name,
    last_name,
    phone,
    email,
    notes,
    created_by
  )
  values (
    v_first_name,
    v_last_name,
    v_phone,
    v_email,
    'Registered as a Discipleship Schools student.',
    public.current_app_user_id()
  )
  returning id into v_person_id;

  insert into public.foundation_school_students (
    person_id,
    class_id,
    enrolment_date,
    notes,
    created_by
  )
  values (
    v_person_id,
    p_class_id,
    coalesce(p_enrolment_date, current_date),
    v_notes,
    public.current_app_user_id()
  )
  returning id into v_student_id;

  return v_student_id;
exception
  when unique_violation then
    raise exception 'This student is already enrolled in the selected class cohort.';
end;
$$;

revoke all on function public.enrol_new_fs_student(
  text, text, text, text, uuid, date, text
) from public, anon;
grant execute on function public.enrol_new_fs_student(
  text, text, text, text, uuid, date, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Pending enrolments do not count as school progress until confirmed
-- ---------------------------------------------------------------------------
create or replace function public.initial_fs_status_for_person(p_person_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_person_id is null then 'not_started'
    when exists (
      select 1
      from public.foundation_school_graduates g
      join public.foundation_school_students s on s.id = g.student_id
      where s.person_id = p_person_id
        and g.graduation_status = 'graduated'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_completions fc
      join public.foundation_school_students s on s.id = fc.student_id
      where s.person_id = p_person_id
        and fc.verification_status = 'verified'
        and fc.completion_status = 'completed'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_students s
      where s.person_id = p_person_id
        and s.enrolment_status = 'confirmed'
        and s.student_status = 'completed'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_students s
      where s.person_id = p_person_id
        and s.enrolment_status = 'confirmed'
        and s.student_status in ('enrolled', 'active', 'deferred')
    ) then 'in_progress'
    else 'not_started'
  end;
$$;

create or replace function public.sync_member_progress_from_fs_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.enrolment_status = 'pending' then
    return new;
  end if;

  update public.cell_member_progress p
  set
    foundation_school_status = case
      when new.student_status = 'completed' then 'completed'
      when new.student_status = 'withdrawn' then 'not_started'
      else 'in_progress'
    end,
    updated_by = coalesce(public.current_app_user_id(), p.updated_by)
  from public.cell_members m
  where m.id = p.member_id
    and m.person_id = new.person_id;
  return new;
end;
$$;

drop trigger if exists foundation_school_students_sync_member_progress
  on public.foundation_school_students;
create trigger foundation_school_students_sync_member_progress
  after insert or update of student_status, enrolment_status
  on public.foundation_school_students
  for each row execute function public.sync_member_progress_from_fs_student();

-- Automatic completion only applies to confirmed enrolments.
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
  v_enrolment_status text;
  v_total_lessons integer := 0;
  v_completed_lessons integer := 0;
  v_present_lessons integer := 0;
begin
  select s.class_id, s.student_status, s.enrolment_status
    into v_class_id, v_student_status, v_enrolment_status
  from public.foundation_school_students s
  where s.id = p_student_id;

  if v_class_id is null
    or v_enrolment_status <> 'confirmed'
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

revoke all on function public.initial_fs_status_for_person(uuid)
  from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_student()
  from public, anon, authenticated;
revoke all on function public.evaluate_fs_student_auto_completion(uuid)
  from public, anon, authenticated;
