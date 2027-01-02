-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0021: Cell member ministry tracking
-- Links every Cell Ministry member to a central persons record so members
-- entered in Cell Ministry appear in Baptism and Foundation School, and
-- tracks each member's Foundation School, Discipleship Class and Baptism
-- status. Existing baptism/foundation-school workflows stay in place and
-- sync status automatically for linked members.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Link cell members to the central persons register
-- ---------------------------------------------------------------------------
alter table public.cell_members
  add column person_id uuid references public.persons(id) on delete set null;

create unique index cell_members_person_unique
  on public.cell_members (person_id)
  where person_id is not null;

-- Backfill a persons record for every existing cell member.
do $$
declare
  r record;
  v_full text;
  v_first text;
  v_last text;
  v_person uuid;
begin
  for r in
    select id, full_name, phone, email, added_by
    from public.cell_members
    where person_id is null
  loop
    v_full := btrim(r.full_name);
    v_first := split_part(v_full, ' ', 1);
    v_last := nullif(btrim(substr(v_full, length(v_first) + 1)), '');
    if v_last is null then
      v_last := v_first;
    end if;

    insert into public.persons (
      first_name, last_name, phone, email, record_status, created_by
    )
    values (
      v_first, v_last, r.phone, r.email, 'active', r.added_by
    )
    returning id into v_person;

    update public.cell_members
    set person_id = v_person
    where id = r.id;
  end loop;
end $$;

-- Create/sync the linked persons record whenever a cell member is added or
-- edited. Runs as definer so Cell Leaders can keep member details in sync
-- without receiving People register write permissions.
create or replace function public.sync_cell_member_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full text;
  v_first text;
  v_last text;
  v_person uuid;
begin
  v_full := btrim(new.full_name);
  v_first := split_part(v_full, ' ', 1);
  v_last := nullif(btrim(substr(v_full, length(v_first) + 1)), '');
  if v_last is null then
    v_last := v_first;
  end if;

  if tg_op = 'INSERT' then
    if new.person_id is null then
      insert into public.persons (
        first_name, last_name, phone, email, record_status, created_by
      )
      values (
        v_first, v_last, new.phone, new.email, 'active',
        coalesce(new.added_by, public.current_app_user_id())
      )
      returning id into v_person;
      new.person_id := v_person;
    end if;
    return new;
  end if;

  if new.person_id is not null and (
    new.full_name is distinct from old.full_name
    or new.phone is distinct from old.phone
    or new.email is distinct from old.email
  ) then
    update public.persons
    set
      first_name = v_first,
      last_name = v_last,
      phone = new.phone,
      email = new.email
    where id = new.person_id;
  end if;
  return new;
end;
$$;

create trigger cell_members_sync_person
  before insert or update on public.cell_members
  for each row execute function public.sync_cell_member_person();

-- ---------------------------------------------------------------------------
-- 2. Member ministry progress (Foundation School, Discipleship, Baptism)
-- ---------------------------------------------------------------------------
create table public.cell_member_progress (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique references public.cell_members(id) on delete cascade,
  cell_id uuid not null references public.cells(id) on delete cascade,
  foundation_school_status text not null default 'not_started',
  discipleship_class_status text not null default 'not_started',
  baptism_status text not null default 'not_baptised',
  updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cell_member_progress_fs_check check (
    foundation_school_status in ('not_started', 'in_progress', 'completed')
  ),
  constraint cell_member_progress_dc_check check (
    discipleship_class_status in ('not_started', 'in_progress', 'completed')
  ),
  constraint cell_member_progress_baptism_check check (
    baptism_status in ('not_baptised', 'in_progress', 'baptised')
  )
);

create index cell_member_progress_cell_idx on public.cell_member_progress (cell_id);
create index cell_member_progress_updated_by_idx on public.cell_member_progress (updated_by);

create trigger cell_member_progress_set_updated_at
  before update on public.cell_member_progress
  for each row execute function public.set_updated_at();

create trigger audit_cell_member_progress_changes
  after insert or update or delete on public.cell_member_progress
  for each row execute function public.audit_trigger_function('cells');

-- Derive the initial progress for a person who may already have Baptism or
-- Foundation School records before being added to a cell.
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
        and s.student_status = 'completed'
    ) then 'completed'
    when exists (
      select 1
      from public.foundation_school_students s
      where s.person_id = p_person_id
        and s.student_status in ('enrolled', 'active', 'deferred')
    ) then 'in_progress'
    else 'not_started'
  end;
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

-- Every cell member gets a progress row automatically.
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
    foundation_school_status,
    baptism_status
  )
  values (
    new.id,
    new.cell_id,
    coalesce(new.added_by, public.current_app_user_id()),
    public.initial_fs_status_for_person(new.person_id),
    public.initial_baptism_status_for_person(new.person_id)
  )
  on conflict (member_id) do nothing;
  return new;
end;
$$;

create trigger cell_members_create_progress
  after insert on public.cell_members
  for each row execute function public.create_cell_member_progress();

-- Backfill progress rows for existing members.
insert into public.cell_member_progress (
  member_id,
  cell_id,
  updated_by,
  foundation_school_status,
  baptism_status
)
select
  m.id,
  m.cell_id,
  m.added_by,
  public.initial_fs_status_for_person(m.person_id),
  public.initial_baptism_status_for_person(m.person_id)
from public.cell_members m
on conflict (member_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Keep progress statuses in step with Baptism and Foundation School
-- ---------------------------------------------------------------------------
create or replace function public.sync_member_progress_from_baptism()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cell_member_progress p
  set
    baptism_status = case
      when new.administrative_status = 'baptised' then 'baptised'
      when new.administrative_status = 'withdrawn' then 'not_baptised'
      else 'in_progress'
    end,
    updated_by = coalesce(public.current_app_user_id(), p.updated_by)
  from public.cell_members m
  where m.id = p.member_id
    and m.person_id = new.person_id;
  return new;
end;
$$;

create trigger baptism_candidates_sync_member_progress
  after insert or update of administrative_status on public.baptism_candidates
  for each row execute function public.sync_member_progress_from_baptism();

create or replace function public.sync_member_progress_from_fs_student()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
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

create trigger foundation_school_students_sync_member_progress
  after insert or update of student_status on public.foundation_school_students
  for each row execute function public.sync_member_progress_from_fs_student();

create or replace function public.sync_member_progress_from_fs_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cell_member_progress p
  set
    foundation_school_status = case
      when new.verification_status = 'verified'
        and new.completion_status = 'completed' then 'completed'
      else 'in_progress'
    end,
    updated_by = coalesce(public.current_app_user_id(), p.updated_by)
  from public.cell_members m
  join public.foundation_school_students s on s.person_id = m.person_id
  where m.id = p.member_id
    and s.id = new.student_id;
  return new;
end;
$$;

create trigger foundation_school_completions_sync_member_progress
  after insert or update of verification_status, completion_status
  on public.foundation_school_completions
  for each row execute function public.sync_member_progress_from_fs_completion();

create or replace function public.sync_member_progress_from_fs_graduate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.cell_member_progress p
  set
    foundation_school_status = case
      when new.graduation_status = 'graduated' then 'completed'
      else 'in_progress'
    end,
    updated_by = coalesce(public.current_app_user_id(), p.updated_by)
  from public.cell_members m
  join public.foundation_school_students s on s.person_id = m.person_id
  where m.id = p.member_id
    and s.id = new.student_id;
  return new;
end;
$$;

create trigger foundation_school_graduates_sync_member_progress
  after insert or update on public.foundation_school_graduates
  for each row execute function public.sync_member_progress_from_fs_graduate();

revoke all on function public.initial_fs_status_for_person(uuid) from public, anon, authenticated;
revoke all on function public.initial_baptism_status_for_person(uuid) from public, anon, authenticated;
revoke all on function public.sync_cell_member_person() from public, anon, authenticated;
revoke all on function public.create_cell_member_progress() from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_baptism() from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_student() from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_completion() from public, anon, authenticated;
revoke all on function public.sync_member_progress_from_fs_graduate() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. RLS: same cell scope as cell members (own cell / all cells oversight)
-- ---------------------------------------------------------------------------
alter table public.cell_member_progress enable row level security;

revoke all on public.cell_member_progress from anon;
grant select, insert, update, delete on public.cell_member_progress to authenticated;

create policy cell_member_progress_select
  on public.cell_member_progress for select to authenticated
  using (public.current_user_can_view_cell(cell_id));

create policy cell_member_progress_insert
  on public.cell_member_progress for insert to authenticated
  with check (
    public.current_user_can_manage_cell(cell_id)
    and updated_by = public.current_app_user_id()
  );

create policy cell_member_progress_update
  on public.cell_member_progress for update to authenticated
  using (public.current_user_can_manage_cell(cell_id))
  with check (
    public.current_user_can_manage_cell(cell_id)
    and updated_by = public.current_app_user_id()
  );

create policy cell_member_progress_delete
  on public.cell_member_progress for delete to authenticated
  using (public.current_user_can_manage_cell(cell_id));

-- ---------------------------------------------------------------------------
-- 5. Shared Cell Ministry member progress for Baptism / Foundation School
-- Returns every cell member linked to the central people register together
-- with their Foundation School, Discipleship Class and Baptism progress.
-- Cell-scoped users (Cell Leaders) see their own cells; Baptism and Foundation
-- School module users see all cells so every member added in Cell Ministry
-- appears in those modules. Cell Ministry oversight sees all cells too.
-- ---------------------------------------------------------------------------
create or replace function public.get_cell_ministry_member_progress()
returns table (
  member_id uuid,
  cell_id uuid,
  cell_name text,
  person_id uuid,
  full_name text,
  phone text,
  email text,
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

revoke all on function public.get_cell_ministry_member_progress()
  from public, anon;
grant execute on function public.get_cell_ministry_member_progress()
  to authenticated, service_role;
