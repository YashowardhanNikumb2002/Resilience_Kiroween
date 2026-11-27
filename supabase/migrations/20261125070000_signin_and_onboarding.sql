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
--    One code creates at most one account (R2.4, risk R-12; Suchith's review of #33). The first
--    sign-up with a code claims the invite (`claimed_by`). Later sign-ups with the same code are
--    refused while that account exists. If the claiming sign-up never produced an account (Auth
--    failed after the hook ran), the claim is stale and the next sign-up may take it over.
--    `claimed_by` has no foreign key, because the hook runs before the account exists.
--    Joining the circle is still done by accept_invitation(), and only the claiming account may
--    accept a claimed invite.
--    Each invite is also locked to the email address the owner enters (Yash, 2026-11-25, option
--    B). Only a SHA-256 hash of the lower-cased address is kept, like the code, because the
--    design keeps no email column. The hook and accept_invitation() both require the account's
--    email to match. Email is not confirmed (OD-28 sends no email), so this stops someone who
--    finds a link but does not know the invitee's address; it does not stop someone who has both.
--    An invite with no email hash (none can be created after this migration) is refused.
-- ---------------------------------------------------------------------------------------------
alter table public.invitations
  add column claimed_by uuid,
  add column claimed_at timestamptz,
  add column email_hash text,
  add constraint invitations_claimed_pair check ((claimed_by is null) = (claimed_at is null));

-- invite_member (from task 1.5) now takes the invitee's email address.
drop function public.invite_member(uuid, public.circle_role);
create function public.invite_member(p_circle_id uuid, p_role public.circle_role, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if p_role not in ('owner', 'family_caregiver', 'professional_helper') then
    raise exception 'Choose owner, family caregiver or professional helper.'
      using errcode = '22023', hint = 'role_not_invitable';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(v_email) > 254 then
    raise exception 'Enter the email address of the person you are inviting.'
      using errcode = '22023', hint = 'email_invalid';
  end if;
  -- Two random UUIDs give about 244 random bits.
  v_code := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.invitations (circle_id, role, code_hash, email_hash, invited_by, expires_at)
  values (
    p_circle_id,
    p_role,
    encode(sha256(convert_to(v_code, 'UTF8')), 'hex'),
    encode(sha256(convert_to(v_email, 'UTF8')), 'hex'),
    (select auth.uid()),
    now() + interval '7 days'
  );
  return v_code;
end;
$$;
revoke all on function public.invite_member(uuid, public.circle_role, text) from public, anon;
grant execute on function public.invite_member(uuid, public.circle_role, text) to authenticated;

create function public.hook_require_invite(event jsonb)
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
-- Only Supabase Auth may call the hook, never a visitor or a signed-in person through the API.
revoke all on function public.hook_require_invite(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_require_invite(jsonb) to supabase_auth_admin;

-- accept_invitation (from task 1.5), changed for OD-39:
--  * the account's email must match the one the owner entered (option B);
--  * a claimed invite can be accepted only by the account that claimed it, while it exists;
--  * the plain code is removed from the accepting person's user metadata, because
--    `invitations` keeps only a hash (Suchith's review of #33). The access token still holds it
--    until the session refreshes, so the invite screen refreshes the session after joining.
-- Unknown, used, cancelled, expired, other-email, claimed and no-longer-owner codes all get the
-- same message.
create or replace function public.accept_invitation(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_inv public.invitations%rowtype;
begin
  if v_user is null then
    perform public.access_denied('not_signed_in');
  end if;
  select * into v_inv from public.invitations
    where code_hash = encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex')
    for update;
  if not found then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023', hint = 'invite_unknown';
  end if;
  if v_inv.accepted_at is not null or v_inv.cancelled_at is not null or v_inv.expires_at <= now() then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023',
            hint = case when v_inv.accepted_at is not null then 'invite_used'
                        when v_inv.cancelled_at is not null then 'invite_cancelled'
                        else 'invite_expired' end;
  end if;
  if v_inv.email_hash is null or v_inv.email_hash is distinct from (
       select encode(sha256(convert_to(lower(btrim(coalesce(u.email, ''))), 'UTF8')), 'hex')
       from auth.users u where u.id = v_user) then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023', hint = 'invite_other_email';
  end if;
  -- The sender must still be an active owner (from 1.5, review on #23).
  if not exists (select 1 from public.memberships m
                 where m.circle_id = v_inv.circle_id and m.user_id = v_inv.invited_by
                   and m.removed_at is null and m.role = 'owner') then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023', hint = 'invite_sender_not_owner';
  end if;
  if v_inv.claimed_by is not null and v_inv.claimed_by <> v_user
     and exists (select 1 from auth.users u where u.id = v_inv.claimed_by) then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023', hint = 'invite_claimed';
  end if;
  if exists (select 1 from public.memberships m
             where m.circle_id = v_inv.circle_id and m.user_id = v_user and m.removed_at is null) then
    raise exception 'You are already in this care circle.' using errcode = '23505', hint = 'already_member';
  end if;
  insert into public.memberships (circle_id, user_id, role, can_verify_medication, invited_by)
  values (v_inv.circle_id, v_user, v_inv.role,
          v_inv.role in ('owner', 'family_caregiver'), v_inv.invited_by);
  update public.invitations set accepted_by = v_user, accepted_at = now() where id = v_inv.id;
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'invite_code'
    where id = v_user and raw_user_meta_data ? 'invite_code';
  return v_inv.circle_id;
end;
$$;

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
