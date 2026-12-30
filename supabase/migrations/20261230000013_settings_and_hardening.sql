-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0013: Settings workspace and hardening
-- Blueprint refs: 4.16 Settings and audit logs
-- Creates:
--   * settings.manage authority over system_settings (with updated_by stamp)
--   * custom service type management with protected platform keys
--   * notification-settings-aware task assignment trigger
--   * permission-scoped AI runtime settings reader
-- ============================================================================

-- ---------------------------------------------------------------------------
-- system_settings: settings.manage may insert/update and must stamp updated_by
-- ---------------------------------------------------------------------------
drop policy if exists system_settings_insert_system_config on public.system_settings;
drop policy if exists system_settings_update_system_config on public.system_settings;

create policy system_settings_insert_settings_manage
  on public.system_settings for insert to authenticated
  with check (
    public.current_user_has_permission('settings.manage')
    and updated_by = public.current_app_user_id()
  );

create policy system_settings_update_settings_manage
  on public.system_settings for update to authenticated
  using (public.current_user_has_permission('settings.manage'))
  with check (
    public.current_user_has_permission('settings.manage')
    and updated_by = public.current_app_user_id()
  );

-- ---------------------------------------------------------------------------
-- Service types: read for settings viewers; custom CRUD for settings.manage.
-- Platform-seeded service types keep their non-null system_key and cannot be
-- deleted; the key itself can never be set or changed by application sessions.
-- ---------------------------------------------------------------------------
create unique index if not exists service_types_name_lower_unique
  on public.service_types (lower(name));

create or replace function public.protect_service_type_key()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.system_key is not null then
      raise exception 'Service type system keys are managed by the platform.';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.system_key is distinct from old.system_key then
      raise exception 'Service type system keys cannot be changed.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_service_type_key() from public, anon, authenticated;

drop trigger if exists service_types_protect_key on public.service_types;
create trigger service_types_protect_key
  before insert or update on public.service_types
  for each row execute function public.protect_service_type_key();

grant select, insert, update, delete on public.service_types to authenticated;

create policy service_types_select_settings_view
  on public.service_types for select to authenticated
  using (public.current_user_has_permission('settings.view'));

create policy service_types_insert_settings_manage
  on public.service_types for insert to authenticated
  with check (public.current_user_has_permission('settings.manage'));

create policy service_types_update_settings_manage
  on public.service_types for update to authenticated
  using (public.current_user_has_permission('settings.manage'))
  with check (public.current_user_has_permission('settings.manage'));

create policy service_types_delete_settings_manage
  on public.service_types for delete to authenticated
  using (
    public.current_user_has_permission('settings.manage')
    and system_key is null
  );

-- ---------------------------------------------------------------------------
-- Task assignment notifications respect notification_settings.
-- Default is enabled when the setting row is absent or malformed.
-- ---------------------------------------------------------------------------
create or replace function public.notify_on_task_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  if new.assigned_to is not null and (
    tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to
  ) then
    v_enabled := true;
    select coalesce((s.setting_value ->> 'task_assignment_enabled') <> 'false', true)
      into v_enabled
    from public.system_settings s
    where s.setting_key = 'notification_settings';
    v_enabled := coalesce(v_enabled, true);

    if v_enabled then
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
  end if;
  return new;
end;
$$;

revoke all on function public.notify_on_task_assignment() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Permission-scoped AI runtime settings (only the allow-listed ai_settings key)
-- ---------------------------------------------------------------------------
create or replace function public.get_ai_runtime_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.setting_value from public.system_settings s where s.setting_key = 'ai_settings'),
    '{}'::jsonb
  )
  where public.current_user_has_permission('ai.use');
$$;

revoke all on function public.get_ai_runtime_settings() from public, anon;
grant execute on function public.get_ai_runtime_settings() to authenticated, service_role;
