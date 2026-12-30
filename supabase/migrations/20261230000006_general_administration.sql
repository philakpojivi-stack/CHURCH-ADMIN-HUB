-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0006: General administration
-- Blueprint refs: 3.2 G (tables 30-33), 4.3, 8.2
-- Creates: administrative_records, meetings, meeting_attendees, correspondence
--          with reference-number defaults, audit triggers and RLS policies.
-- document_id from the logical schema is deferred until the Documents module
-- exists (see docs/decisions/0002-people-administration.md).
-- No records are seeded.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Reference number sequences (auto-assigned, human readable, unique)
-- ---------------------------------------------------------------------------
create sequence public.administrative_records_ref_seq;
create sequence public.correspondence_ref_seq;

-- ---------------------------------------------------------------------------
-- Administrative records
-- ---------------------------------------------------------------------------
create table public.administrative_records (
  id uuid primary key default gen_random_uuid(),
  record_title text not null,
  record_category text not null,
  reference_number text not null unique default (
    'ORE-ADM-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.administrative_records_ref_seq')::text, 4, '0')
  ),
  record_date date not null default current_date,
  description text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint administrative_records_title_not_blank check (length(btrim(record_title)) > 0),
  constraint administrative_records_category_not_blank check (length(btrim(record_category)) > 0),
  constraint administrative_records_date_reasonable check (record_date >= date '1900-01-01')
);

create index administrative_records_date_idx on public.administrative_records (record_date desc);
create index administrative_records_category_idx on public.administrative_records (lower(record_category));
create index administrative_records_created_by_idx on public.administrative_records (created_by);

create trigger administrative_records_set_updated_at
  before update on public.administrative_records
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Meetings, minutes and attendees
-- ---------------------------------------------------------------------------
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  meeting_title text not null,
  meeting_date timestamptz not null,
  venue text,
  agenda text,
  minutes text,
  recorded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  meeting_status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meetings_title_not_blank check (length(btrim(meeting_title)) > 0),
  constraint meetings_status_check check (meeting_status in ('scheduled', 'held', 'cancelled'))
);

create index meetings_date_idx on public.meetings (meeting_date desc);
create index meetings_status_idx on public.meetings (meeting_status);
create index meetings_recorded_by_idx on public.meetings (recorded_by);

create trigger meetings_set_updated_at
  before update on public.meetings
  for each row execute function public.set_updated_at();

create table public.meeting_attendees (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  person_id uuid not null references public.persons(id) on delete restrict,
  attendance_status text not null default 'invited',
  created_at timestamptz not null default now(),
  constraint meeting_attendees_status_check check (
    attendance_status in ('invited', 'present', 'absent', 'excused')
  ),
  constraint meeting_attendees_unique unique (meeting_id, person_id)
);

create index meeting_attendees_person_idx on public.meeting_attendees (person_id);

-- ---------------------------------------------------------------------------
-- Correspondence tracking
-- ---------------------------------------------------------------------------
create table public.correspondence (
  id uuid primary key default gen_random_uuid(),
  reference_number text not null unique default (
    'ORE-COR-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.correspondence_ref_seq')::text, 4, '0')
  ),
  subject text not null,
  correspondence_type text not null,
  sender text,
  recipient text,
  received_date date not null default current_date,
  response_deadline date,
  status text not null default 'open',
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint correspondence_subject_not_blank check (length(btrim(subject)) > 0),
  constraint correspondence_type_check check (
    correspondence_type in ('incoming', 'outgoing')
  ),
  constraint correspondence_status_check check (
    status in ('open', 'in_progress', 'responded', 'closed')
  ),
  constraint correspondence_deadline_check check (
    response_deadline is null or response_deadline >= received_date
  )
);

create index correspondence_received_idx on public.correspondence (received_date desc);
create index correspondence_status_idx on public.correspondence (status);
create index correspondence_deadline_idx on public.correspondence (response_deadline);
create index correspondence_created_by_idx on public.correspondence (created_by);

create trigger correspondence_set_updated_at
  before update on public.correspondence
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Audit triggers
-- ---------------------------------------------------------------------------
create trigger audit_administrative_records_changes
  after insert or update or delete on public.administrative_records
  for each row execute function public.audit_trigger_function('administration');

create trigger audit_meetings_changes
  after insert or update or delete on public.meetings
  for each row execute function public.audit_trigger_function('administration');

create trigger audit_meeting_attendees_changes
  after insert or update or delete on public.meeting_attendees
  for each row execute function public.audit_trigger_function('administration');

create trigger audit_correspondence_changes
  after insert or update or delete on public.correspondence
  for each row execute function public.audit_trigger_function('administration');

-- ---------------------------------------------------------------------------
-- Table privileges and Row Level Security
-- ---------------------------------------------------------------------------
alter table public.administrative_records enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_attendees enable row level security;
alter table public.correspondence enable row level security;

revoke all on public.administrative_records, public.meetings,
  public.meeting_attendees, public.correspondence from anon;

-- Operational records are retained; only meeting attendee rows can be removed
-- from a meeting list (recorded in audit_logs).
revoke delete on public.administrative_records, public.meetings, public.correspondence
  from authenticated;

grant select, insert, update on public.administrative_records, public.meetings,
  public.correspondence to authenticated;
grant select, insert, update, delete on public.meeting_attendees to authenticated;

revoke all on sequence public.administrative_records_ref_seq, public.correspondence_ref_seq from anon;
grant usage on sequence public.administrative_records_ref_seq, public.correspondence_ref_seq
  to authenticated, service_role;

-- administrative_records
create policy administrative_records_select_administration_view
  on public.administrative_records for select to authenticated
  using (public.current_user_has_permission('administration.view'));

create policy administrative_records_insert_administration_manage
  on public.administrative_records for insert to authenticated
  with check (
    public.current_user_has_permission('administration.manage')
    and created_by = public.current_app_user_id()
  );

create policy administrative_records_update_administration_manage
  on public.administrative_records for update to authenticated
  using (public.current_user_has_permission('administration.manage'))
  with check (public.current_user_has_permission('administration.manage'));

-- meetings
create policy meetings_select_administration_view
  on public.meetings for select to authenticated
  using (public.current_user_has_permission('administration.view'));

create policy meetings_insert_administration_manage
  on public.meetings for insert to authenticated
  with check (
    public.current_user_has_permission('administration.manage')
    and recorded_by = public.current_app_user_id()
  );

create policy meetings_update_administration_manage
  on public.meetings for update to authenticated
  using (public.current_user_has_permission('administration.manage'))
  with check (public.current_user_has_permission('administration.manage'));

-- meeting_attendees
create policy meeting_attendees_select_administration_view
  on public.meeting_attendees for select to authenticated
  using (public.current_user_has_permission('administration.view'));

create policy meeting_attendees_insert_administration_manage
  on public.meeting_attendees for insert to authenticated
  with check (public.current_user_has_permission('administration.manage'));

create policy meeting_attendees_update_administration_manage
  on public.meeting_attendees for update to authenticated
  using (public.current_user_has_permission('administration.manage'))
  with check (public.current_user_has_permission('administration.manage'));

create policy meeting_attendees_delete_administration_manage
  on public.meeting_attendees for delete to authenticated
  using (public.current_user_has_permission('administration.manage'));

-- correspondence
create policy correspondence_select_administration_view
  on public.correspondence for select to authenticated
  using (public.current_user_has_permission('administration.view'));

create policy correspondence_insert_administration_manage
  on public.correspondence for insert to authenticated
  with check (
    public.current_user_has_permission('administration.manage')
    and created_by = public.current_app_user_id()
  );

create policy correspondence_update_administration_manage
  on public.correspondence for update to authenticated
  using (public.current_user_has_permission('administration.manage'))
  with check (public.current_user_has_permission('administration.manage'));
