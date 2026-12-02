-- reset_demo() failed once any handoff in the demo circle was submitted: deleting the old circle
-- cascades to its handoffs, and handoffs_freeze() refuses to delete a submitted one ("A submitted
-- handoff cannot be removed."). So after one judge or one end-to-end run signed a handoff, the
-- demo could not be reset again (found by the Playwright run for task 6.4).
-- * handoffs_freeze(): a DELETE is allowed only while reset_demo() runs. reset_demo() sets the
--   transaction-local setting app.demo_reset, and the check also requires that the statement does
--   not run as a client role (anon or authenticated), so a signed-in person cannot use it. Updates
--   to a submitted handoff are refused as before. Otherwise unchanged from 20261126231000.
-- * reset_demo(): sets app.demo_reset just before it removes the old demo circle. Otherwise
--   unchanged from 20261202010000_reset_demo_overnight_shift.sql (the latest version).
create or replace function public.handoffs_freeze()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft'
       and not (coalesce(current_setting('app.demo_reset', true), '') = 'on'
                and current_user not in ('anon', 'authenticated')) then
      raise exception 'A submitted handoff cannot be removed.' using errcode = '42501', hint = 'handoff_submitted';
    end if;
    return old;
  end if;
  if old.status <> 'draft' then
    raise exception 'A submitted handoff cannot be changed. Add an addendum instead.'
      using errcode = '42501', hint = 'handoff_submitted';
  end if;
  return new;
end;
$$;
revoke all on function public.handoffs_freeze() from public, anon, authenticated;

create or replace function public.reset_demo(p_seed jsonb, p_user_ids jsonb)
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
  v_template uuid;
  v_task jsonb;
  v_order integer := 0;
  v_tz text := p_seed -> 'circle' ->> 'time_zone';
  v_day integer;
  v_date date;
  v_shift jsonb;
  v_shift_id uuid;
  v_who uuid;
  v_task_name text;
  v_task_id uuid;
  v_avail jsonb;
  v_intake jsonb;
begin
  if v_name is null or v_key is null or v_owner is null then
    raise exception 'The seed needs a circle name, a circle key and an owner.' using errcode = '22023';
  end if;

  -- 1. Remove the old demo circle. Memberships, invitations, consents, the profile and care
  --    instructions go with it. Audit and history entries stay (see header).
  --    Submitted handoffs may go only here (handoffs_freeze() reads this setting).
  perform set_config('app.demo_reset', 'on', true);
  delete from public.care_circles where demo_key = v_key and is_demo;
  perform set_config('app.demo_reset', 'off', true);

  -- 2. The circle and its members.
  insert into public.care_circles (name, demo_key, time_zone, created_by)
    values (v_name, v_key, p_seed -> 'circle' ->> 'time_zone', v_owner)
    returning id into v_circle;

  for v_member in select * from jsonb_array_elements(p_seed -> 'members') loop
    insert into public.user_profiles (id, display_name)
      values ((p_user_ids ->> (v_member ->> 'key'))::uuid, v_member ->> 'display_name')
      on conflict (id) do update set display_name = excluded.display_name;
    insert into public.memberships (
      circle_id, user_id, role, can_verify_medication, invited_by,
      preferred_name, relationship_to_person, photo_placeholder_key
    ) values (
      v_circle,
      (p_user_ids ->> (v_member ->> 'key'))::uuid,
      (v_member ->> 'role')::public.circle_role,
      (v_member ->> 'role') in ('owner', 'family_caregiver'),
      case when v_member ->> 'role' = 'owner' then null else v_owner end,
      v_member ->> 'preferred_name',
      v_member ->> 'relationship_to_person',
      v_member ->> 'photo_placeholder_key'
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

  -- 6. The daily routine (seed v2, part 1). One active template and its tasks, written as the
  --    owner. The template insert writes one `routine_template_saved` audit entry. A medication
  --    task is a reminder only: no dose in its name and no due time, even if the seed gives one
  --    (S-4, review on #53).
  if p_seed ? 'routine' then
    insert into public.routine_templates (circle_id, name, is_active, created_by, source_type)
      values (v_circle, p_seed -> 'routine' ->> 'name', true, v_owner, 'seed')
      returning id into v_template;
    for v_task in select * from jsonb_array_elements(p_seed -> 'routine' -> 'tasks') loop
      v_order := v_order + 1;
      insert into public.task_definitions (
        circle_id, template_id, name, time_group, due_time, is_medication_related, category,
        sort_order, created_by, source_type
      ) values (
        v_circle, v_template,
        v_task ->> 'name',
        (v_task ->> 'time_group')::public.task_time_group,
        case when coalesce((v_task ->> 'is_medication_related')::boolean, false) then null
             else (v_task ->> 'due_time')::time end,
        coalesce((v_task ->> 'is_medication_related')::boolean, false),
        coalesce(v_task ->> 'category', 'other')::public.task_category,
        v_order, v_owner, 'seed'
      );
    end loop;
  end if;
  -- 6b. The schedule (seed v2, part 2; task 3.11, OD-44). Shifts around the day of the reset, in the
  --     circle's time zone, each with its caregiver and tasks, and each caregiver's availability.
  --     Written as the seed, like the routine. Task names must match the routine's.
  if p_seed ? 'schedule' then
    if v_template is null then
      raise exception 'The seed schedule needs a routine to take its tasks from.' using errcode = '22023';
    end if;
    for v_day in -((p_seed -> 'schedule' ->> 'days_before')::int)..((p_seed -> 'schedule' ->> 'days_after')::int) loop
      v_date := (now() at time zone v_tz)::date + v_day;
      for v_shift in select * from jsonb_array_elements(p_seed -> 'schedule' -> 'shifts') loop
        if extract(isodow from v_date)::int = any (select jsonb_array_elements_text(v_shift -> 'isodow')::int) then
          v_who := (p_user_ids ->> (v_shift ->> 'caregiver'))::uuid;
          if v_who is null then
            raise exception 'The seed schedule names a caregiver who is not in the seed.' using errcode = '22023';
          end if;
          insert into public.shifts (circle_id, shift_date, starts_at, ends_at, label, created_by, source_type)
            values (
              v_circle, v_date,
              (v_date + (v_shift ->> 'start')::time) at time zone v_tz,
              -- An end time that is not after the start time is on the next day (overnight).
              (v_date + case when (v_shift ->> 'end')::time <= (v_shift ->> 'start')::time
                             then 1 else 0 end + (v_shift ->> 'end')::time) at time zone v_tz,
              v_shift ->> 'label', v_owner, 'seed'
            )
            returning id into v_shift_id;
          insert into public.shift_assignments (shift_id, circle_id, user_id)
            values (v_shift_id, v_circle, v_who);
          if v_shift ? 'prep' then
            insert into public.shift_prep_tasks (circle_id, shift_id, lead_minutes, friendly_line, created_by, source_type)
              values (
                v_circle, v_shift_id,
                coalesce((v_shift -> 'prep' ->> 'lead_minutes')::int, 10),
                v_shift -> 'prep' ->> 'friendly_line', v_owner, 'seed'
              );
          end if;
          for v_task_name in select jsonb_array_elements_text(v_shift -> 'tasks') loop
            select d.id into v_task_id from public.task_definitions d
             where d.circle_id = v_circle and d.template_id = v_template and d.name = v_task_name;
            if v_task_id is null then
              raise exception 'The seed schedule names a task that is not in the routine.' using errcode = '22023';
            end if;
            insert into public.shift_tasks (circle_id, shift_id, task_definition_id, created_by, source_type)
              values (v_circle, v_shift_id, v_task_id, v_owner, 'seed');
          end loop;
        end if;
      end loop;
    end loop;
    for v_avail in select * from jsonb_array_elements(p_seed -> 'schedule' -> 'availability') loop
      v_who := (p_user_ids ->> (v_avail ->> 'member'))::uuid;
      if v_who is null then
        raise exception 'The seed availability names someone who is not in the seed.' using errcode = '22023';
      end if;
      insert into public.caregiver_availability (circle_id, member_id, days_and_hours, limits, created_by, source_type)
        values (
          v_circle, v_who,
          jsonb_build_array(jsonb_build_object('days', v_avail -> 'days', 'from', v_avail ->> 'from', 'to', v_avail ->> 'to')),
          v_avail ->> 'limits', v_who, 'seed'
        );
    end loop;
  end if;
  -- 6c. Step 1 of the intake, already sent by the owner (review on #113). Only the four step 1
  --     sections are accepted, so step 2 stays open in the demo.
  if p_seed ? 'intake' then
    for v_intake in select * from jsonb_array_elements(p_seed -> 'intake') loop
      if v_intake ->> 'section' not in
           ('identity_connection', 'daily_support', 'hearing_vision', 'stressful_situations') then
        raise exception 'The seed intake has a section that is not in step 1.' using errcode = '22023';
      end if;
      insert into public.intake_forms (
        circle_id, section, answers, status, submitted_at, created_by, updated_by, source_type
      ) values (
        v_circle,
        (v_intake ->> 'section')::public.intake_section,
        coalesce(v_intake -> 'answers', '{}'::jsonb),
        'submitted', now(), v_owner, v_owner, 'seed'
      );
    end loop;
  end if;
  -- 7. One marker, so the log shows where this demo state starts.
  perform public.write_audit(v_circle, 'demo_seeded', 'care_circles', v_circle,
    jsonb_build_object('seed_version', (p_seed ->> 'seed_version')::int), null);
  return v_circle;
end;
$$;
