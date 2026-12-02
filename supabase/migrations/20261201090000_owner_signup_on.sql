-- Owner sign-up switched on (task 1.4b, OD-40; R2.4). 20261128030000 added the switch off, so
-- "turning it on is one reviewed change: the line in owner_signup_settings(), plus
-- OWNER_SIGNUP_ENABLED for the /sign-up page". This is that line. Decided 2026-12-01: Yash agreed,
-- as reported by Suchith; Nishita to confirm OD-28's concern on the pull request.
-- What it opens: anyone can create an owner account and one care circle (create_circle() allows at
-- most one per account). The account sees nothing else. Members still join only by invite.
-- The /sign-up page also needs OWNER_SIGNUP_ENABLED=true in the hosting settings (Netlify).
-- Still open in OD-40: abuse limits beyond Supabase's built-in rate limits (bot protection, email
-- confirmation on hosted).
create or replace function public.owner_signup_settings()
returns table (allow_owner_signup boolean)
language sql
stable
set search_path = ''
as $$ select true $$;
revoke all on function public.owner_signup_settings() from public, anon, authenticated;
