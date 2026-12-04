-- Turns owner sign-up ON (OD-40; Yash, 2026-12-03, for the public demo). This reverses the
-- 2026-12-02 decision to keep it off (docs/decisions/owner-signup-public-demo-2026-12-02.md).
--
-- It is one of two switches. The /sign-up page also needs OWNER_SIGNUP_ENABLED=true in the Netlify
-- environment. With both on, anyone can create an account and one care circle: the Before User
-- Created hook lets an owner sign-up through without an invite code (see 20261128030000_owner_signup.sql).
-- An account with no circle sees no record. create_circle() allows one circle per account.
--
-- To turn it off again, push a new migration that returns `select false` (copy the body below), and
-- unset OWNER_SIGNUP_ENABLED. Accounts already created stay.
create or replace function public.owner_signup_settings()
returns table (allow_owner_signup boolean)
language sql
stable
set search_path = ''
as $$ select true $$;
revoke all on function public.owner_signup_settings() from public, anon, authenticated;
