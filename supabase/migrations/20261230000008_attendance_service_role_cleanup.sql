-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0008: Attendance maintenance cleanup
-- Allows the server-only service_role key to delete attendance records during
-- trusted test-fixture or maintenance cleanup, without weakening the lock for
-- application sessions. Application sessions (authenticated) can never use
-- service_role; all other rules of the lock trigger are unchanged.
-- ============================================================================

create or replace function public.enforce_attendance_record_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_session_id uuid;
begin
  if tg_op = 'DELETE'
     and (
       coalesce((select auth.role()), '') = 'service_role'
       or current_setting('role', true) = 'service_role'
     ) then
    return old;
  end if;

  if tg_op = 'DELETE' then
    v_session_id := old.service_session_id;
  else
    v_session_id := new.service_session_id;
  end if;

  select s.attendance_status into v_status
  from public.service_sessions s
  where s.id = v_session_id;

  if v_status is null then
    raise exception 'The service session could not be found.';
  end if;
  if v_status not in ('draft', 'submitted') then
    raise exception 'This attendance register is locked because the session is complete or cancelled.';
  end if;

  if tg_op = 'UPDATE' then
    if new.service_session_id <> old.service_session_id
       or new.person_id <> old.person_id
       or new.recorded_by is distinct from old.recorded_by
       or new.entry_method <> old.entry_method
       or new.batch_id is distinct from old.batch_id
       or new.created_at <> old.created_at then
      raise exception 'Attendance record identity, person, recorder and entry method cannot be changed.';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_attendance_record_lock() from public, anon, authenticated;
