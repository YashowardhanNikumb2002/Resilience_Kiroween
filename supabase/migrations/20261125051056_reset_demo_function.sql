-- Task 1.10, part 2: reset_demo(), the database half of `npm run demo:reset` (R12.1 to R12.3).
--
-- OI-9, option B (decided by Yash 2026-11-25): the reset never deletes audit or history entries.
-- It deletes the demo circle (everything in it cascades) and creates it again under a new id.
-- Old audit and history entries stay, but belong to a circle that no longer exists, so nobody
-- can read them. The audit log keeps its "never changed or deleted" rule with no exceptions.
--
-- Only the service role may call it, from scripts/demo-reset.mjs. The script creates the demo
-- accounts through the Auth API first and passes their ids in. The function runs as one
-- transaction: if any step fails, the old demo stays as it was.

-- A fixed key marks the demo circle, so the reset finds the old circle even if a later seed
-- version renames it (Suchith's review of #27). Only the seed sets it.
alter table public.care_circles add column demo_key text unique
  check (demo_key is null or demo_key ~ '^[a-z0-9-]{1,40}$');

create function public.reset_demo(p_seed jsonb, p_user_ids jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := p_seed -> 'circle' ->> 'name';
  v_key text := p_seed -> 'circle' ->> 'key';
  v_circle uuid;
  v_person uuid;
  v_owner uuid := (p_user_ids ->> 'owner')::uuid;
  v_member jsonb;
  v_field jsonb;
  v_instr jsonb;
begin
  if v_name is null or v_key is null or v_owner is null then
    raise exception 'The seed needs a circle name, a circle key and an owner.' using errcode = '22023';
  end if;

  -- 1. Remove the old demo circle. Memberships, invitations, consents, the profile and care
  --    instructions go with it. Audit and history entries stay (see header).
  delete from public.care_circles where demo_key = v_key and is_demo;

  -- 2. The circle and its members.
  insert into public.care_circles (name, demo_key, time_zone, created_by)
    values (v_name, v_key, p_seed -> 'circle' ->> 'time_zone', v_owner)
    returning id into v_circle;

  for v_member in select * from jsonb_array_elements(p_seed -> 'members') loop
    insert into public.user_profiles (id, display_name)
      values ((p_user_ids ->> (v_member ->> 'key'))::uuid, v_member ->> 'display_name')
      on conflict (id) do update set display_name = excluded.display_name;
    insert into public.memberships (circle_id, user_id, role, can_verify_medication, invited_by)
      values (
        v_circle,
        (p_user_ids ->> (v_member ->> 'key'))::uuid,
        (v_member ->> 'role')::public.circle_role,
        (v_member ->> 'role') in ('owner', 'family_caregiver'),
        case when v_member ->> 'role' = 'owner' then null else v_owner end
      );
  end loop;

  -- 3. Consent, recorded by the owner. AI assistance stays off unless the seed says otherwise.
  insert into public.consents (
    circle_id, given_by, created_by, source_type, decision_maker_type, assent_status, consent_date,
    purpose_care_coordination, purpose_personalized_guidance, allow_ai_assistance,
    allow_deidentified_trends
  ) values (
    v_circle,
    (p_user_ids ->> (p_seed -> 'consent' ->> 'given_by'))::uuid,
    v_owner,
    'seed',
    (p_seed -> 'consent' ->> 'decision_maker_type')::public.decision_maker_type,
    (p_seed -> 'consent' ->> 'assent_status')::public.assent_status,
    current_date,
    (p_seed -> 'consent' ->> 'purpose_care_coordination')::boolean,
    (p_seed -> 'consent' ->> 'purpose_personalized_guidance')::boolean,
    coalesce((p_seed -> 'consent' ->> 'allow_ai_assistance')::boolean, false),
    coalesce((p_seed -> 'consent' ->> 'allow_deidentified_trends')::boolean, false)
  );

  -- 4. The person and their profile.
  insert into public.person_profiles (circle_id, preferred_name, created_by, source_type)
    values (v_circle, p_seed -> 'person' ->> 'preferred_name', v_owner, 'seed')
    returning id into v_person;

  for v_field in select * from jsonb_array_elements(p_seed -> 'profile_fields') loop
    insert into public.profile_fields (
      person_id, circle_id, "group", field_key, value_text, helper_visible, usable_for_guidance,
      review_status, created_by, source_type
    ) values (
      v_person, v_circle,
      (v_field ->> 'group')::public.profile_group,
      v_field ->> 'field_key',
      v_field ->> 'value_text',
      (v_field ->> 'helper_visible')::boolean,
      coalesce((v_field ->> 'usable_for_guidance')::boolean, false),
      'confirmed', v_owner, 'seed'
    );
  end loop;

  -- 5. Care instructions, confirmed by the owner. This is the only way the medication schedule
  --    reference gets in during P0 (OD-35).
  for v_instr in select * from jsonb_array_elements(p_seed -> 'clinician_instructions') loop
    insert into public.clinician_instructions (
      circle_id, kind, title, details, recommended_by, recommended_on,
      confirmed_by, confirmed_at, created_by, source_type
    ) values (
      v_circle,
      (v_instr ->> 'kind')::public.instruction_kind,
      v_instr ->> 'title',
      v_instr ->> 'details',
      v_instr ->> 'recommended_by',
      (v_instr ->> 'recommended_on')::date,
      v_owner, now(), v_owner, 'seed'
    );
  end loop;

  -- 6. One marker, so the log shows where this demo state starts.
  perform public.write_audit(v_circle, 'demo_seeded', 'care_circles', v_circle,
    jsonb_build_object('seed_version', (p_seed ->> 'seed_version')::int), null);
  return v_circle;
end;
$$;

revoke all on function public.reset_demo(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.reset_demo(jsonb, jsonb) to service_role;
