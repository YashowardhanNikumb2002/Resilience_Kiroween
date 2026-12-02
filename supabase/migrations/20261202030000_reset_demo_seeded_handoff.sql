-- The demo's Ruth-to-Noah handoff (task 3.10, conflict 1 option A, Nishita 2026-11-29), written by
-- reset_demo() from the seed's "demo_handoff" section. Until now a fresh demo had no handoff, no
-- task entries and no moments, so Today showed "There is no handoff from the last shift yet."
-- * seed_demo_handoff(): on the author's shift of the seed's day (Ruth's Day shift, the day before
--   the reset) it marks the shift started, writes the task entries and the moments (with their
--   tags and checks), then a submitted handoff the way submit_handoff() builds one: the items from
--   handoff_shift_tasks(), the moment snapshot, a carried-over item for each "add", and the task
--   on the next caregiver's next shift that has not ended (so the walk shows on Noah's coming
--   shift, not on yesterday's). The "Add to profile" note is saved and reaches the profile with
--   the source "handoff", as for a family caregiver. Everything is source_type 'seed' except the
--   profile field, which is 'handoff' as in the app. Times are in the circle's time zone.
--   Callable only from reset_demo() (execute revoked from every client role).
-- * reset_demo(): calls it after the intake. Otherwise unchanged from
--   20261202020000_reset_demo_removes_submitted_handoffs.sql (the latest version).
create or replace function public.seed_demo_handoff(
  p_circle uuid, p_tz text, p_h jsonb, p_user_ids jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid := (p_user_ids ->> (p_h ->> 'author'))::uuid;
  v_date date := (now() at time zone p_tz)::date + coalesce((p_h ->> 'day')::int, -1);
  v_shift public.shifts%rowtype;
  v_next record;
  v_person uuid;
  v_e jsonb;
  v_m jsonb;
  v_c jsonb;
  v_task uuid;
  v_obs uuid;
  v_choices jsonb := '{}'::jsonb;
  v_h uuid := gen_random_uuid();
  v_note uuid := gen_random_uuid();
  v_field uuid;
  v_signed timestamptz;
begin
  if v_author is null then
    raise exception 'The seed handoff names an author who is not in the seed.' using errcode = '22023';
  end if;
  select s.* into v_shift from public.shifts s
    join public.shift_assignments a on a.shift_id = s.id and a.user_id = v_author
   where s.circle_id = p_circle and s.shift_date = v_date and s.label = p_h ->> 'shift_label'
   limit 1;
  if v_shift.id is null then
    raise exception 'The seed handoff needs the author''s shift on its day.' using errcode = '22023';
  end if;
  v_signed := (v_date + (p_h ->> 'signed_at')::time) at time zone p_tz;
  update public.shifts set started_at = starts_at, started_by = v_author where id = v_shift.id;
  -- The task entries the summary comes from.
  for v_e in select * from jsonb_array_elements(p_h -> 'entries') loop
    select d.id into v_task from public.task_definitions d
     where d.circle_id = p_circle and d.name = v_e ->> 'task' and d.is_active
     order by d.sort_order limit 1;
    if v_task is null then
      raise exception 'The seed handoff names a task that is not in the routine.' using errcode = '22023';
    end if;
    insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status,
      support_level, not_done_choices, context_note, created_by, updated_by, source_type)
    values (p_circle, v_task, v_date, v_shift.id, gen_random_uuid(), (v_e ->> 'status')::public.task_status,
      (v_e ->> 'support_level')::public.support_level,
      case when v_e ? 'not_done_choices' then
        (select array_agg(c::public.not_done_choice) from jsonb_array_elements_text(v_e -> 'not_done_choices') c) end,
      v_e ->> 'context_note', v_author, v_author, 'seed');
    if p_h -> 'carry' ? (v_e ->> 'task') then
      v_choices := v_choices || jsonb_build_object(v_task::text, p_h -> 'carry' ->> (v_e ->> 'task'));
    end if;
  end loop;
  -- The moments, with their tags and the things checked.
  for v_m in select * from jsonb_array_elements(p_h -> 'moments') loop
    insert into public.abc_observations (circle_id, client_id, observed_at, source, antecedent, behavior,
      consequence, needs_finishing, outcome, shift_id, tag_keys, created_by, updated_by, source_type)
    values (p_circle, gen_random_uuid(), (v_date + (v_m ->> 'at')::time) at time zone p_tz, 'bar',
      v_m ->> 'antecedent', v_m ->> 'behavior', v_m ->> 'consequence', false,
      (v_m ->> 'outcome')::public.abc_outcome, v_shift.id, array[v_m ->> 'tag'], v_author, v_author, 'seed')
    returning id into v_obs;
    insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values (v_obs, v_m ->> 'tag', p_circle);
    for v_c in select * from jsonb_array_elements(coalesce(v_m -> 'checks', '[]'::jsonb)) loop
      insert into public.abc_cause_checks (observation_id, circle_id, area, item_key, created_by, updated_by, source_type)
      values (v_obs, p_circle, (v_c ->> 'area')::public.cause_check_area, v_c ->> 'item_key', v_author, v_author, 'seed');
    end loop;
  end loop;
  -- The submitted handoff, built as submit_handoff() builds one.
  select * into v_next from public.handoff_next_shift(v_shift.id);
  insert into public.handoffs (id, circle_id, shift_id, client_id, status, coverage_caregiver_id, coverage_date,
    coverage_start, coverage_end, next_caregiver_id, submitted_at, note, signed_initials, signed_at, carry_choices,
    created_by, updated_by, source_type)
  values (v_h, p_circle, v_shift.id, gen_random_uuid(), 'submitted', v_author, v_shift.shift_date,
    v_shift.starts_at, v_shift.ends_at, v_next.caregiver_id, v_signed, p_h ->> 'note', upper(p_h ->> 'initials'),
    v_signed, v_choices, v_author, v_author, 'seed');
  insert into public.handoff_items (handoff_id, circle_id, task_definition_id, task_name, is_medication_related,
    status, support_level, not_done_choices, note, source_task_entry_id, carry_choice)
  select v_h, p_circle, t.task_definition_id, t.task_name, t.is_medication_related, t.status,
         t.support_level, t.not_done_choices, t.note, t.entry_id,
         case when t.unfinished then coalesce(v_choices ->> t.task_definition_id::text,
                                              t.default_choice::text)::public.carry_choice end
    from public.handoff_shift_tasks(v_shift.id) t;
  insert into public.handoff_observations (handoff_id, circle_id, observation_id, observed_at, tag_keys, behavior,
    outcome, needs_finishing, escalation_shown)
  select v_h, p_circle, o.id, o.observed_at,
         coalesce((select array_agg(t.tag_key order by t.tag_key) from public.abc_observation_tags t where t.abc_id = o.id), '{}'),
         o.behavior, o.outcome, o.needs_finishing, o.escalation_shown
    from public.abc_observations o where o.shift_id = v_shift.id;
  -- Dated when Ruth signed, so Today reads "Carried over" with yesterday's time.
  insert into public.carried_over_items (circle_id, handoff_id, handoff_item_id, task_definition_id, task_name, kind,
    state, reason_choices, from_shift_id, created_at)
  select p_circle, v_h, i.id, i.task_definition_id, i.task_name,
         case when i.is_medication_related then 'medication_check'::public.carried_kind else 'todo'::public.carried_kind end,
         'open'::public.carried_state, i.not_done_choices, v_shift.id, v_signed
    from public.handoff_items i
   where i.handoff_id = v_h and i.carry_choice = 'add';
  -- The added task goes on the next caregiver's next shift that has not ended yet.
  insert into public.shift_tasks (circle_id, shift_id, task_definition_id, added_from_handoff_id, created_by,
    updated_by, source_type)
  select p_circle, n.id, i.task_definition_id, v_h, v_author, v_author, 'seed'
    from public.handoff_items i
    cross join lateral (
      select s.id from public.shifts s join public.shift_assignments a on a.shift_id = s.id
       where s.circle_id = p_circle and a.user_id = v_next.caregiver_id and s.ends_at > now()
       order by s.starts_at limit 1) n
   where i.handoff_id = v_h and i.carry_choice = 'add' and i.task_definition_id is not null
  on conflict (shift_id, task_definition_id) do nothing;
  -- "Add to profile": saved by a family caregiver, so it reaches the profile (source "handoff").
  if p_h ? 'profile_note' then
    select id into v_person from public.person_profiles where circle_id = p_circle;
    insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text, helper_visible,
      created_by, updated_by, source_type)
    values (v_person, p_circle, (p_h -> 'profile_note' ->> 'group')::public.profile_group,
      'handoff_note:' || v_note::text, p_h -> 'profile_note' ->> 'text',
      (p_h -> 'profile_note' ->> 'group') <> 'known_context', v_author, v_author, 'handoff')
    returning id into v_field;
    insert into public.handoff_profile_notes (id, circle_id, handoff_id, "group", text, status,
      resulting_profile_field_id, created_by, updated_by, source_type)
    values (v_note, p_circle, v_h, (p_h -> 'profile_note' ->> 'group')::public.profile_group,
      p_h -> 'profile_note' ->> 'text', 'saved', v_field, v_author, v_author, 'seed');
  end if;
  return v_h;
end;
$$;
revoke all on function public.seed_demo_handoff(uuid, text, jsonb, jsonb) from public, anon, authenticated;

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
  -- 6d. The demo handoff (task 3.10): yesterday's Ruth-to-Noah handoff, from the seed.
  if p_seed ? 'demo_handoff' then
    perform public.seed_demo_handoff(v_circle, v_tz, p_seed -> 'demo_handoff', p_user_ids);
  end if;
  -- 7. One marker, so the log shows where this demo state starts.
  perform public.write_audit(v_circle, 'demo_seeded', 'care_circles', v_circle,
    jsonb_build_object('seed_version', (p_seed ->> 'seed_version')::int), null);
  return v_circle;
end;
$$;
