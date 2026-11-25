-- Task 1.4 (database half): invite-only sign-up (OD-39), a profile row for every new account,
-- and onboarding progress (R1.1, R1.6, R1.8; design "onboarding_progress").

-- ---------------------------------------------------------------------------------------------
-- 1. Invite-only sign-up (OD-39). Supabase Auth calls this before it creates an account
--    (Before User Created hook, registered in supabase/config.toml locally and under
--    Authentication > Hooks on the hosted project). A sign-up passes its invite code as
--    `invite_code` in its user metadata. Without a valid code (not used, cancelled or expired)
--    the sign-up is refused and no account is created.
--    Accounts created by our own scripts through the admin API (`npm run demo:reset`, the test
--    harness) set `app_metadata.resilience_seed = true`. A normal sign-up cannot set app
--    metadata, so this cannot be copied by a visitor.
--    The code is only checked here. Joining the circle is still done by accept_invitation().
-- ---------------------------------------------------------------------------------------------
create function public.hook_require_invite(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text := event -> 'user' -> 'user_metadata' ->> 'invite_code';
begin
  if coalesce(event -> 'user' -> 'app_metadata' ->> 'resilience_seed', '') = 'true' then
    return '{}'::jsonb;
  end if;
  if v_code is not null and exists (
    select 1 from public.invitations i
    where i.code_hash = encode(sha256(convert_to(v_code, 'UTF8')), 'hex')
      and i.accepted_at is null
      and i.cancelled_at is null
      and i.expires_at > now()
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'You need a valid invite link to create an account. Ask the owner of your care circle for one.'
  ));
end;
$$;
-- Only Supabase Auth may call the hook, never a visitor or a signed-in person through the API.
revoke all on function public.hook_require_invite(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_require_invite(jsonb) to supabase_auth_admin;

-- ---------------------------------------------------------------------------------------------
-- 2. Every new account gets its user_profiles row (decision 5 of task 1.1). The display name
--    comes from the sign-up's `display_name` metadata, or the part of the email before the @.
-- ---------------------------------------------------------------------------------------------
create function public.create_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.user_profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Member'
    ), 80)
  )
  on conflict (id) do nothing;
  return null;
end;
$$;
revoke all on function public.create_user_profile() from public, anon, authenticated;
create trigger create_user_profile
  after insert on auth.users
  for each row execute function public.create_user_profile();

-- ---------------------------------------------------------------------------------------------
-- 3. Onboarding progress. Keyed by person, not by circle, so someone in two circles completes it
--    once (design). Each person reads only their own rows and writes only through the function.
--    Access to circle data never depends on it (task 1.4 done-when): no policy reads this table.
-- ---------------------------------------------------------------------------------------------
create type public.onboarding_part as enum (
  'understand_change', 'support_a_choice', 'notice_context', 'coordinate_care'
);

create table public.onboarding_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  part_key public.onboarding_part not null,
  completed_at timestamptz not null default now(),
  primary key (user_id, part_key)
);

revoke all on public.onboarding_progress from anon, authenticated;
grant select on public.onboarding_progress to authenticated;
alter table public.onboarding_progress enable row level security;
alter table public.onboarding_progress force row level security;
create policy onboarding_progress_select on public.onboarding_progress
  for select to authenticated using (user_id = (select auth.uid()));

-- Marks one part done for the signed-in person. Reopening a part later keeps the first time (R1.8).
create function public.complete_onboarding_part(p_part public.onboarding_part)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    perform public.access_denied('not_signed_in');
  end if;
  insert into public.onboarding_progress (user_id, part_key)
    values ((select auth.uid()), p_part)
    on conflict (user_id, part_key) do nothing;
end;
$$;

-- True when the signed-in person has finished all four parts. Used by the proxy (src/proxy.ts).
create function public.my_onboarding_complete()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    select count(*) from public.onboarding_progress o where o.user_id = (select auth.uid())
  ) = 4;
$$;

revoke all on function public.complete_onboarding_part(public.onboarding_part) from public, anon;
revoke all on function public.my_onboarding_complete() from public, anon;
grant execute on function public.complete_onboarding_part(public.onboarding_part) to authenticated;
grant execute on function public.my_onboarding_complete() to authenticated;
