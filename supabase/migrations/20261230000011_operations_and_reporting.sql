-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0011: Programmes, Tasks, Documents,
--                                          Notifications & Saved Reports
-- Blueprint refs: 3.2 H (tables 34-40), 4.9-4.11, 4.13, 4.15
-- ============================================================================

-- 1. Programmes & Assignments
create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  programme_name text not null,
  description text,
  programme_type text not null default 'special_programme',
  start_date timestamptz not null,
  end_date timestamptz,
  venue text,
  programme_status text not null default 'planned',
  coordinating_office text,
  coordinator_id uuid references public.users(id) on delete set null,
  notes text,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programmes_name_not_blank check (length(btrim(programme_name)) > 0),
  constraint programmes_type_check check (
    programme_type in (
      'church_service',
      'conference',
      'outreach',
      'training',
      'meeting',
      'special_programme',
      'other'
    )
  ),
  constraint programmes_status_check check (
    programme_status in ('planned', 'in_progress', 'completed', 'cancelled')
  ),
  constraint programmes_dates_check check (
    end_date is null or end_date >= start_date
  )
);

create index programmes_start_date_idx on public.programmes (start_date desc);
create index programmes_status_idx on public.programmes (programme_status);

create trigger programmes_set_updated_at
  before update on public.programmes
  for each row execute function public.set_updated_at();

create table public.programme_assignments (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.programmes(id) on delete restrict,
  assigned_user_id uuid not null references public.users(id) on delete restrict,
  responsibility text not null,
  status text not null default 'assigned',
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programme_assignments_resp_not_blank check (length(btrim(responsibility)) > 0),
  constraint programme_assignments_status_check check (
    status in ('assigned', 'in_progress', 'completed', 'cancelled')
  )
);

create index programme_assignments_programme_idx on public.programme_assignments (programme_id);
create index programme_assignments_user_idx on public.programme_assignments (assigned_user_id);

create trigger programme_assignments_set_updated_at
  before update on public.programme_assignments
  for each row execute function public.set_updated_at();

-- 2. Tasks & Comments
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  module text not null default 'general',
  linked_record_id uuid,
  assigned_to uuid references public.users(id) on delete set null,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  priority text not null default 'medium',
  due_date date,
  status text not null default 'not_started',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_title_not_blank check (length(btrim(title)) > 0),
  constraint tasks_module_check check (
    module in (
      'general',
      'administration',
      'people',
      'attendance',
      'evangelism',
      'baptism',
      'foundation_school',
      'programmes',
      'documents',
      'reports'
    )
  ),
  constraint tasks_priority_check check (
    priority in ('low', 'medium', 'high', 'urgent')
  ),
  constraint tasks_status_check check (
    status in ('not_started', 'in_progress', 'awaiting_review', 'completed', 'cancelled')
  )
);

create index tasks_assigned_to_idx on public.tasks (assigned_to);
create index tasks_status_idx on public.tasks (status);
create index tasks_due_date_idx on public.tasks (due_date);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete restrict,
  user_id uuid references public.users(id) on delete set null default public.current_app_user_id(),
  comment text not null,
  created_at timestamptz not null default now(),
  constraint task_comments_not_blank check (length(btrim(comment)) > 0)
);

create index task_comments_task_idx on public.task_comments (task_id, created_at desc);

-- 3. Documents & Versions
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  document_title text not null,
  document_category text not null default 'other',
  storage_path text not null,
  file_type text not null,
  file_size integer not null,
  uploaded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  access_classification text not null default 'general_admin',
  is_archived boolean not null default false,
  current_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_title_not_blank check (length(btrim(document_title)) > 0),
  constraint documents_category_check check (
    document_category in ('minutes', 'correspondence', 'policy', 'report', 'programme', 'form', 'other')
  ),
  constraint documents_classification_check check (
    access_classification in ('general_admin', 'restricted', 'leadership', 'confidential')
  ),
  constraint documents_size_positive check (file_size >= 0)
);

create index documents_category_idx on public.documents (document_category);
create index documents_archived_idx on public.documents (is_archived);

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete restrict,
  version_number integer not null,
  storage_path text not null,
  file_type text not null,
  file_size integer not null,
  uploaded_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  notes text,
  created_at timestamptz not null default now(),
  constraint document_versions_unique unique (document_id, version_number)
);

create index document_versions_doc_idx on public.document_versions (document_id, version_number desc);

-- Private storage bucket for church documents
insert into storage.buckets (id, name, public)
values ('admin-documents', 'admin-documents', false)
on conflict (id) do nothing;

create policy storage_admin_docs_select
  on storage.objects for select to authenticated
  using (
    bucket_id = 'admin-documents'
    and public.current_user_has_permission('documents.download')
  );

create policy storage_admin_docs_insert
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'admin-documents'
    and public.current_user_has_permission('documents.upload')
  );

-- 4. Notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  message text not null,
  notification_type text not null default 'general',
  related_module text,
  related_record_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_type_check check (
    notification_type in (
      'task_assigned',
      'deadline_approaching',
      'task_overdue',
      'follow_up_due',
      'upcoming_programme',
      'pending_verification',
      'report_reminder',
      'security',
      'general'
    )
  )
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- Trigger: notify assignee when a task is assigned
create or replace function public.notify_on_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null and (
    tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to
  ) then
    insert into public.notifications (
      user_id, title, message, notification_type, related_module, related_record_id
    ) values (
      new.assigned_to,
      'Task assigned: ' || new.title,
      case
        when new.due_date is not null then 'Due on ' || to_char(new.due_date, 'YYYY-MM-DD') || '.'
        else 'You have been assigned a new administrative task.'
      end,
      'task_assigned',
      'tasks',
      new.id
    );
  end if;
  return new;
end;
$$;

create trigger tasks_notify_assignment
  after insert or update of assigned_to on public.tasks
  for each row execute function public.notify_on_task_assignment();

revoke all on function public.notify_on_task_assignment() from public, anon, authenticated;

-- 5. Saved Reports
create table public.saved_reports (
  id uuid primary key default gen_random_uuid(),
  report_title text not null,
  report_module text not null,
  date_from date,
  date_to date,
  filters jsonb not null default '{}'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  generated_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  constraint saved_reports_title_not_blank check (length(btrim(report_title)) > 0)
);

create index saved_reports_created_idx on public.saved_reports (created_at desc);

-- Audit triggers
create trigger audit_programmes_changes
  after insert or update or delete on public.programmes
  for each row execute function public.audit_trigger_function('programmes');

create trigger audit_programme_assignments_changes
  after insert or update or delete on public.programme_assignments
  for each row execute function public.audit_trigger_function('programmes');

create trigger audit_tasks_changes
  after insert or update or delete on public.tasks
  for each row execute function public.audit_trigger_function('tasks');

create trigger audit_documents_changes
  after insert or update or delete on public.documents
  for each row execute function public.audit_trigger_function('documents');

create trigger audit_document_versions_changes
  after insert or update or delete on public.document_versions
  for each row execute function public.audit_trigger_function('documents');

create trigger audit_saved_reports_changes
  after insert or update or delete on public.saved_reports
  for each row execute function public.audit_trigger_function('reports');

-- RLS
alter table public.programmes enable row level security;
alter table public.programme_assignments enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.notifications enable row level security;
alter table public.saved_reports enable row level security;

revoke all on public.programmes, public.programme_assignments, public.tasks,
  public.task_comments, public.documents, public.document_versions,
  public.notifications, public.saved_reports from anon;

grant select, insert, update on public.programmes, public.programme_assignments,
  public.tasks, public.documents to authenticated;
grant select, insert on public.task_comments, public.document_versions,
  public.saved_reports to authenticated;
grant select, update on public.notifications to authenticated;
revoke delete on public.programmes, public.programme_assignments, public.tasks,
  public.task_comments, public.documents, public.document_versions,
  public.notifications, public.saved_reports from authenticated;

-- Programmes policies
create policy programmes_select on public.programmes for select to authenticated
  using (public.current_user_has_permission('programmes.view'));
create policy programmes_insert on public.programmes for insert to authenticated
  with check (public.current_user_has_permission('programmes.manage'));
create policy programmes_update on public.programmes for update to authenticated
  using (public.current_user_has_permission('programmes.manage'))
  with check (public.current_user_has_permission('programmes.manage'));

create policy programme_assignments_select on public.programme_assignments for select to authenticated
  using (public.current_user_has_permission('programmes.view'));
create policy programme_assignments_insert on public.programme_assignments for insert to authenticated
  with check (public.current_user_has_permission('programmes.manage'));
create policy programme_assignments_update on public.programme_assignments for update to authenticated
  using (public.current_user_has_permission('programmes.manage'))
  with check (public.current_user_has_permission('programmes.manage'));

-- Tasks policies
create policy tasks_select on public.tasks for select to authenticated
  using (public.current_user_has_permission('tasks.view'));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (
    public.current_user_has_permission('tasks.create')
    or public.current_user_has_permission('tasks.manage')
  );
create policy tasks_update on public.tasks for update to authenticated
  using (
    public.current_user_has_permission('tasks.manage')
    or (
      public.current_user_has_permission('tasks.update_status')
      and assigned_to = public.current_app_user_id()
    )
  )
  with check (
    public.current_user_has_permission('tasks.manage')
    or (
      public.current_user_has_permission('tasks.update_status')
      and assigned_to = public.current_app_user_id()
    )
  );

create policy task_comments_select on public.task_comments for select to authenticated
  using (public.current_user_has_permission('tasks.view'));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (
    public.current_user_has_permission('tasks.manage')
    or public.current_user_has_permission('tasks.create')
    or public.current_user_has_permission('tasks.update_status')
  );

-- Documents policies
create policy documents_select on public.documents for select to authenticated
  using (public.current_user_has_permission('documents.view'));
create policy documents_insert on public.documents for insert to authenticated
  with check (public.current_user_has_permission('documents.upload'));
create policy documents_update on public.documents for update to authenticated
  using (
    public.current_user_has_permission('documents.manage')
    or public.current_user_has_permission('documents.upload')
  )
  with check (
    public.current_user_has_permission('documents.manage')
    or public.current_user_has_permission('documents.upload')
  );

create policy document_versions_select on public.document_versions for select to authenticated
  using (public.current_user_has_permission('documents.view'));
create policy document_versions_insert on public.document_versions for insert to authenticated
  with check (public.current_user_has_permission('documents.upload'));

-- Notifications policies
create policy notifications_select on public.notifications for select to authenticated
  using (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('notifications.view')
  );
create policy notifications_update on public.notifications for update to authenticated
  using (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('notifications.view')
  )
  with check (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('notifications.view')
  );

-- Saved reports policies
create policy saved_reports_select on public.saved_reports for select to authenticated
  using (public.current_user_has_permission('reports.view'));
create policy saved_reports_insert on public.saved_reports for insert to authenticated
  with check (public.current_user_has_permission('reports.generate'));
