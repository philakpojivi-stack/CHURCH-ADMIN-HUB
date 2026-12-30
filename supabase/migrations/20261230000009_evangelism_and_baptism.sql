-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0009: Evangelism & Baptism
-- Blueprint refs: 3.2 D (tables 15-18), 3.2 E (tables 19-22), 4.6, 4.7, 6.3, 6.4
-- Creates:
--   Evangelism: evangelism_activities, evangelism_contacts,
--               follow_up_assignments, follow_up_records
--   Baptism:    baptism_candidates, baptism_sessions,
--               baptism_registrations, baptism_records
-- Plus workflow/verification triggers, audit triggers and RLS policies.
-- ============================================================================

-- ===========================================================================
-- PART A: EVANGELISM & FOLLOW-UP
-- ===========================================================================

create table public.evangelism_activities (
  id uuid primary key default gen_random_uuid(),
  activity_name text not null,
  activity_date date not null default current_date,
  activity_type text not null,
  location text,
  coordinator_id uuid references public.users(id) on delete set null,
  objectives text,
  activity_status text not null default 'planned',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evangelism_activities_name_not_blank check (length(btrim(activity_name)) > 0),
  constraint evangelism_activities_type_check check (
    activity_type in (
      'outreach',
      'cell_evangelism',
      'crusade',
      'street_evangelism',
      'personal',
      'follow_up_visit',
      'other'
    )
  ),
  constraint evangelism_activities_status_check check (
    activity_status in ('planned', 'in_progress', 'completed', 'cancelled')
  ),
  constraint evangelism_activities_date_reasonable check (activity_date >= date '1900-01-01')
);

create index evangelism_activities_date_idx on public.evangelism_activities (activity_date desc);
create index evangelism_activities_status_idx on public.evangelism_activities (activity_status);
create index evangelism_activities_coordinator_idx on public.evangelism_activities (coordinator_id);

create trigger evangelism_activities_set_updated_at
  before update on public.evangelism_activities
  for each row execute function public.set_updated_at();

create table public.evangelism_contacts (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  activity_id uuid references public.evangelism_activities(id) on delete set null,
  contact_date date not null default current_date,
  contact_method text not null,
  response text,
  interest_level text not null default 'interested',
  assigned_follow_up_user uuid references public.users(id) on delete set null,
  next_follow_up_date date,
  status text not null default 'new_contact',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint evangelism_contacts_method_check check (
    contact_method in ('in_person', 'phone', 'whatsapp', 'referral', 'service_visit', 'other')
  ),
  constraint evangelism_contacts_interest_check check (
    interest_level in ('high', 'interested', 'undecided', 'not_interested', 'already_connected')
  ),
  constraint evangelism_contacts_status_check check (
    status in (
      'new_contact',
      'follow_up_required',
      'follow_up_in_progress',
      'connected',
      'referred',
      'closed'
    )
  ),
  constraint evangelism_contacts_date_reasonable check (contact_date >= date '1900-01-01')
);

create index evangelism_contacts_person_idx on public.evangelism_contacts (person_id);
create index evangelism_contacts_activity_idx on public.evangelism_contacts (activity_id);
create index evangelism_contacts_status_idx on public.evangelism_contacts (status);
create index evangelism_contacts_assigned_idx on public.evangelism_contacts (assigned_follow_up_user);
create index evangelism_contacts_next_followup_idx on public.evangelism_contacts (next_follow_up_date);

create trigger evangelism_contacts_set_updated_at
  before update on public.evangelism_contacts
  for each row execute function public.set_updated_at();

create table public.follow_up_assignments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  evangelism_contact_id uuid references public.evangelism_contacts(id) on delete set null,
  assigned_to uuid not null references public.users(id) on delete restrict,
  assigned_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  assignment_date date not null default current_date,
  due_date date,
  status text not null default 'assigned',
  completion_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint follow_up_assignments_status_check check (
    status in ('assigned', 'in_progress', 'completed', 'reassigned', 'cancelled')
  ),
  constraint follow_up_assignments_dates_check check (
    completion_date is null or completion_date >= assignment_date
  )
);

create index follow_up_assignments_person_idx on public.follow_up_assignments (person_id);
create index follow_up_assignments_contact_idx on public.follow_up_assignments (evangelism_contact_id);
create index follow_up_assignments_assigned_to_idx on public.follow_up_assignments (assigned_to);
create index follow_up_assignments_due_date_idx on public.follow_up_assignments (due_date);
create index follow_up_assignments_status_idx on public.follow_up_assignments (status);

create trigger follow_up_assignments_set_updated_at
  before update on public.follow_up_assignments
  for each row execute function public.set_updated_at();

create table public.follow_up_records (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.persons(id) on delete restrict,
  evangelism_contact_id uuid references public.evangelism_contacts(id) on delete set null,
  assignment_id uuid references public.follow_up_assignments(id) on delete set null,
  assigned_to uuid references public.users(id) on delete set null default public.current_app_user_id(),
  follow_up_date date not null default current_date,
  follow_up_method text not null,
  outcome text not null,
  next_action text,
  next_action_date date,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  constraint follow_up_records_method_check check (
    follow_up_method in (
      'phone_call',
      'in_person',
      'home_visit',
      'whatsapp',
      'sms',
      'church_service',
      'other'
    )
  ),
  constraint follow_up_records_outcome_not_blank check (length(btrim(outcome)) > 0),
  constraint follow_up_records_date_reasonable check (follow_up_date >= date '1900-01-01')
);

create index follow_up_records_person_idx on public.follow_up_records (person_id);
create index follow_up_records_contact_idx on public.follow_up_records (evangelism_contact_id);
create index follow_up_records_assignment_idx on public.follow_up_records (assignment_id);
create index follow_up_records_date_idx on public.follow_up_records (follow_up_date desc);

-- Audit triggers (module: evangelism)
create trigger audit_evangelism_activities_changes
  after insert or update or delete on public.evangelism_activities
  for each row execute function public.audit_trigger_function('evangelism');

create trigger audit_evangelism_contacts_changes
  after insert or update or delete on public.evangelism_contacts
  for each row execute function public.audit_trigger_function('evangelism');

create trigger audit_follow_up_assignments_changes
  after insert or update or delete on public.follow_up_assignments
  for each row execute function public.audit_trigger_function('evangelism');

create trigger audit_follow_up_records_changes
  after insert or update or delete on public.follow_up_records
  for each row execute function public.audit_trigger_function('evangelism');

-- RLS for Evangelism
alter table public.evangelism_activities enable row level security;
alter table public.evangelism_contacts enable row level security;
alter table public.follow_up_assignments enable row level security;
alter table public.follow_up_records enable row level security;

revoke all on public.evangelism_activities, public.evangelism_contacts,
  public.follow_up_assignments, public.follow_up_records from anon;

grant select, insert, update on public.evangelism_activities, public.evangelism_contacts,
  public.follow_up_assignments to authenticated;
grant select, insert on public.follow_up_records to authenticated;
revoke delete on public.evangelism_activities, public.evangelism_contacts,
  public.follow_up_assignments, public.follow_up_records from authenticated;

create policy evangelism_activities_select
  on public.evangelism_activities for select to authenticated
  using (public.current_user_has_permission('evangelism.view'));

create policy evangelism_activities_insert
  on public.evangelism_activities for insert to authenticated
  with check (public.current_user_has_permission('evangelism.manage'));

create policy evangelism_activities_update
  on public.evangelism_activities for update to authenticated
  using (public.current_user_has_permission('evangelism.manage'))
  with check (public.current_user_has_permission('evangelism.manage'));

create policy evangelism_contacts_select
  on public.evangelism_contacts for select to authenticated
  using (public.current_user_has_permission('evangelism.view'));

create policy evangelism_contacts_insert
  on public.evangelism_contacts for insert to authenticated
  with check (public.current_user_has_permission('evangelism.manage'));

create policy evangelism_contacts_update
  on public.evangelism_contacts for update to authenticated
  using (
    public.current_user_has_permission('evangelism.manage')
    or public.current_user_has_permission('evangelism.assign_followup')
  )
  with check (
    public.current_user_has_permission('evangelism.manage')
    or public.current_user_has_permission('evangelism.assign_followup')
  );

create policy follow_up_assignments_select
  on public.follow_up_assignments for select to authenticated
  using (public.current_user_has_permission('evangelism.view'));

create policy follow_up_assignments_insert
  on public.follow_up_assignments for insert to authenticated
  with check (
    public.current_user_has_permission('evangelism.assign_followup')
    or public.current_user_has_permission('evangelism.manage')
  );

create policy follow_up_assignments_update
  on public.follow_up_assignments for update to authenticated
  using (
    public.current_user_has_permission('evangelism.assign_followup')
    or public.current_user_has_permission('evangelism.manage')
  )
  with check (
    public.current_user_has_permission('evangelism.assign_followup')
    or public.current_user_has_permission('evangelism.manage')
  );

create policy follow_up_records_select
  on public.follow_up_records for select to authenticated
  using (public.current_user_has_permission('evangelism.view'));

create policy follow_up_records_insert
  on public.follow_up_records for insert to authenticated
  with check (
    public.current_user_has_permission('evangelism.assign_followup')
    or public.current_user_has_permission('evangelism.manage')
  );


-- ===========================================================================
-- PART B: BAPTISM ADMINISTRATION
-- ===========================================================================

create table public.baptism_candidates (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null unique references public.persons(id) on delete restrict,
  application_date date not null default current_date,
  readiness_status text not null default 'pending_review',
  administrative_status text not null default 'registered',
  notes text,
  registered_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint baptism_candidates_readiness_check check (
    readiness_status in ('pending_review', 'requirements_in_progress', 'administratively_ready', 'deferred')
  ),
  constraint baptism_candidates_admin_status_check check (
    administrative_status in ('registered', 'scheduled', 'baptised', 'withdrawn')
  ),
  constraint baptism_candidates_date_reasonable check (application_date >= date '1900-01-01')
);

create index baptism_candidates_admin_status_idx on public.baptism_candidates (administrative_status);
create index baptism_candidates_readiness_idx on public.baptism_candidates (readiness_status);

create trigger baptism_candidates_set_updated_at
  before update on public.baptism_candidates
  for each row execute function public.set_updated_at();

create table public.baptism_sessions (
  id uuid primary key default gen_random_uuid(),
  session_title text not null,
  baptism_date date not null,
  venue text,
  coordinator_id uuid references public.users(id) on delete set null,
  session_status text not null default 'scheduled',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint baptism_sessions_title_not_blank check (length(btrim(session_title)) > 0),
  constraint baptism_sessions_status_check check (
    session_status in ('scheduled', 'in_progress', 'completed', 'cancelled')
  ),
  constraint baptism_sessions_date_reasonable check (baptism_date >= date '1900-01-01')
);

create index baptism_sessions_date_idx on public.baptism_sessions (baptism_date desc);
create index baptism_sessions_status_idx on public.baptism_sessions (session_status);

create trigger baptism_sessions_set_updated_at
  before update on public.baptism_sessions
  for each row execute function public.set_updated_at();

create table public.baptism_registrations (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.baptism_candidates(id) on delete restrict,
  baptism_session_id uuid not null references public.baptism_sessions(id) on delete restrict,
  registration_status text not null default 'registered',
  confirmation_status text not null default 'pending',
  confirmed_by uuid references public.users(id) on delete set null,
  confirmed_at timestamptz,
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint baptism_registrations_unique unique (candidate_id, baptism_session_id),
  constraint baptism_registrations_reg_status_check check (
    registration_status in ('registered', 'attended', 'absent', 'cancelled')
  ),
  constraint baptism_registrations_conf_status_check check (
    confirmation_status in ('pending', 'confirmed', 'declined')
  ),
  constraint baptism_registrations_confirmed_fields_check check (
    (confirmation_status = 'pending' and confirmed_by is null and confirmed_at is null)
    or (confirmation_status in ('confirmed', 'declined') and confirmed_by is not null and confirmed_at is not null)
  )
);

create index baptism_registrations_candidate_idx on public.baptism_registrations (candidate_id);
create index baptism_registrations_session_idx on public.baptism_registrations (baptism_session_id);

create trigger baptism_registrations_set_updated_at
  before update on public.baptism_registrations
  for each row execute function public.set_updated_at();

create table public.baptism_records (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null unique references public.baptism_candidates(id) on delete restrict,
  baptism_date date not null,
  session_id uuid references public.baptism_sessions(id) on delete set null,
  completion_status text not null default 'completed',
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  verification_status text not null default 'pending',
  verified_by uuid references public.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint baptism_records_completion_check check (
    completion_status in ('completed', 'voided')
  ),
  constraint baptism_records_verification_check check (
    verification_status in ('pending', 'verified')
  ),
  constraint baptism_records_verified_fields_check check (
    (verification_status = 'verified' and verified_by is not null and verified_at is not null)
    or (verification_status = 'pending' and verified_by is null and verified_at is null)
  ),
  constraint baptism_records_date_reasonable check (baptism_date >= date '1900-01-01')
);

create index baptism_records_date_idx on public.baptism_records (baptism_date desc);
create index baptism_records_session_idx on public.baptism_records (session_id);
create index baptism_records_verification_idx on public.baptism_records (verification_status);

create trigger baptism_records_set_updated_at
  before update on public.baptism_records
  for each row execute function public.set_updated_at();

-- Enforce permission-gated confirmation on baptism_registrations
create or replace function public.enforce_baptism_registration_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.confirmation_status <> 'pending' then
      if not public.current_user_has_permission('baptism.verify') then
        raise exception 'You do not have permission to confirm baptism registrations.';
      end if;
      new.confirmed_by := public.current_app_user_id();
      new.confirmed_at := now();
    else
      new.confirmed_by := null;
      new.confirmed_at := null;
    end if;
    return new;
  end if;

  if new.confirmation_status is distinct from old.confirmation_status then
    if not public.current_user_has_permission('baptism.verify') then
      raise exception 'You do not have permission to confirm baptism registrations.';
    end if;
    if new.confirmation_status = 'pending' then
      new.confirmed_by := null;
      new.confirmed_at := null;
    else
      new.confirmed_by := public.current_app_user_id();
      new.confirmed_at := now();
    end if;
  else
    new.confirmed_by := old.confirmed_by;
    new.confirmed_at := old.confirmed_at;
  end if;

  return new;
end;
$$;

create trigger baptism_registrations_enforce_rules
  before insert or update on public.baptism_registrations
  for each row execute function public.enforce_baptism_registration_rules();

revoke all on function public.enforce_baptism_registration_rules() from public, anon, authenticated;

-- Enforce verification rules on baptism_records and sync candidate status
create or replace function public.enforce_baptism_record_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not public.current_user_has_permission('baptism.complete') then
      raise exception 'You do not have permission to record baptism completion.';
    end if;
    if new.verification_status = 'verified' then
      if not public.current_user_has_permission('baptism.verify') then
        raise exception 'You do not have permission to verify baptism records.';
      end if;
      new.verified_by := public.current_app_user_id();
      new.verified_at := now();
    else
      new.verified_by := null;
      new.verified_at := null;
    end if;
    return new;
  end if;

  if new.verification_status is distinct from old.verification_status then
    if not public.current_user_has_permission('baptism.verify') then
      raise exception 'You do not have permission to verify baptism records.';
    end if;
    if new.verification_status = 'verified' then
      new.verified_by := public.current_app_user_id();
      new.verified_at := now();
    else
      new.verified_by := null;
      new.verified_at := null;
    end if;
  else
    new.verified_by := old.verified_by;
    new.verified_at := old.verified_at;
  end if;

  return new;
end;
$$;

create trigger baptism_records_enforce_rules
  before insert or update on public.baptism_records
  for each row execute function public.enforce_baptism_record_rules();

revoke all on function public.enforce_baptism_record_rules() from public, anon, authenticated;

create or replace function public.sync_baptism_candidate_on_record()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.completion_status = 'completed' then
    update public.baptism_candidates
    set administrative_status = 'baptised'
    where id = new.candidate_id
      and administrative_status <> 'baptised';
  elsif new.completion_status = 'voided' then
    update public.baptism_candidates
    set administrative_status = 'registered'
    where id = new.candidate_id
      and administrative_status = 'baptised';
  end if;
  return new;
end;
$$;

create trigger baptism_records_sync_candidate
  after insert or update of completion_status on public.baptism_records
  for each row execute function public.sync_baptism_candidate_on_record();

revoke all on function public.sync_baptism_candidate_on_record() from public, anon, authenticated;

-- Audit triggers (module: baptism)
create trigger audit_baptism_candidates_changes
  after insert or update or delete on public.baptism_candidates
  for each row execute function public.audit_trigger_function('baptism');

create trigger audit_baptism_sessions_changes
  after insert or update or delete on public.baptism_sessions
  for each row execute function public.audit_trigger_function('baptism');

create trigger audit_baptism_registrations_changes
  after insert or update or delete on public.baptism_registrations
  for each row execute function public.audit_trigger_function('baptism');

create trigger audit_baptism_records_changes
  after insert or update or delete on public.baptism_records
  for each row execute function public.audit_trigger_function('baptism');

-- RLS for Baptism
alter table public.baptism_candidates enable row level security;
alter table public.baptism_sessions enable row level security;
alter table public.baptism_registrations enable row level security;
alter table public.baptism_records enable row level security;

revoke all on public.baptism_candidates, public.baptism_sessions,
  public.baptism_registrations, public.baptism_records from anon;

grant select, insert, update on public.baptism_candidates, public.baptism_sessions,
  public.baptism_registrations, public.baptism_records to authenticated;
revoke delete on public.baptism_candidates, public.baptism_sessions,
  public.baptism_registrations, public.baptism_records from authenticated;

create policy baptism_candidates_select
  on public.baptism_candidates for select to authenticated
  using (public.current_user_has_permission('baptism.view'));

create policy baptism_candidates_insert
  on public.baptism_candidates for insert to authenticated
  with check (public.current_user_has_permission('baptism.manage'));

create policy baptism_candidates_update
  on public.baptism_candidates for update to authenticated
  using (public.current_user_has_permission('baptism.manage'))
  with check (public.current_user_has_permission('baptism.manage'));

create policy baptism_sessions_select
  on public.baptism_sessions for select to authenticated
  using (public.current_user_has_permission('baptism.view'));

create policy baptism_sessions_insert
  on public.baptism_sessions for insert to authenticated
  with check (public.current_user_has_permission('baptism.manage'));

create policy baptism_sessions_update
  on public.baptism_sessions for update to authenticated
  using (public.current_user_has_permission('baptism.manage'))
  with check (public.current_user_has_permission('baptism.manage'));

create policy baptism_registrations_select
  on public.baptism_registrations for select to authenticated
  using (public.current_user_has_permission('baptism.view'));

create policy baptism_registrations_insert
  on public.baptism_registrations for insert to authenticated
  with check (public.current_user_has_permission('baptism.manage'));

create policy baptism_registrations_update
  on public.baptism_registrations for update to authenticated
  using (
    public.current_user_has_permission('baptism.manage')
    or public.current_user_has_permission('baptism.verify')
  )
  with check (
    public.current_user_has_permission('baptism.manage')
    or public.current_user_has_permission('baptism.verify')
  );

create policy baptism_records_select
  on public.baptism_records for select to authenticated
  using (public.current_user_has_permission('baptism.view'));

create policy baptism_records_insert
  on public.baptism_records for insert to authenticated
  with check (public.current_user_has_permission('baptism.complete'));

create policy baptism_records_update
  on public.baptism_records for update to authenticated
  using (
    public.current_user_has_permission('baptism.complete')
    or public.current_user_has_permission('baptism.verify')
  )
  with check (
    public.current_user_has_permission('baptism.complete')
    or public.current_user_has_permission('baptism.verify')
  );
