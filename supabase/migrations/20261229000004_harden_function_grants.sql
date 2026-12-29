-- ============================================================================
-- Oreyo Church Admin Hub - Migration 0004: Harden function execution grants
-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default. Revoke that
-- default for helper/trigger functions and expose server_time() only to
-- authenticated and service_role sessions.
-- ============================================================================

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.server_time() from public, anon;
grant execute on function public.server_time() to authenticated, service_role;

revoke all on function public.current_app_user_id() from public, anon;
revoke all on function public.current_user_has_permission(text) from public, anon;
grant execute on function public.current_app_user_id() to authenticated, service_role;
grant execute on function public.current_user_has_permission(text) to authenticated, service_role;

revoke all on function public.audit_trigger_function() from public, anon, authenticated;
revoke all on function public.record_auth_event(text) from public, anon;
grant execute on function public.record_auth_event(text) to authenticated, service_role;
