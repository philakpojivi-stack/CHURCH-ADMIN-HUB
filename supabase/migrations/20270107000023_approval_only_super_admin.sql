-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0023: Approval-only Super Administrator
-- and member registration for Cell Leaders / Discipleship & Foundation
-- School Manager
--
-- * Super Administrators see every Baptism and Foundation School record and
--   approve/verify them, but do not register candidates, enrol students,
--   create classes/sessions, record attendance or submit completion entries.
-- * Cell Leaders and the Discipleship and Foundation School Manager can
--   register their Cell Ministry members for Baptism candidates and
--   Foundation School enrolment, manage sessions/classes, and record
--   attendance. Cell Leaders are limited to their own cell members; the
--   manager covers every cell member.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Remove registration and operational entry permissions from the Super
--    Administrator. Approval rights (baptism.verify and
--    foundation_school.verify_completion) remain in place.
-- ---------------------------------------------------------------------------
delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and r.role_name = 'Super Administrator'
  and p.permission_key in (
    'baptism.manage',
    'baptism.complete',
    'foundation_school.manage_students',
    'foundation_school.manage_classes',
    'foundation_school.record_attendance'
  );

-- ---------------------------------------------------------------------------
-- 2. Guarantee Cell Leaders and the Discipleship and Foundation School
--    Manager can register/manage their members for Baptism and Foundation
--    School. Cell Leaders remain scoped to their own cell through Cell
--    Ministry RLS; the manager sees all cell members.
-- ---------------------------------------------------------------------------
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.permission_key in (
  'baptism.view',
  'baptism.manage',
  'foundation_school.view',
  'foundation_school.manage_students',
  'foundation_school.manage_classes',
  'foundation_school.record_attendance'
)
where r.role_name in (
  'Cell Leader',
  'Discipleship and Foundation School Manager'
)
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Scope Baptism / Foundation School registration to linked Cell Ministry
--    members for roles without people.view. Administrators with people.view
--    keep the central-register picker; Cell Leaders can only register their
--    own cell members and the Discipleship and Foundation School Manager can
--    register any cell member (cells.view_all).
-- ---------------------------------------------------------------------------
create or replace function public.current_user_can_register_ministry_person(
  p_person_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_person_id is not null
    and (
      public.current_user_has_permission('people.view')
      or exists (
        select 1
        from public.cell_members m
        where m.person_id = p_person_id
          and public.current_user_can_view_cell(m.cell_id)
      )
    );
$$;

revoke all on function public.current_user_can_register_ministry_person(uuid)
  from public, anon;
grant execute on function public.current_user_can_register_ministry_person(uuid)
  to authenticated, service_role;

-- Baptism candidates
drop policy if exists baptism_candidates_insert on public.baptism_candidates;
create policy baptism_candidates_insert
  on public.baptism_candidates for insert to authenticated
  with check (
    public.current_user_has_permission('baptism.manage')
    and public.current_user_can_register_ministry_person(person_id)
  );

drop policy if exists baptism_candidates_update on public.baptism_candidates;
create policy baptism_candidates_update
  on public.baptism_candidates for update to authenticated
  using (
    public.current_user_has_permission('baptism.manage')
    and public.current_user_can_register_ministry_person(person_id)
  )
  with check (
    public.current_user_has_permission('baptism.manage')
    and public.current_user_can_register_ministry_person(person_id)
  );

-- Baptism session registrations: inserting/editing a registration as a
-- registrar requires the candidate's person to be in scope. Verifiers can
-- still confirm/decline any registration.
drop policy if exists baptism_registrations_insert on public.baptism_registrations;
create policy baptism_registrations_insert
  on public.baptism_registrations for insert to authenticated
  with check (
    public.current_user_has_permission('baptism.manage')
    and exists (
      select 1
      from public.baptism_candidates c
      where c.id = baptism_registrations.candidate_id
        and public.current_user_can_register_ministry_person(c.person_id)
    )
  );

drop policy if exists baptism_registrations_update on public.baptism_registrations;
create policy baptism_registrations_update
  on public.baptism_registrations for update to authenticated
  using (
    (
      public.current_user_has_permission('baptism.manage')
      and exists (
        select 1
        from public.baptism_candidates c
        where c.id = baptism_registrations.candidate_id
          and public.current_user_can_register_ministry_person(c.person_id)
      )
    )
    or public.current_user_has_permission('baptism.verify')
  )
  with check (
    (
      public.current_user_has_permission('baptism.manage')
      and exists (
        select 1
        from public.baptism_candidates c
        where c.id = baptism_registrations.candidate_id
          and public.current_user_can_register_ministry_person(c.person_id)
      )
    )
    or public.current_user_has_permission('baptism.verify')
  );

-- Foundation School students
drop policy if exists fs_students_insert on public.foundation_school_students;
create policy fs_students_insert
  on public.foundation_school_students for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    and public.current_user_can_register_ministry_person(person_id)
  );

drop policy if exists fs_students_update on public.foundation_school_students;
create policy fs_students_update
  on public.foundation_school_students for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_students')
    and public.current_user_can_register_ministry_person(person_id)
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    and public.current_user_can_register_ministry_person(person_id)
  );

-- Foundation School completion submission is an operational entry, not an
-- approval step. Submission requires manage_students; verification remains
-- gated by foundation_school.verify_completion in its own policy.
drop policy if exists fs_completions_insert on public.foundation_school_completions;
create policy fs_completions_insert
  on public.foundation_school_completions for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
  );
