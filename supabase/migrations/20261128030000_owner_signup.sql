-- Task 1.4b (OD-40, P1, proposed): owner sign-up and circle creation. Changes OD-28 and OD-39.
--
-- 1. The Before User Created hook also lets through a sign-up that says it is an owner sign-up
--    (`signup_kind = 'owner'` in the sign-up's user metadata). Every other sign-up still needs a
--    valid invite code. Anyone can type that metadata, so this IS open sign-up for owners: the
--    only thing it creates is an account with no circle and no access to any record.
-- 2. create_circle() is the only way to make a circle. It creates the circle and the caller's
--    owner membership in one transaction, at most one circle per account, and writes an audit entry.
-- 3. Both are OFF until the team turns them on (review on #40). owner_signup_settings() holds
--    `allow_owner_signup = false`, as feature_settings() does for medication entry. Merging this
--    migration therefore opens nothing on hosted. Turning it on is one reviewed change: the line in
--    owner_signup_settings(), plus OWNER_SIGNUP_ENABLED for the /sign-up page.
-- Abuse limits beyond Supabase's built-in rate limits (circle cap, bot protection, email
-- confirmation) are still open in OD-40.

alter type public.audit_action add value if not exists 'circle_created';

-- The switch. Nobody can call it directly: the hook and create_circle() run as their owner.
create function public.owner_signup_settings()
returns table (allow_owner_signup boolean)
language sql
stable
set search_path = ''
as $$ select false $$;

revoke all on function public.owner_signup_settings() from public, anon, authenticated;

-- Same body as in 20261125070000_signin_and_onboarding.sql (including the invite email check),
-- plus the owner branch. If that hook changes, change this copy too.
create or replace function public.hook_require_invite(event jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code text := event -> 'user' -> 'user_metadata' ->> 'invite_code';
  v_user uuid := nullif(event -> 'user' ->> 'id', '')::uuid;
  v_email text := lower(btrim(coalesce(event -> 'user' ->> 'email', '')));
  v_inv public.invitations%rowtype;
begin
  if coalesce(event -> 'user' -> 'app_metadata' ->> 'resilience_seed', '') = 'true' then
    return '{}'::jsonb;
  end if;
  -- Owner sign-up (OD-40): an account with no circle. It gains access only through create_circle().
  -- Off until the team turns it on: then this falls through to the invite check below.
  if coalesce(event -> 'user' -> 'user_metadata' ->> 'signup_kind', '') = 'owner'
     and (select s.allow_owner_signup from public.owner_signup_settings() s) then
    return '{}'::jsonb;
  end if;
  if v_code is not null and v_user is not null then
    select * into v_inv from public.invitations i
      where i.code_hash = encode(sha256(convert_to(v_code, 'UTF8')), 'hex')
        and i.accepted_at is null
        and i.cancelled_at is null
        and i.expires_at > now()
        and i.email_hash = encode(sha256(convert_to(v_email, 'UTF8')), 'hex')
      for update;
    if found and (v_inv.claimed_by is null
                  or v_inv.claimed_by = v_user
                  or not exists (select 1 from auth.users u where u.id = v_inv.claimed_by)) then
      update public.invitations set claimed_by = v_user, claimed_at = now() where id = v_inv.id;
      return '{}'::jsonb;
    end if;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'You need a valid invite link to create an account, and the email address the owner entered for you. Ask the owner of your care circle.'
  ));
end;
$$;
revoke all on function public.hook_require_invite(jsonb) from public, anon, authenticated;
grant execute on function public.hook_require_invite(jsonb) to supabase_auth_admin;

create function public.create_circle(p_name text, p_time_zone text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_circle uuid;
begin
  if v_user is null then
    perform public.access_denied('not_signed_in');
  end if;
  if not (select s.allow_owner_signup from public.owner_signup_settings() s) then
    raise exception 'Starting a care circle is not open yet.'
      using errcode = '22023', hint = 'owner_signup_off';
  end if;
  if length(v_name) not between 1 and 80 then
    raise exception 'Enter a name for the care circle, up to 80 characters.'
      using errcode = '22023', hint = 'circle_name_invalid';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone) then
    raise exception 'Choose a time zone from the list.'
      using errcode = '22023', hint = 'time_zone_invalid';
  end if;
  -- One circle per account while this is a public demo. Two calls at the same moment would both
  -- pass the check below, so the second waits here for the first to finish (review on #40).
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_user::text));
  if exists (select 1 from public.care_circles c where c.created_by = v_user) then
    raise exception 'You already created a care circle.'
      using errcode = '23505', hint = 'circle_limit';
  end if;
  insert into public.care_circles (name, time_zone, created_by)
  values (v_name, p_time_zone, v_user)
  returning id into v_circle;
  insert into public.memberships (circle_id, user_id, role, can_verify_medication)
  values (v_circle, v_user, 'owner', true);
  -- Metadata holds keys only, never the circle name.
  perform public.write_audit(v_circle, 'circle_created', 'care_circles', v_circle,
    jsonb_build_object('time_zone', p_time_zone));
  return v_circle;
end;
$$;
revoke all on function public.create_circle(text, text) from public, anon;
grant execute on function public.create_circle(text, text) to authenticated;
