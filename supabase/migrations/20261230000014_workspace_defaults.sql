-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0014: Workspace defaults reader
-- Blueprint refs: 4.16 Settings; 4.9 Attendance; 4.12 Foundation School
-- Exposes only the non-sensitive attendance and Foundation School default
-- settings to active application users so forms can prefill correctly without
-- granting read access to the full system_settings table.
-- ============================================================================

create or replace function public.get_workspace_defaults()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'attendance', coalesce(
      (
        select s.setting_value
        from public.system_settings s
        where s.setting_key = 'attendance_settings'
      ),
      '{}'::jsonb
    ),
    'foundation_school', coalesce(
      (
        select s.setting_value
        from public.system_settings s
        where s.setting_key = 'foundation_school_settings'
      ),
      '{}'::jsonb
    )
  )
  where public.current_app_user_id() is not null;
$$;

revoke all on function public.get_workspace_defaults() from public, anon;
grant execute on function public.get_workspace_defaults() to authenticated, service_role;
