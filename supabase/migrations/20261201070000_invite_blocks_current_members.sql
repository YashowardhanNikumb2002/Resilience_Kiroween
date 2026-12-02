-- invite_member(): no link for someone who is already in a care circle.
--
-- One person is in one care circle at a time for now (the app shows one circle per person, and
-- has no circle switcher). So an invite is refused when the email belongs to an account with an
-- active membership: in this circle, or in another one. A removed member (removed_at set) can be
-- invited again. An email with no account yet can be invited.
--
-- The check runs after the owner check, so only an owner can ask. It does tell the owner that an
-- email is in a circle; that is the wording the team asked for ("part of another care circle").
-- The hints are mapped to fixed screen texts in src/server/member-api.ts and never forwarded.
create or replace function public.invite_member(p_circle_id uuid, p_role public.circle_role, p_email text)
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
  if exists (
    select 1
      from auth.users u
      join public.memberships m on m.user_id = u.id and m.removed_at is null
     where lower(btrim(coalesce(u.email, ''))) = v_email
       and m.circle_id = p_circle_id
  ) then
    raise exception 'This person is already in your care circle.'
      using errcode = '22023', hint = 'member_in_this_circle';
  end if;
  if exists (
    select 1
      from auth.users u
      join public.memberships m on m.user_id = u.id and m.removed_at is null
     where lower(btrim(coalesce(u.email, ''))) = v_email
       and m.circle_id <> p_circle_id
  ) then
    raise exception 'This person is part of another care circle.'
      using errcode = '22023', hint = 'member_in_other_circle';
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
