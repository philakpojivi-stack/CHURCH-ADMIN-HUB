-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0024: Discipleship Schools
--
-- Restructures Loveworld Foundation School into Discipleship Schools with
-- three sub-categories:
--   * New Members School
--   * Foundation School
--   * School of Discipleship
--
-- Every class cohort now belongs to one sub-category. Existing classes and
-- enrolments are preserved and backfilled into Foundation School.
-- Cell Ministry member progress tracks completion for all three schools
-- (new_members_school_status, foundation_school_status and
-- discipleship_class_status) and stays in sync with enrolment, completion,
-- graduation and manual updates.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Sub-category on class cohorts (defaults existing data to Foundation
--    School)
-- ---------------------------------------------------------------------------
alter table public.foundation_school_classes
  add column school_type text not null default 'foundation_school';

alter table public.foundation_school_classes
  add constraint fs_classes_school_type_check check (
    school_type in (
      'new_members_school',
      'foundation_school',
      'school_of_discipleship'
    )
  );

create index fs_classes_school_type_idx
  on public.foundation_school_classes (school_type);

-- ---------------------------------------------------------------------------
-- 2. Track completion of New Members School alongside Foundation School
--    (foundation_school_status) and School of Discipleship
--    (discipleship_class_status)
-- ---------------------------------------------------------------------------
alter table public.cell_member_progress
  add column new_members_school_status text not null default 'not_started';

alter table public.cell_member_progress
  add constraint cell_member_progress_nms_check check (
    new_members_school_status in ('not_started', 'in_progress', 'completed')
  );

-- ---------------------------------------------------------------------------
-- 3. Progress derivation helpers
-- ---------------------------------------------------------------------------
create or replace function public.derive_school_status_for_person(
  p_person_id uuid,
  p_school_type text
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_person_id is null or p_school_type is null then 'not_started'
    when exists (
      select 1
      from public.foundation_school_graduates g
      join public.foundation_school_students s on s.id = g.student_id
      join public.foundation_school_classes c on c.id = s.class_id
      where s.person_id = p_person_id
        and c.school_type = p_school_type
        and g.graduation_status = 'graduated'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_completions fc
      join public.foundation_school_students s on s.id = fc.student_id
      join public.foundation_school_classes c on c.id = s.class_id
      where s.person_id = p_person_id
        and c.school_type = p_school_type
        and fc.verification_status = 'verified'
        and fc.completion_status = 'completed'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_students s
      join public.foundation_school_classes c on c.id = s.class_id
      where s.person_id = p_person_id
        and c.school_type = p_school_type
        and s.student_status = 'completed'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_students s
      join public.foundation_school_classes c on c.id = s.class_id
      where s.person_id = p_person_id
        and c.school_type = p_school_type
        and s.student_status in ('enrolled', 'active', 'deferred')
    ) then 'in_progress'
    else 'not_started'
  end;
$$;

create or replace function public.initial_school_status_for_person(
  p_person_id uuid,
  p_school_type text
)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.derive_school_status_for_person(p_person_id, p_school_type);
$$;

-- Legacy helper kept for compatibility: Foundation School only.
create or replace function public.initial_fs_status_for_person(p_person_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.derive_school_status_for_person(p_person_id, 'foundation_school');
$$;

create or replace function public.initial_baptism_status_for_person(p_person_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_person_id is null then 'not_baptised'
    when exists (
      select 1
      from public.baptism_candidates bc
      where bc.person_id = p_person_id
        and bc.administrative_status = 'baptised'
    ) then 'baptised'
    when exists (
      select 1
      from public.baptism_candidates bc
      where bc.person_id = p_person_id
        and bc.administrative_status in ('registered', 'scheduled')
    ) then 'in_progress'
    else 'not_baptised'
  end;
$$;

-- Refresh one school column for every Cell Ministry member linked to a person.
create or replace function public.refresh_cell_member_school_progress(
  p_person_id uuid,
  p_school_type text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if p_person_id is null or p_school_type is null then
    return;
  end if;

  v_status := public.derive_school_status_for_person(p_person_id, p_school_type);

  update public.cell_member_progress p
  set
    new_members_school_status = case
      when p_school_type = 'new_members_school' then v_status
      else p.new_members_school_status
    end,
    foundation_school_status = case
      when p_school_type = 'foundation_school' then v_status
      else p.foundation_school_status
    end,
    discipleship_class_status = case
      when p_school_type = 'school_of_discipleship' then v_status
      else p.discipleship_class_status
    end,
    updated_by = coalesce(public.current_app_user_id(), p.updated_by)
  from public.cell_members m
  where m.id = p.member_id
    and m.person_id = p_person_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Every new cell member starts with progress for all three schools
-- ---------------------------------------------------------------------------
create or replace function public.create_cell_member_progress()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cell_member_progress (
    member_id,
    cell_id,
    updated_by,
    new_members_school_status,
    foundation_school_status,
    discipleship_class_status,
    baptism_status
  )
  values (
    new.id,
    new.cell_id,
    coalesce(new.added_by, public.current_app_user_id()),
    public.initial_school_status_for_person(new.person_id, 'new_members_school'),
    public.initial_school_status_for_person(new.person_id, 'foundation_school'),
    public.initial_school_status_for_person(new.person_id, 'school_of_discipleship'),
    public.initial_baptism_status_for_person(new.person_id)
  )
  on conflict (member_id) do nothing;
  return new;
end;
$$;

-- Backfill the New Members School status for existing members.
update public.cell_member_progress p
set new_members_school_status = public.derive_school_status_for_person(
  m.person_id,
  'new_members_school'
)
from public.cell_members m
where m.id = p.member_id
  and m.person_id is not null;

-- Existing foundation_school_status and discipleship_class_status values are
-- preserved: they already reflect Foundation School and the former
-- Discipleship Class (now School of Discipleship) records.

-- ---------------------------------------------------------------------------
-- 5. Sync triggers now update the column matching the class sub-category
-- ---------------------------------------------------------------------------
create or replace function public.sync_member_progress_from_fs_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school text;
  v_old_school text;
begin
  select c.school_type into v_school
  from public.foundation_school_students s
  join public.foundation_school_classes c on c.id = s.class_id
  where s.id = new.id;

  if v_school is not null then
    perform public.refresh_cell_member_school_progress(new.person_id, v_school);
  end if;

  if tg_op = 'UPDATE'
    and (
      old.person_id is distinct from new.person_id
      or old.class_id is distinct from new.class_id
    )
  then
    select c.school_type into v_old_school
    from public.foundation_school_classes c
    where c.id = old.class_id;

    if v_old_school is not null
      and (
        old.person_id is distinct from new.person_id
        or v_old_school is distinct from v_school
      )
    then
      perform public.refresh_cell_member_school_progress(
        old.person_id,
        v_old_school
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists foundation_school_students_sync_member_progress
  on public.foundation_school_students;
create trigger foundation_school_students_sync_member_progress
  after insert or update of student_status, class_id, person_id
  on public.foundation_school_students
  for each row execute function public.sync_member_progress_from_fs_student();

create or replace function public.sync_member_progress_from_fs_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
  v_school text;
begin
  select s.person_id, c.school_type into v_person, v_school
  from public.foundation_school_students s
  join public.foundation_school_classes c on c.id = s.class_id
  where s.id = new.student_id;

  perform public.refresh_cell_member_school_progress(v_person, v_school);
  return new;
end;
$$;

create or replace function public.sync_member_progress_from_fs_graduate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
  v_school text;
begin
  select s.person_id, c.school_type into v_person, v_school
  from public.foundation_school_students s
  join public.foundation_school_classes c on c.id = s.class_id
  where s.id = new.student_id;

  perform public.refresh_cell_member_school_progress(v_person, v_school);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Expose New Members School status in the shared progress RPC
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
  baptism_status text,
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
    coalesce(p.baptism_status, 'not_baptised'),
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

-- ---------------------------------------------------------------------------
-- 7. Function privileges
-- ---------------------------------------------------------------------------
revoke all on function public.derive_school_status_for_person(uuid, text)
  from public, anon, authenticated;
revoke all on function public.initial_school_status_for_person(uuid, text)
  from public, anon, authenticated;
revoke all on function public.initial_fs_status_for_person(uuid)
  from public, anon, authenticated;
revoke all on function public.initial_baptism_status_for_person(uuid)
  from public, anon, authenticated;
revoke all on function public.refresh_cell_member_school_progress(uuid, text)
  from public, anon, authenticated;
revoke all on function public.create_cell_member_progress()
  from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_student()
  from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_completion()
  from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_graduate()
  from public, anon, authenticated;

revoke all on function public.get_cell_ministry_member_progress()
  from public, anon;
grant execute on function public.get_cell_ministry_member_progress()
  to authenticated, service_role;
