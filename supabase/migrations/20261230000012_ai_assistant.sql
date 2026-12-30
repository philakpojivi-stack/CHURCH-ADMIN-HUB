-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0012: AI Assistant
-- Blueprint refs: 3.2 I (tables 41-43), 4.12, 7
-- Implementation Plan refs: Section 10 (AI assistant implementation plan)
-- ============================================================================

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade default public.current_app_user_id(),
  conversation_title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_conversations_title_not_blank check (length(btrim(conversation_title)) > 0)
);

create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);

create trigger ai_conversations_set_updated_at
  before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null,
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  recommendations jsonb not null default '[]'::jsonb,
  limitations text,
  feedback text,
  created_at timestamptz not null default now(),
  constraint ai_messages_role_check check (role in ('user', 'assistant')),
  constraint ai_messages_feedback_check check (
    feedback is null or feedback in ('helpful', 'not_helpful')
  )
);

create index ai_messages_conv_idx on public.ai_messages (conversation_id, created_at asc);

create table public.ai_generated_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.ai_conversations(id) on delete set null,
  report_title text not null,
  report_module text not null,
  date_from date,
  date_to date,
  content text not null,
  approval_status text not null default 'draft',
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references public.users(id) on delete set null default public.current_app_user_id(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_reports_title_not_blank check (length(btrim(report_title)) > 0),
  constraint ai_reports_status_check check (
    approval_status in ('draft', 'approved', 'rejected')
  )
);

create index ai_reports_created_idx on public.ai_generated_reports (created_at desc);

create trigger ai_reports_set_updated_at
  before update on public.ai_generated_reports
  for each row execute function public.set_updated_at();

-- Enforce explicit human approval permission for AI-generated report drafts
create or replace function public.enforce_ai_report_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.approval_status := 'draft';
    new.approved_by := null;
    new.approved_at := null;
    return new;
  end if;

  if new.approval_status is distinct from old.approval_status then
    if not public.current_user_has_permission('reports.generate') then
      raise exception 'You do not have permission to approve or reject AI report drafts.';
    end if;
    if new.approval_status in ('approved', 'rejected') then
      new.approved_by := public.current_app_user_id();
      new.approved_at := now();
    else
      new.approved_by := null;
      new.approved_at := null;
    end if;
  end if;

  return new;
end;
$$;

create trigger ai_reports_enforce_approval
  before insert or update on public.ai_generated_reports
  for each row execute function public.enforce_ai_report_approval();

revoke all on function public.enforce_ai_report_approval() from public, anon, authenticated;

-- Audit trigger on AI generated report drafts/approvals
create trigger audit_ai_generated_reports_changes
  after insert or update or delete on public.ai_generated_reports
  for each row execute function public.audit_trigger_function('ai');

-- RLS
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_generated_reports enable row level security;

revoke all on public.ai_conversations, public.ai_messages,
  public.ai_generated_reports from anon;

grant select, insert, update on public.ai_conversations, public.ai_messages,
  public.ai_generated_reports to authenticated;
revoke delete on public.ai_conversations, public.ai_messages,
  public.ai_generated_reports from authenticated;

create policy ai_conversations_select on public.ai_conversations for select to authenticated
  using (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('ai.use')
  );
create policy ai_conversations_insert on public.ai_conversations for insert to authenticated
  with check (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('ai.use')
  );
create policy ai_conversations_update on public.ai_conversations for update to authenticated
  using (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('ai.use')
  )
  with check (
    user_id = public.current_app_user_id()
    and public.current_user_has_permission('ai.use')
  );

create policy ai_messages_select on public.ai_messages for select to authenticated
  using (
    public.current_user_has_permission('ai.use')
    and exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.user_id = public.current_app_user_id()
    )
  );
create policy ai_messages_insert on public.ai_messages for insert to authenticated
  with check (
    public.current_user_has_permission('ai.use')
    and exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.user_id = public.current_app_user_id()
    )
  );
create policy ai_messages_update on public.ai_messages for update to authenticated
  using (
    public.current_user_has_permission('ai.use')
    and exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.user_id = public.current_app_user_id()
    )
  )
  with check (
    public.current_user_has_permission('ai.use')
    and exists (
      select 1 from public.ai_conversations c
      where c.id = ai_messages.conversation_id
        and c.user_id = public.current_app_user_id()
    )
  );

create policy ai_reports_select on public.ai_generated_reports for select to authenticated
  using (
    public.current_user_has_permission('ai.use')
    or public.current_user_has_permission('reports.view')
  );
create policy ai_reports_insert on public.ai_generated_reports for insert to authenticated
  with check (public.current_user_has_permission('ai.use'));
create policy ai_reports_update on public.ai_generated_reports for update to authenticated
  using (public.current_user_has_permission('reports.generate'))
  with check (public.current_user_has_permission('reports.generate'));
