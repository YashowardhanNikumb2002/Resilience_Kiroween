-- Task 0.12: the health check's database call (design "Keep-alive and health check").
-- GET /api/health calls this as a signed-out visitor, so it proves the API and the database answer.
-- It reads no table and returns a constant. It is the only function signed-out visitors may call;
-- the database check in supabase/tests/01_rls_enabled.test.sql allows exactly this one.
create function public.health_ping()
returns text
language sql
stable
security invoker
set search_path = ''
as $$ select 'ok'::text $$;

revoke all on function public.health_ping() from public, authenticated;
grant execute on function public.health_ping() to anon;
