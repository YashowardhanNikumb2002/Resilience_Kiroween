-- Task 1.5: member, invite and consent functions (requirements R2.4 to R2.7, R2.9, E-3, E-5).
--
-- The only write paths for the access tables. Each function:
--   * is SECURITY DEFINER with an empty search_path, and checks the signed-in user and their role
--     inside, because the tables have no write policy for app roles (task 1.1);
--   * writes its audit entry through the triggers from task 1.2, which read the signed-in user;
--   * gives the same answer for "no such record" and "not allowed" (E-3): 'You don't have access.'
--
-- Decisions confirmed by Yash on 2026-11-24:
--   * an invite link lasts 7 days;
--   * an owner may invite an owner, a family caregiver or a professional helper (the clinician
--     login is P1);
--   * when a member is removed, their open invites are cancelled.
--
-- Not here: creating a circle (seed data only, OD-28), the helper's medication grant (later task),
-- a member's own preferred name (P1, R16).

-- Cancelled invites cannot be accepted. remove_member() sets it on the removed member's open
-- invites.
alter table public.invitations add column cancelled_at timestamptz;
alter table public.invitations
  add constraint invitations_not_both check (accepted_at is null or cancelled_at is null);
grant select (cancelled_at) on public.invitations to authenticated;

-- One plain message for every refusal, so a caller learns nothing about records outside their
-- circle (E-3). The hint names the reason. It is NOT private: the API returns `hint` to any
-- caller (review on #23). So a hint must never tell a missing record from a forbidden one:
-- functions use one hint for both (for example 'not_owner_or_no_member'). The screens map
-- hints and error codes to wording in src/content and never show the database message.
create function public.access_denied(p_hint text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'You don''t have access.' using errcode = '42501', hint = p_hint;
end;
$$;
revoke all on function public.access_denied(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- invite_member: the owner creates a one-time link. Returns the code, which is shown once and
-- stored only as a SHA-256 hash.
-- ---------------------------------------------------------------------------------------------
create function public.invite_member(p_circle_id uuid, p_role public.circle_role)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if p_role not in ('owner', 'family_caregiver', 'professional_helper') then
    raise exception 'Choose owner, family caregiver or professional helper.'
      using errcode = '22023', hint = 'role_not_invitable';
  end if;
  -- Two random UUIDs give about 244 random bits.
  v_code := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.invitations (circle_id, role, code_hash, invited_by, expires_at)
  values (
    p_circle_id,
    p_role,
    encode(sha256(convert_to(v_code, 'UTF8')), 'hex'),
    (select auth.uid()),
    now() + interval '7 days'
  );
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- accept_invitation: the signed-in person joins the circle with the invited role. Works once.
-- Unknown, used, cancelled and expired codes all get the same refusal.
-- ---------------------------------------------------------------------------------------------
create function public.accept_invitation(p_code text)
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
  -- The person who sent the invite must still be an active owner. An owner who was removed or
  -- demoted can no longer bring anyone in (review on #23).
  if not exists (select 1 from public.memberships m
                 where m.circle_id = v_inv.circle_id and m.user_id = v_inv.invited_by
                   and m.removed_at is null and m.role = 'owner') then
    raise exception 'This invite link does not work. Ask the owner for a new one.'
      using errcode = '22023', hint = 'invite_sender_not_owner';
  end if;
  if exists (select 1 from public.memberships m
             where m.circle_id = v_inv.circle_id and m.user_id = v_user and m.removed_at is null) then
    raise exception 'You are already in this care circle.' using errcode = '23505', hint = 'already_member';
  end if;

  insert into public.memberships (circle_id, user_id, role, can_verify_medication, invited_by)
  values (v_inv.circle_id, v_user, v_inv.role,
          v_inv.role in ('owner', 'family_caregiver'), v_inv.invited_by);
  update public.invitations set accepted_by = v_user, accepted_at = now() where id = v_inv.id;
  return v_inv.circle_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- remove_member: the owner ends a member's access at once (R2.5). The row stays, so earlier
-- entries stay attributed. The removed member's open invites are cancelled.
-- ---------------------------------------------------------------------------------------------
create function public.remove_member(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
begin
  select * into v_m from public.memberships where id = p_membership_id for update;
  if not found or v_m.removed_at is not null
     or not public.has_role(v_m.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_member');
  end if;
  update public.memberships set removed_at = now(), removed_by = (select auth.uid())
    where id = p_membership_id;
  update public.invitations set cancelled_at = now()
    where circle_id = v_m.circle_id and invited_by = v_m.user_id
      and accepted_at is null and cancelled_at is null;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- change_role: the owner changes an active member's role. The last-owner rule (1.1) still applies.
-- Medication verification follows the role; the helper's separate grant comes in a later task.
-- ---------------------------------------------------------------------------------------------
create function public.change_role(p_membership_id uuid, p_role public.circle_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
begin
  select * into v_m from public.memberships where id = p_membership_id for update;
  if not found or v_m.removed_at is not null
     or not public.has_role(v_m.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_member');
  end if;
  if p_role not in ('owner', 'family_caregiver', 'professional_helper') then
    raise exception 'Choose owner, family caregiver or professional helper.'
      using errcode = '22023', hint = 'role_not_assignable';
  end if;
  update public.memberships
    set role = p_role,
        can_verify_medication = case when p_role in ('owner', 'family_caregiver') then true
                                     else false end
    where id = p_membership_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_consent: the owner records the circle's consent (R2.6, OD-29). A new row replaces the
-- current one, and the old row is revoked in the same transaction, so a circle never has two
-- current consents. p_expected_version is the version of the consent the owner saw (null when
-- none exists yet); a mismatch means someone else saved first (E-5).
-- ---------------------------------------------------------------------------------------------
create function public.save_consent(
  p_circle_id uuid,
  p_expected_version integer,
  p_decision_maker_type public.decision_maker_type,
  p_assent_status public.assent_status,
  p_purpose_care_coordination boolean,
  p_purpose_personalized_guidance boolean,
  p_allow_ai_assistance boolean,
  p_allow_deidentified_trends boolean,
  p_consent_date date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.consents%rowtype;
  v_id uuid;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if p_consent_date is null or p_consent_date > current_date then
    raise exception 'The consent date cannot be in the future.'
      using errcode = '22023', hint = 'consent_date_future';
  end if;
  -- Lock the circle so two owners saving at once queue up instead of both passing the check.
  perform 1 from public.care_circles where id = p_circle_id for update;
  select * into v_current from public.consents
    where circle_id = p_circle_id and revoked_at is null
    order by created_at desc limit 1;
  if v_current.id is distinct from null and p_expected_version is distinct from v_current.version
     or v_current.id is null and p_expected_version is not null then
    raise exception 'This record changed since it was opened.'
      using errcode = 'P0001', hint = 'version_conflict';
  end if;
  if v_current.id is not null then
    update public.consents set revoked_at = now(), version = v_current.version
      where id = v_current.id;
  end if;
  insert into public.consents (
    circle_id, given_by, source_type, decision_maker_type, assent_status, consent_date,
    purpose_care_coordination, purpose_personalized_guidance,
    allow_ai_assistance, allow_deidentified_trends
  ) values (
    p_circle_id, (select auth.uid()), 'caregiver', p_decision_maker_type, p_assent_status,
    p_consent_date, p_purpose_care_coordination, p_purpose_personalized_guidance,
    coalesce(p_allow_ai_assistance, false), coalesce(p_allow_deidentified_trends, false)
  ) returning id into v_id;
  return v_id;
end;
$$;

-- At most one current consent per circle, enforced by the database too.
create unique index consents_one_current on public.consents (circle_id) where revoked_at is null;

-- ---------------------------------------------------------------------------------------------
-- Grants: these five are the only new functions signed-in users may call.
-- ---------------------------------------------------------------------------------------------
revoke all on function public.invite_member(uuid, public.circle_role) from public, anon;
revoke all on function public.accept_invitation(text) from public, anon;
revoke all on function public.remove_member(uuid) from public, anon;
revoke all on function public.change_role(uuid, public.circle_role) from public, anon;
revoke all on function public.save_consent(uuid, integer, public.decision_maker_type,
  public.assent_status, boolean, boolean, boolean, boolean, date) from public, anon;
grant execute on function public.invite_member(uuid, public.circle_role) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.change_role(uuid, public.circle_role) to authenticated;
grant execute on function public.save_consent(uuid, integer, public.decision_maker_type,
  public.assent_status, boolean, boolean, boolean, boolean, date) to authenticated;
