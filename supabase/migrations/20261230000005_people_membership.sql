-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0005: People, membership and consent
-- Blueprint refs: 3.2 B (tables 7-10), 45 consent_records, 4.4, 6.1, 8.2
-- Creates: person_categories, persons, person_category_assignments,
--          membership_records, consent_records, duplicate-detection function,
--          confirmation-category sync, audit triggers, RLS policies.
-- Seeded configuration: 8 person categories from Blueprint 3.2 B.
-- No personal records are seeded. consent_records is created here as
-- planned in docs/decisions/0001-foundation.md (D2).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Person categories (configurable list; system_key marks platform-managed ones)
-- ---------------------------------------------------------------------------
create table public.person_categories (
  id uuid primary key default gen_random_uuid(),
  category_name text not null unique,
  description text,
  system_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint person_categories_name_not_blank check (length(btrim(category_name)) > 0)
);

insert into public.person_categories (category_name, description, system_key) values
  ('First-time attendee', 'Person recorded as attending a church service or gathering for the first time.', 'first_time_attendee'),
  ('Returning visitor', 'Person who has attended more than once but is not yet a confirmed member.', 'returning_visitor'),
  ('Evangelism contact', 'Person reached through an evangelism activity.', 'evangelism_contact'),
  ('Interested person', 'Person who has expressed interest in the church or its programmes.', 'interested_person'),
  ('Confirmed member', 'Person whose membership has been confirmed by an authorised authority. Maintained automatically from membership records.', 'confirmed_member'),
  ('Foundation School student', 'Person enrolled as a Foundation School student.', 'foundation_school_student'),
  ('Baptism candidate', 'Person registered as a baptism candidate.', 'baptism_candidate'),
  ('Foundation School graduate', 'Person recorded as a Foundation School graduate.', 'foundation_school_graduate')
on conflict (category_name) do nothing;

create trigger person_categories_set_updated_at
  before update on public.person_categories
  for each row execute function public.set_updated_at();

-- Protects system_key from being added or changed through application access.
create or replace function public.protect_person_category_system_key()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.system_key is not null then
      raise exception 'system_key is managed by the platform';
    end if;
  elsif new.system_key is distinct from old.system_key then
    raise exception 'system_key cannot be changed';
  end if;
  return new;
end;
$$;

create trigger person_categories_protect_system_key
  before insert or update on public.person_categories
  for each row execute function public.protect_person_category_system_key();

-- ---------------------------------------------------------------------------
-- Persons: one central identity record per person
-- ---------------------------------------------------------------------------
create table public.persons (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  middle_name text,
  last_name text not null,
  preferred_name text,
  phone text,
  email text,
  date_of_birth date,
  address text,
  emergency_contact text,
  notes text,
  record_status text not null default 'active',
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint persons_first_name_not_blank check (length(btrim(first_name)) > 0),
  constraint persons_last_name_not_blank check (length(btrim(last_name)) > 0),
  constraint persons_record_status_check check (record_status in ('active', 'archived')),
  constraint persons_dob_reasonable check (date_of_birth is null or date_of_birth >= date '1900-01-01')
);

create index persons_name_idx on public.persons (lower(last_name), lower(first_name));
create index persons_phone_idx on public.persons (phone);
create index persons_email_idx on public.persons (lower(email));
create index persons_record_status_idx on public.persons (record_status);
create index persons_created_by_idx on public.persons (created_by);

create trigger persons_set_updated_at
  before update on public.persons
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Person category assignments (one active assignment per person/category;
-- removal is recorded in audit_logs, re-assignment is allowed)
-- ---------------------------------------------------------------------------
create table public.person_category_assignments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  category_id uuid not null references public.person_categories(id) on delete restrict,
  effective_date date not null default current_date,
  assigned_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  notes text,
  created_at timestamptz not null default now(),
  constraint person_category_assignments_unique unique (person_id, category_id)
);

create index person_category_assignments_category_idx on public.person_category_assignments (category_id);
create index person_category_assignments_assigned_by_idx on public.person_category_assignments (assigned_by);

-- ---------------------------------------------------------------------------
-- Membership records: append-only status history. The current status is the
-- most recently created record. A confirmed member requires explicit
-- confirmation details; other statuses must not carry them.
-- ---------------------------------------------------------------------------
create table public.membership_records (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  membership_status text not null,
  confirmation_date date,
  confirmation_authority text,
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membership_records_status_check check (
    membership_status in (
      'visitor',
      'returning_visitor',
      'interested_person',
      'confirmed_member',
      'inactive_member',
      'transferred_out'
    )
  ),
  constraint membership_records_confirmation_check check (
    (
      membership_status = 'confirmed_member'
      and confirmation_date is not null
      and confirmation_authority is not null
      and length(btrim(confirmation_authority)) > 0
    )
    or (
      membership_status <> 'confirmed_member'
      and confirmation_date is null
      and confirmation_authority is null
    )
  ),
  constraint membership_records_confirmation_date_reasonable check (
    confirmation_date is null or confirmation_date >= date '1900-01-01'
  )
);

create index membership_records_person_created_idx
  on public.membership_records (person_id, created_at desc);
create index membership_records_created_by_idx on public.membership_records (created_by);

create trigger membership_records_set_updated_at
  before update on public.membership_records
  for each row execute function public.set_updated_at();

-- Keeps the platform-managed "Confirmed member" category in step with the
-- latest membership status. Runs as table owner, so RLS does not block the
-- system write; audit triggers still attribute it to the signed-in actor.
create or replace function public.sync_confirmed_member_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category_id uuid;
begin
  select c.id
    into v_category_id
  from public.person_categories c
  where c.system_key = 'confirmed_member'
  limit 1;

  if v_category_id is null then
    return new;
  end if;

  if new.membership_status = 'confirmed_member' then
    insert into public.person_category_assignments
      (person_id, category_id, effective_date, assigned_by, notes)
    values
      (new.person_id, v_category_id, coalesce(new.confirmation_date, current_date), new.created_by,
       'Maintained automatically from membership status.')
    on conflict (person_id, category_id) do nothing;
  else
    delete from public.person_category_assignments
     where person_id = new.person_id
       and category_id = v_category_id;
  end if;

  return new;
end;
$$;

create trigger membership_records_sync_confirmed_category
  after insert on public.membership_records
  for each row execute function public.sync_confirmed_member_category();

-- ---------------------------------------------------------------------------
-- Consent records
-- ---------------------------------------------------------------------------
create table public.consent_records (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  consent_type text not null,
  consent_status text not null,
  captured_at timestamptz not null default now(),
  captured_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  withdrawal_date date,
  notes text,
  updated_at timestamptz not null default now(),
  constraint consent_records_type_not_blank check (length(btrim(consent_type)) > 0),
  constraint consent_records_status_check check (
    consent_status in ('granted', 'declined', 'withdrawn')
  ),
  constraint consent_records_withdrawal_check check (
    (consent_status = 'withdrawn' and withdrawal_date is not null)
    or (consent_status <> 'withdrawn' and withdrawal_date is null)
  )
);

create index consent_records_person_idx on public.consent_records (person_id, captured_at desc);
create index consent_records_captured_by_idx on public.consent_records (captured_by);

create trigger consent_records_set_updated_at
  before update on public.consent_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers (append-only audit_logs receives every change)
-- ---------------------------------------------------------------------------
create trigger audit_persons_changes
  after insert or update or delete on public.persons
  for each row execute function public.audit_trigger_function('people');

create trigger audit_person_categories_changes
  after insert or update or delete on public.person_categories
  for each row execute function public.audit_trigger_function('people');

create trigger audit_person_category_assignments_changes
  after insert or update or delete on public.person_category_assignments
  for each row execute function public.audit_trigger_function('people');

create trigger audit_membership_records_changes
  after insert or update or delete on public.membership_records
  for each row execute function public.audit_trigger_function('membership');

create trigger audit_consent_records_changes
  after insert or update or delete on public.consent_records
  for each row execute function public.audit_trigger_function('people');

-- ---------------------------------------------------------------------------
-- Duplicate detection (SECURITY INVOKER so RLS on persons applies; callers
-- without people.view get an empty result). Matches normalised phone, email
-- and exact first + last name. Returns at most 10 candidates.
-- ---------------------------------------------------------------------------
create or replace function public.find_person_duplicates(
  p_first_name text default null,
  p_last_name text default null,
  p_phone text default null,
  p_email text default null
)
returns table (
  person_id uuid,
  first_name text,
  last_name text,
  preferred_name text,
  phone text,
  email text,
  date_of_birth date,
  record_status text,
  match_reasons text[],
  match_score integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with input as (
    select
      nullif(btrim(lower(coalesce(p_first_name, ''))), '') as first_name,
      nullif(btrim(lower(coalesce(p_last_name, ''))), '') as last_name,
      nullif(btrim(lower(coalesce(p_email, ''))), '') as email,
      nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') as phone
  ),
  candidates as (
    select
      p.id as person_id,
      p.first_name,
      p.last_name,
      p.preferred_name,
      p.phone,
      p.email,
      p.date_of_birth,
      p.record_status,
      (
        i.phone is not null
        and length(i.phone) >= 7
        and nullif(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), '') is not null
        and (
          right(regexp_replace(p.phone, '\D', '', 'g'), 10) = right(i.phone, 10)
          or right(i.phone, 10) = right(regexp_replace(p.phone, '\D', '', 'g'), 10)
        )
      ) as phone_match,
      (
        i.email is not null
        and lower(btrim(coalesce(p.email, ''))) = i.email
      ) as email_match,
      (
        i.first_name is not null
        and i.last_name is not null
        and lower(btrim(p.first_name)) = i.first_name
        and lower(btrim(p.last_name)) = i.last_name
      ) as name_match
    from public.persons p
    cross join input i
  )
  select
    c.person_id,
    c.first_name,
    c.last_name,
    c.preferred_name,
    c.phone,
    c.email,
    c.date_of_birth,
    c.record_status,
    array_remove(array[
      case when c.phone_match then 'phone' end,
      case when c.email_match then 'email' end,
      case when c.name_match then 'name' end
    ], null) as match_reasons,
    (
      (case when c.phone_match then 100 else 0 end)
      + (case when c.email_match then 80 else 0 end)
      + (case when c.name_match then 40 else 0 end)
    )::integer as match_score
  from candidates c
  where c.phone_match or c.email_match or c.name_match
  order by match_score desc, c.last_name, c.first_name
  limit 10;
$$;

-- ---------------------------------------------------------------------------
-- Function execution privileges
-- ---------------------------------------------------------------------------
revoke all on function public.protect_person_category_system_key() from public, anon, authenticated;
revoke all on function public.sync_confirmed_member_category() from public, anon, authenticated;
revoke all on function public.find_person_duplicates(text, text, text, text) from public, anon;
grant execute on function public.find_person_duplicates(text, text, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Table privileges and Row Level Security
-- ---------------------------------------------------------------------------
alter table public.person_categories enable row level security;
alter table public.persons enable row level security;
alter table public.person_category_assignments enable row level security;
alter table public.membership_records enable row level security;
alter table public.consent_records enable row level security;

revoke all on public.person_categories, public.persons, public.person_category_assignments,
  public.membership_records, public.consent_records from anon;

-- Physical deletion is not exposed for people, membership or consent records.
revoke delete on public.persons, public.membership_records, public.consent_records from authenticated;
-- Membership records are append-only history.
revoke update on public.membership_records from authenticated;
-- Assignments are inserted and removed, never edited in place.
revoke update on public.person_category_assignments from authenticated;

grant select, insert, update on public.persons to authenticated;
grant select, insert, update, delete on public.person_categories to authenticated;
grant select, insert, delete on public.person_category_assignments to authenticated;
grant select, insert on public.membership_records to authenticated;
grant select, insert, update on public.consent_records to authenticated;

-- person_categories
create policy person_categories_select_people_view
  on public.person_categories for select to authenticated
  using (public.current_user_has_permission('people.view'));

create policy person_categories_insert_manage_categories
  on public.person_categories for insert to authenticated
  with check (
    public.current_user_has_permission('people.manage_categories')
    and system_key is null
  );

create policy person_categories_update_manage_categories
  on public.person_categories for update to authenticated
  using (public.current_user_has_permission('people.manage_categories'))
  with check (public.current_user_has_permission('people.manage_categories'));

-- Seeded (system) categories can be renamed but not deleted.
create policy person_categories_delete_manage_categories
  on public.person_categories for delete to authenticated
  using (
    public.current_user_has_permission('people.manage_categories')
    and system_key is null
  );

-- persons
create policy persons_select_people_view
  on public.persons for select to authenticated
  using (public.current_user_has_permission('people.view'));

create policy persons_insert_people_create
  on public.persons for insert to authenticated
  with check (
    public.current_user_has_permission('people.create')
    and created_by = public.current_app_user_id()
  );

create policy persons_update_people_edit
  on public.persons for update to authenticated
  using (public.current_user_has_permission('people.edit'))
  with check (public.current_user_has_permission('people.edit'));

-- person_category_assignments
create policy person_category_assignments_select_people_view
  on public.person_category_assignments for select to authenticated
  using (public.current_user_has_permission('people.view'));

-- The "Confirmed member" category is maintained only by the membership trigger.
create policy person_category_assignments_insert_manage_categories
  on public.person_category_assignments for insert to authenticated
  with check (
    public.current_user_has_permission('people.manage_categories')
    and assigned_by = public.current_app_user_id()
    and exists (
      select 1
      from public.person_categories c
      where c.id = category_id
        and c.system_key is distinct from 'confirmed_member'
    )
  );

create policy person_category_assignments_delete_manage_categories
  on public.person_category_assignments for delete to authenticated
  using (
    public.current_user_has_permission('people.manage_categories')
    and not exists (
      select 1
      from public.person_categories c
      where c.id = category_id
        and c.system_key = 'confirmed_member'
    )
  );

-- membership_records
create policy membership_records_select_membership_view
  on public.membership_records for select to authenticated
  using (public.current_user_has_permission('membership.view'));

create policy membership_records_insert_update_status
  on public.membership_records for insert to authenticated
  with check (
    public.current_user_has_permission('membership.update_status')
    and created_by = public.current_app_user_id()
  );

-- consent_records
create policy consent_records_select_people_view
  on public.consent_records for select to authenticated
  using (public.current_user_has_permission('people.view'));

create policy consent_records_insert_people_edit
  on public.consent_records for insert to authenticated
  with check (
    public.current_user_has_permission('people.edit')
    and captured_by = public.current_app_user_id()
  );

create policy consent_records_update_people_edit
  on public.consent_records for update to authenticated
  using (public.current_user_has_permission('people.edit'))
  with check (public.current_user_has_permission('people.edit'));
