-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0010: Loveworld Foundation School
-- Blueprint refs: 3.2 F (tables 23-29), 4.8, 6.5
-- Creates: foundation_school_classes, foundation_school_students,
--          foundation_school_lessons, foundation_school_attendance,
--          foundation_school_assessments, foundation_school_completions,
--          foundation_school_graduates
-- Plus sequence-generated enrolment numbers, verification trigger,
-- audit triggers and RLS policies.
-- ============================================================================

create sequence public.foundation_school_enrolment_seq start 1;

create or replace function public.generate_fs_enrolment_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'FS-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('public.foundation_school_enrolment_seq')::text, 4, '0');
$$;

-- 1. Classes / Cohorts
create table public.foundation_school_classes (
  id uuid primary key default gen_random_uuid(),
  class_name text not null,
  class_level text not null default 'Standard',
  description text,
  facilitator_id uuid references public.users(id) on delete set null,
  start_date date not null default current_date,
  end_date date,
  status text not null default 'planned',
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_classes_name_not_blank check (length(btrim(class_name)) > 0),
  constraint fs_classes_status_check check (
    status in ('planned', 'in_progress', 'completed', 'cancelled')
  ),
  constraint fs_classes_dates_check check (
    end_date is null or end_date >= start_date
  )
);

create index fs_classes_status_idx on public.foundation_school_classes (status);
create index fs_classes_start_date_idx on public.foundation_school_classes (start_date desc);

create trigger fs_classes_set_updated_at
  before update on public.foundation_school_classes
  for each row execute function public.set_updated_at();

-- 2. Students (allows historical enrolments across different cohorts)
create table public.foundation_school_students (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  enrolment_number text not null unique default public.generate_fs_enrolment_number(),
  enrolment_date date not null default current_date,
  class_id uuid not null references public.foundation_school_classes(id) on delete restrict,
  student_status text not null default 'enrolled',
  completion_status text not null default 'in_progress',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_students_person_class_unique unique (person_id, class_id),
  constraint fs_students_status_check check (
    student_status in ('enrolled', 'active', 'deferred', 'withdrawn', 'completed')
  ),
  constraint fs_students_completion_check check (
    completion_status in ('not_started', 'in_progress', 'completed', 'incomplete')
  )
);

create index fs_students_person_idx on public.foundation_school_students (person_id);
create index fs_students_class_idx on public.foundation_school_students (class_id);
create index fs_students_status_idx on public.foundation_school_students (student_status);

create trigger fs_students_set_updated_at
  before update on public.foundation_school_students
  for each row execute function public.set_updated_at();

-- 3. Lessons
create table public.foundation_school_lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.foundation_school_classes(id) on delete restrict,
  lesson_title text not null,
  lesson_date date not null default current_date,
  facilitator_id uuid references public.users(id) on delete set null,
  lesson_status text not null default 'scheduled',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_lessons_title_not_blank check (length(btrim(lesson_title)) > 0),
  constraint fs_lessons_status_check check (
    lesson_status in ('scheduled', 'completed', 'cancelled')
  )
);

create index fs_lessons_class_idx on public.foundation_school_lessons (class_id);
create index fs_lessons_date_idx on public.foundation_school_lessons (lesson_date desc);

create trigger fs_lessons_set_updated_at
  before update on public.foundation_school_lessons
  for each row execute function public.set_updated_at();

-- 4. Lesson Attendance
create table public.foundation_school_attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.foundation_school_students(id) on delete restrict,
  lesson_id uuid not null references public.foundation_school_lessons(id) on delete restrict,
  attendance_status text not null default 'present',
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_attendance_unique unique (student_id, lesson_id),
  constraint fs_attendance_status_check check (
    attendance_status in ('present', 'absent', 'excused')
  )
);

create index fs_attendance_student_idx on public.foundation_school_attendance (student_id);
create index fs_attendance_lesson_idx on public.foundation_school_attendance (lesson_id);

create trigger fs_attendance_set_updated_at
  before update on public.foundation_school_attendance
  for each row execute function public.set_updated_at();

-- 5. Assessments
create table public.foundation_school_assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.foundation_school_students(id) on delete restrict,
  class_id uuid not null references public.foundation_school_classes(id) on delete restrict,
  assessment_name text not null,
  assessment_date date not null default current_date,
  score text,
  remarks text,
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_assessments_name_not_blank check (length(btrim(assessment_name)) > 0)
);

create index fs_assessments_student_idx on public.foundation_school_assessments (student_id);
create index fs_assessments_class_idx on public.foundation_school_assessments (class_id);

create trigger fs_assessments_set_updated_at
  before update on public.foundation_school_assessments
  for each row execute function public.set_updated_at();

-- 6. Completions (verification gated by foundation_school.verify_completion)
create table public.foundation_school_completions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.foundation_school_students(id) on delete restrict,
  completion_date date not null default current_date,
  completion_status text not null default 'completed',
  verification_status text not null default 'pending',
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  remarks text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_completions_status_check check (
    completion_status in ('completed', 'incomplete')
  ),
  constraint fs_completions_verification_check check (
    verification_status in ('pending', 'verified')
  ),
  constraint fs_completions_approved_fields_check check (
    (verification_status = 'verified' and approved_by is not null and approved_at is not null)
    or (verification_status = 'pending' and approved_by is null and approved_at is null)
  )
);

create index fs_completions_verification_idx on public.foundation_school_completions (verification_status);

create trigger fs_completions_set_updated_at
  before update on public.foundation_school_completions
  for each row execute function public.set_updated_at();

-- 7. Graduates
create table public.foundation_school_graduates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null unique references public.foundation_school_students(id) on delete restrict,
  graduation_date date not null default current_date,
  graduation_status text not null default 'graduated',
  certificate_reference text,
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fs_graduates_status_check check (
    graduation_status in ('graduated', 'deferred', 'revoked')
  )
);

create index fs_graduates_date_idx on public.foundation_school_graduates (graduation_date desc);

create trigger fs_graduates_set_updated_at
  before update on public.foundation_school_graduates
  for each row execute function public.set_updated_at();

-- Verification & student status sync triggers
create or replace function public.enforce_fs_completion_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.verification_status = 'verified' then
      if not public.current_user_has_permission('foundation_school.verify_completion') then
        raise exception 'You do not have permission to verify Foundation School completions.';
      end if;
      new.approved_by := public.current_app_user_id();
      new.approved_at := now();
    else
      new.approved_by := null;
      new.approved_at := null;
    end if;
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status then
    if not public.current_user_has_permission('foundation_school.verify_completion') then
      raise exception 'You do not have permission to verify Foundation School completions.';
    end if;
    if new.verification_status = 'verified' then
      new.approved_by := public.current_app_user_id();
      new.approved_at := now();
    else
      new.approved_by := null;
      new.approved_at := null;
    end if;
  else
    new.approved_by := old.approved_by;
    new.approved_at := old.approved_at;
  end if;

  return new;
end;
$$;

create trigger fs_completions_enforce_rules
  before insert or update on public.foundation_school_completions
  for each row execute function public.enforce_fs_completion_rules();

revoke all on function public.enforce_fs_completion_rules() from public, anon, authenticated;

create or replace function public.sync_fs_student_on_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.completion_status = 'completed' and new.verification_status = 'verified' then
    update public.foundation_school_students
    set student_status = 'completed',
        completion_status = 'completed'
    where id = new.student_id;
  end if;
  return new;
end;
$$;

create trigger fs_completions_sync_student
  after insert or update on public.foundation_school_completions
  for each row execute function public.sync_fs_student_on_completion();

revoke all on function public.sync_fs_student_on_completion() from public, anon, authenticated;

-- Audit triggers (module: foundation_school)
create trigger audit_fs_classes_changes
  after insert or update or delete on public.foundation_school_classes
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_students_changes
  after insert or update or delete on public.foundation_school_students
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_lessons_changes
  after insert or update or delete on public.foundation_school_lessons
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_attendance_changes
  after insert or update or delete on public.foundation_school_attendance
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_assessments_changes
  after insert or update or delete on public.foundation_school_assessments
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_completions_changes
  after insert or update or delete on public.foundation_school_completions
  for each row execute function public.audit_trigger_function('foundation_school');

create trigger audit_fs_graduates_changes
  after insert or update or delete on public.foundation_school_graduates
  for each row execute function public.audit_trigger_function('foundation_school');

-- RLS
alter table public.foundation_school_classes enable row level security;
alter table public.foundation_school_students enable row level security;
alter table public.foundation_school_lessons enable row level security;
alter table public.foundation_school_attendance enable row level security;
alter table public.foundation_school_assessments enable row level security;
alter table public.foundation_school_completions enable row level security;
alter table public.foundation_school_graduates enable row level security;

revoke all on public.foundation_school_classes,
  public.foundation_school_students,
  public.foundation_school_lessons,
  public.foundation_school_attendance,
  public.foundation_school_assessments,
  public.foundation_school_completions,
  public.foundation_school_graduates from anon;

grant select, insert, update on public.foundation_school_classes,
  public.foundation_school_students,
  public.foundation_school_lessons,
  public.foundation_school_attendance,
  public.foundation_school_assessments,
  public.foundation_school_completions,
  public.foundation_school_graduates to authenticated;

revoke delete on public.foundation_school_classes,
  public.foundation_school_students,
  public.foundation_school_lessons,
  public.foundation_school_attendance,
  public.foundation_school_assessments,
  public.foundation_school_completions,
  public.foundation_school_graduates from authenticated;

-- Select policies
create policy fs_classes_select on public.foundation_school_classes for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_students_select on public.foundation_school_students for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_lessons_select on public.foundation_school_lessons for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_attendance_select on public.foundation_school_attendance for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_assessments_select on public.foundation_school_assessments for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_completions_select on public.foundation_school_completions for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));
create policy fs_graduates_select on public.foundation_school_graduates for select to authenticated
  using (public.current_user_has_permission('foundation_school.view'));

-- Insert/Update policies
create policy fs_classes_insert on public.foundation_school_classes for insert to authenticated
  with check (public.current_user_has_permission('foundation_school.manage_classes'));
create policy fs_classes_update on public.foundation_school_classes for update to authenticated
  using (public.current_user_has_permission('foundation_school.manage_classes'))
  with check (public.current_user_has_permission('foundation_school.manage_classes'));

create policy fs_lessons_insert on public.foundation_school_lessons for insert to authenticated
  with check (public.current_user_has_permission('foundation_school.manage_classes'));
create policy fs_lessons_update on public.foundation_school_lessons for update to authenticated
  using (public.current_user_has_permission('foundation_school.manage_classes'))
  with check (public.current_user_has_permission('foundation_school.manage_classes'));

create policy fs_students_insert on public.foundation_school_students for insert to authenticated
  with check (public.current_user_has_permission('foundation_school.manage_students'));
create policy fs_students_update on public.foundation_school_students for update to authenticated
  using (public.current_user_has_permission('foundation_school.manage_students'))
  with check (public.current_user_has_permission('foundation_school.manage_students'));

create policy fs_attendance_insert on public.foundation_school_attendance for insert to authenticated
  with check (public.current_user_has_permission('foundation_school.record_attendance'));
create policy fs_attendance_update on public.foundation_school_attendance for update to authenticated
  using (public.current_user_has_permission('foundation_school.record_attendance'))
  with check (public.current_user_has_permission('foundation_school.record_attendance'));

create policy fs_assessments_insert on public.foundation_school_assessments for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.manage_classes')
  );
create policy fs_assessments_update on public.foundation_school_assessments for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.manage_classes')
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.manage_classes')
  );

create policy fs_completions_insert on public.foundation_school_completions for insert to authenticated
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.verify_completion')
  );
create policy fs_completions_update on public.foundation_school_completions for update to authenticated
  using (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.verify_completion')
  )
  with check (
    public.current_user_has_permission('foundation_school.manage_students')
    or public.current_user_has_permission('foundation_school.verify_completion')
  );

create policy fs_graduates_insert on public.foundation_school_graduates for insert to authenticated
  with check (public.current_user_has_permission('foundation_school.verify_completion'));
create policy fs_graduates_update on public.foundation_school_graduates for update to authenticated
  using (public.current_user_has_permission('foundation_school.verify_completion'))
  with check (public.current_user_has_permission('foundation_school.verify_completion'));
