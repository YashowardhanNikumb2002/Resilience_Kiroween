-- Extra details on tasks (2026-11-29, Suchith; for Yash to review). One optional free-text field
-- per task, shown to every member of the care circle with the task (helpers too), for notes such
-- as "use the blue cup". It is set in the routine editor, the intake's first routine and, for a
-- task from a clinician-recommended item, copied from the item's details when it is confirmed.
--
-- * task_definitions.details: up to 2000 characters.
-- * No medication information (S-4): a trigger refuses medication words in the details for every
--   writer, with the same message as clinician-recommended items. It runs only when the details
--   change, so existing rows are not checked again. check_intake_answers() refuses them at autosave.
-- * Redefined in full, each with only the details added: save_routine_template() (2.2; a caller
--   that leaves "details" out keeps the stored text), check_intake_answers() and submit_intake()
--   (2.4), decide_clinician_recommendation() (2.5, as changed by 20261129020000, owner only).
--   Signatures and grants are unchanged.
-- * History: capture_version() keeps the earlier text, as for every other column.
alter table public.task_definitions
  add column details text check (details is null or length(details) <= 2000);

create function public.task_definitions_details_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.details is not null and (tg_op = 'INSERT' or new.details is distinct from old.details) then
    if length(new.details) > 2000 then
      raise exception 'Extra details can be up to 2000 characters.' using errcode = '22023', hint = 'task_details_too_long';
    end if;
    if public.mentions_medication(new.details) then
      raise exception 'Medication information belongs in Care instructions, entered from the care team.'
        using errcode = '22023', hint = 'medication_words';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_details_rules() from public, anon, authenticated;
create trigger task_definitions_details_rules before insert or update of details on public.task_definitions
  for each row execute function public.task_definitions_details_rules();

create or replace function public.save_routine_template(
  p_circle_id uuid,
  p_template_id uuid,
  p_expected_version integer,
  p_name text,
  p_is_active boolean,
  p_tasks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.routine_templates%rowtype;
  v_task jsonb;
  v_kept uuid[] := '{}';
  v_id uuid;
  v_i integer := 0;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  if p_tasks is null or jsonb_typeof(p_tasks) <> 'array' or jsonb_array_length(p_tasks) > 60 then
    raise exception 'The routine needs a list of up to 60 tasks.' using errcode = '22023', hint = 'tasks_invalid';
  end if;
  -- Lock the circle so two activations cannot both pass the one-active check.
  perform 1 from public.care_circles where id = p_circle_id for update;

  if p_template_id is null then
    perform public.check_version(p_expected_version, null);
    if coalesce(p_is_active, false) then
      update public.routine_templates set is_active = false, last_saved_at = now(), version = version
        where circle_id = p_circle_id and is_active;
    end if;
    insert into public.routine_templates (circle_id, name, is_active, source_type)
      values (p_circle_id, btrim(p_name), coalesce(p_is_active, false), 'caregiver')
      returning * into v_t;
  else
    select * into v_t from public.routine_templates
      where id = p_template_id and circle_id = p_circle_id for update;
    if v_t.id is null then
      perform public.access_denied('not_owner_or_no_template');
    end if;
    perform public.check_version(p_expected_version, v_t.version);
    if p_is_active is null then
      p_is_active := v_t.is_active;  -- not given: keep the current state (review on #45)
    end if;
    if coalesce(p_is_active, false) and not v_t.is_active then
      update public.routine_templates set is_active = false, last_saved_at = now(), version = version
        where circle_id = p_circle_id and is_active and id <> v_t.id;
    end if;
  end if;

  for v_task in select * from jsonb_array_elements(p_tasks) loop
    v_i := v_i + 1;
    v_id := nullif(v_task ->> 'id', '')::uuid;
    if v_id is null then
      insert into public.task_definitions (
        circle_id, template_id, name, time_group, shift_label, due_time, is_medication_related,
        category, sort_order, details, source_type
      ) values (
        p_circle_id, v_t.id, btrim(v_task ->> 'name'), (v_task ->> 'time_group')::public.task_time_group,
        nullif(btrim(v_task ->> 'shift_label'), ''), (v_task ->> 'due_time')::time,
        coalesce((v_task ->> 'is_medication_related')::boolean, false),
        coalesce((v_task ->> 'category')::public.task_category, 'other'),
        coalesce((v_task ->> 'sort_order')::integer, v_i), nullif(btrim(v_task ->> 'details'), ''), 'caregiver'
      ) returning id into v_id;
    else
      if not exists (select 1 from public.task_definitions d
                     where d.id = v_id and d.template_id = v_t.id and d.origin = 'caregiver') then
        perform public.access_denied('not_owner_or_no_task');
      end if;
      update public.task_definitions set
        name = btrim(v_task ->> 'name'),
        time_group = (v_task ->> 'time_group')::public.task_time_group,
        shift_label = nullif(btrim(v_task ->> 'shift_label'), ''),
        due_time = (v_task ->> 'due_time')::time,
        is_medication_related = coalesce((v_task ->> 'is_medication_related')::boolean, false),
        category = coalesce((v_task ->> 'category')::public.task_category, 'other'),
        sort_order = coalesce((v_task ->> 'sort_order')::integer, v_i),
        -- A caller that does not send "details" keeps the stored text; an empty string clears it.
        details = case when v_task ? 'details' then nullif(btrim(v_task ->> 'details'), '') else details end,
        is_active = true
      where id = v_id;
    end if;
    v_kept := v_kept || v_id;
  end loop;
  -- Tasks left out of the list are switched off, not deleted.
  update public.task_definitions set is_active = false
    where template_id = v_t.id and origin = 'caregiver' and is_active and not (id = any (v_kept));

  -- The explicit save itself: bump the version and write one audit entry (R4.14, R2.8). A new
  -- template already got its entry from the insert.
  if p_template_id is not null then
    update public.routine_templates
      set name = btrim(p_name), is_active = coalesce(p_is_active, false), last_saved_at = now(),
          version = v_t.version
      where id = v_t.id
      returning * into v_t;
  end if;
  return jsonb_build_object('id', v_t.id, 'version', v_t.version);
end;
$$;


create or replace function public.check_intake_answers(p_section public.intake_section, p_answers jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_key text;
  v_val jsonb;
  v_task jsonb;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Answers must be a set of fields.' using errcode = '22023', hint = 'answers_invalid';
  end if;
  if p_section in ('identity_connection', 'daily_support', 'hearing_vision', 'strengths_goals') then
    if p_answers ? 'preferred_name' and (p_section <> 'identity_connection'
         or jsonb_typeof(p_answers -> 'preferred_name') <> 'string'
         or length(btrim(p_answers ->> 'preferred_name')) not between 1 and 60) then
      raise exception 'The preferred name goes in the first section, up to 60 characters.'
        using errcode = '22023', hint = 'preferred_name_invalid';
    end if;
    if p_answers ? 'fields' then
      if jsonb_typeof(p_answers -> 'fields') <> 'object' then
        raise exception 'Answers must be a set of fields.' using errcode = '22023', hint = 'answers_invalid';
      end if;
      for v_key, v_val in select * from jsonb_each(p_answers -> 'fields') loop
        if v_key !~ '^[a-z][a-z0-9_]{0,59}$' or jsonb_typeof(v_val) <> 'string' or length(v_val #>> '{}') > 2000 then
          raise exception 'Each answer is short text with a simple name.' using errcode = '22023', hint = 'answers_invalid';
        end if;
      end loop;
    end if;
    if p_answers ? 'routine' then
      if p_section <> 'daily_support' or jsonb_typeof(p_answers -> 'routine') <> 'array'
         or jsonb_array_length(p_answers -> 'routine') > 60 then
        raise exception 'The first routine is a list of up to 60 tasks in the daily support section.'
          using errcode = '22023', hint = 'routine_invalid';
      end if;
      for v_task in select * from jsonb_array_elements(p_answers -> 'routine') loop
        if jsonb_typeof(v_task) <> 'object' or length(btrim(coalesce(v_task ->> 'name', ''))) not between 1 and 120
           or coalesce(v_task ->> 'time_group', '') not in ('morning', 'afternoon', 'evening')
           or (v_task ? 'due_time' and v_task ->> 'due_time' is not null and v_task ->> 'due_time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
           or (v_task ? 'category' and coalesce(v_task ->> 'category', '') not in ('meal', 'personal_care', 'activity', 'rest', 'other'))
           or (v_task ? 'details' and v_task -> 'details' <> 'null'::jsonb and jsonb_typeof(v_task -> 'details') <> 'string') then
          raise exception 'Each task needs a name, a time of day (morning, afternoon or evening) and, if given, a time like 08:30.'
            using errcode = '22023', hint = 'routine_invalid';
        end if;
        -- Extra details (2026-11-29): short text with no medication information, checked here so
        -- the autosave refuses it at once instead of the send.
        if length(coalesce(v_task ->> 'details', '')) > 2000 then
          raise exception 'Extra details can be up to 2000 characters.' using errcode = '22023', hint = 'task_details_too_long';
        end if;
        if public.mentions_medication(v_task ->> 'details') then
          raise exception 'Medication information belongs in Care instructions, entered from the care team.'
            using errcode = '22023', hint = 'medication_words';
        end if;
        -- A diagnosis or a stage too (20261201076000 defines mentions_diagnosis(); it is looked up
        -- when this runs). The autosave refuses it at once, so the send does not fail on it later.
        if public.mentions_diagnosis(v_task ->> 'details') then
          raise exception 'A diagnosis or a stage does not belong in the extra details.'
            using errcode = '22023', hint = 'diagnosis_words';
        end if;
      end loop;
    end if;
  elsif p_section = 'stressful_situations' then
    if p_answers ? 'situations' and (jsonb_typeof(p_answers -> 'situations') <> 'array'
         or jsonb_array_length(p_answers -> 'situations') > 30
         or exists (select 1 from jsonb_array_elements(p_answers -> 'situations') x
                    where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[a-z][a-z0-9_]{1,40}$')) then
      raise exception 'Choose situations from the list.' using errcode = '22023', hint = 'situations_invalid';
    end if;
    if p_answers ? 'other' and (jsonb_typeof(p_answers -> 'other') <> 'string' or length(p_answers ->> 'other') > 2000) then
      raise exception 'Answers must be a set of fields.' using errcode = '22023', hint = 'answers_invalid';
    end if;
  elsif p_section = 'care_instructions' then
    if p_answers ? 'notes' and (jsonb_typeof(p_answers -> 'notes') <> 'string' or length(p_answers ->> 'notes') > 4000) then
      raise exception 'Answers must be a set of fields.' using errcode = '22023', hint = 'answers_invalid';
    end if;
  end if;
end;
$$;


create or replace function public.submit_intake(p_circle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_person uuid;
  v_f public.intake_forms%rowtype;
  v_key text;
  v_val text;
  v_group public.profile_group;
  v_existing public.profile_fields%rowtype;
  v_task jsonb;
  v_template uuid;
  v_i integer;
  v_sections integer := 0;
  v_new integer := 0;
  v_updated integer := 0;
  v_kept integer := 0;
  v_tasks integer := 0;
  v_name text;
  v_draft uuid;
  v_name_kept boolean := false;
  v_n integer;
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  perform 1 from public.care_circles where id = p_circle_id for update;
  if not exists (select 1 from public.intake_forms where circle_id = p_circle_id and status = 'in_progress') then
    raise exception 'There is nothing new to submit.' using errcode = '22023', hint = 'nothing_to_submit';
  end if;
  -- The person's profile, created from the preferred name if it does not exist yet.
  select id into v_person from public.person_profiles where circle_id = p_circle_id;
  if v_person is null then
    if not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
      raise exception 'The owner submits the intake first, which creates the person''s profile.'
        using errcode = '42501', hint = 'owner_creates_profile';
    end if;
    select btrim(answers ->> 'preferred_name') into v_name from public.intake_forms
     where circle_id = p_circle_id and section = 'identity_connection';
    if coalesce(v_name, '') = '' then
      raise exception 'Add the person''s preferred name in the first section.'
        using errcode = '22023', hint = 'preferred_name_required';
    end if;
    insert into public.person_profiles (circle_id, preferred_name, source_type)
      values (p_circle_id, v_name, 'caregiver') returning id into v_person;
  else
    -- The profile already has a preferred name, which is changed in the profile screen (1.6), not
    -- here. Tell the screen when a different name was typed, so it can say it was kept.
    select coalesce(btrim(f.answers ->> 'preferred_name'), '') <> ''
           and btrim(f.answers ->> 'preferred_name') is distinct from p.preferred_name
      into v_name_kept
      from public.intake_forms f join public.person_profiles p on p.circle_id = f.circle_id
     where f.circle_id = p_circle_id and f.section = 'identity_connection' and f.status = 'in_progress';
    v_name_kept := coalesce(v_name_kept, false);
  end if;
  for v_f in select * from public.intake_forms where circle_id = p_circle_id and status = 'in_progress'
             order by section for update loop
    v_sections := v_sections + 1;
    v_draft := v_f.draft_routine_id;
    -- Profile drafts. A confirmed field is never overwritten; a draft is updated.
    if v_f.section in ('identity_connection', 'daily_support', 'hearing_vision', 'strengths_goals')
       or (v_f.section = 'stressful_situations' and coalesce(btrim(v_f.answers ->> 'other'), '') <> '') then
      v_group := case v_f.section
        when 'identity_connection' then 'identity_connection'
        when 'strengths_goals' then 'strengths_goals'
        when 'stressful_situations' then 'known_context'
        else 'daily_support' end::public.profile_group;
      for v_key, v_val in
        select k, v from (
          select e.key as k, e.value as v from jsonb_each_text(coalesce(v_f.answers -> 'fields', '{}'::jsonb)) e
          union all
          select 'other_hard_situations', v_f.answers ->> 'other' where v_f.section = 'stressful_situations'
        ) x where coalesce(btrim(v), '') <> ''
      loop
        select * into v_existing from public.profile_fields where person_id = v_person and field_key = v_key for update;
        if v_existing.id is null then
          insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text, helper_visible,
            usable_for_guidance, review_status, source_type)
          values (v_person, p_circle_id, v_group, v_key, btrim(v_val), v_group <> 'known_context', false,
            'draft_from_intake', 'caregiver');
          v_new := v_new + 1;
        elsif v_existing.review_status = 'draft_from_intake' then
          update public.profile_fields set "group" = v_group, value_text = btrim(v_val), version = v_existing.version
           where id = v_existing.id and (value_text, "group") is distinct from (btrim(v_val), v_group);
          -- Counts only drafts that really changed (review on #66).
          get diagnostics v_n = row_count;
          v_updated := v_updated + v_n;
        else
          v_kept := v_kept + 1;
        end if;
      end loop;
    end if;
    -- The first routine, inactive until the owner activates it. Replaced on each submit.
    if v_f.section = 'daily_support' and jsonb_array_length(coalesce(v_f.answers -> 'routine', '[]'::jsonb)) > 0 then
      v_template := null;
      if v_f.draft_routine_id is not null then
        select id into v_template from public.routine_templates
         where id = v_f.draft_routine_id and not is_active for update;
      end if;
      if v_template is null then
        insert into public.routine_templates (circle_id, name, is_active, source_type)
          values (p_circle_id, 'Routine from the intake', false, 'caregiver') returning id into v_template;
      else
        -- The earlier draft's tasks were never switched on, so no entry points at them.
        delete from public.task_definitions d where d.template_id = v_template
           and not exists (select 1 from public.task_entries e where e.task_definition_id = d.id);
      end if;
      v_i := 0;
      for v_task in select * from jsonb_array_elements(v_f.answers -> 'routine') loop
        v_i := v_i + 1;
        -- Switched off until the owner activates the routine with save_routine_template(), which
        -- switches on the tasks it is given, so nothing can be logged against a draft (R15.2).
        insert into public.task_definitions (circle_id, template_id, name, time_group, due_time,
          is_medication_related, category, sort_order, is_active, details, source_type)
        values (p_circle_id, v_template, btrim(v_task ->> 'name'), (v_task ->> 'time_group')::public.task_time_group,
          -- A medication task is a reminder only: no time to give it (S-4).
          case when coalesce((v_task ->> 'is_medication_related')::boolean, false) then null
               else nullif(v_task ->> 'due_time', '')::time end,
          coalesce((v_task ->> 'is_medication_related')::boolean, false),
          coalesce(v_task ->> 'category', 'other')::public.task_category, v_i, false,
          nullif(btrim(v_task ->> 'details'), ''), 'caregiver');
        v_tasks := v_tasks + 1;
      end loop;
      v_draft := v_template;
    end if;
    -- One update per section, so its version changes once (an open tab sees one conflict).
    update public.intake_forms set status = 'submitted', submitted_at = now(), draft_routine_id = v_draft,
      version = version where id = v_f.id;
  end loop;
  perform public.write_audit(p_circle_id, 'intake_submitted', 'care_circles', p_circle_id,
    jsonb_build_object('sections', v_sections, 'fields_new', v_new, 'fields_updated', v_updated,
                       'fields_kept', v_kept, 'routine_tasks', v_tasks));
  return jsonb_build_object('sections', v_sections, 'fields_new', v_new, 'fields_updated', v_updated,
                            'fields_kept', v_kept, 'routine_tasks', v_tasks,
                            'preferred_name_kept', v_name_kept,
                            'essentials_done', public.intake_essentials_done(p_circle_id));
end;
$$;


create or replace function public.decide_clinician_recommendation(
  p_recommendation_id uuid,
  p_decision text,
  p_expected_version integer,
  p_time_group public.task_time_group default null,
  p_shift_label text default null,
  p_due_time time default null,
  p_valid_from date default null,
  p_valid_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_r public.clinician_recommendations%rowtype;
  v_task uuid;
  v_from date;
begin
  select * into v_r from public.clinician_recommendations where id = p_recommendation_id for update;
  -- Only the owner decides, for every kind (2026-11-29). A family caregiver adds items and they
  -- wait for the owner. The same answer for a missing item and one in another circle (E-3).
  if v_user is null or v_r.id is null
     or not public.has_role(v_r.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if p_decision is null or p_decision not in ('confirm', 'decline') then
    raise exception 'Choose confirm or decline.' using errcode = '22023', hint = 'decision_invalid';
  end if;
  if v_r.status <> 'proposed' then
    raise exception 'This recommendation was already decided.' using errcode = '22023', hint = 'recommendation_decided';
  end if;
  perform public.check_version(p_expected_version, v_r.version);
  if p_decision = 'decline' then
    update public.clinician_recommendations
       set status = 'declined', decided_by = v_user, decided_at = now(), version = v_r.version
     where id = v_r.id
     returning * into v_r;
  else
    if v_r.kind = 'medication_schedule_reference' then
      -- Dead code in P0 (review on #69): the kind cannot be added while allow_medication_entry is
      -- false, so no such row exists to confirm. P1 (OD-35) shows it in Care instructions through
      -- save_clinician_instruction() here instead.
      raise exception 'Medication references cannot be added in this version.'
        using errcode = '22023', hint = 'medication_entry_off';
    end if;
    if p_time_group is null then
      raise exception 'Choose when in the day this happens.' using errcode = '22023', hint = 'time_group_required';
    end if;
    if (p_time_group = 'named_shift') <> (nullif(btrim(p_shift_label), '') is not null) then
      raise exception 'A named shift needs its name, and only a named shift has one.'
        using errcode = '22023', hint = 'shift_label_invalid';
    end if;
    -- A dated task: from the day picked, or from today in the circle's time zone.
    select coalesce(p_valid_from, (now() at time zone c.time_zone)::date) into v_from
      from public.care_circles c where c.id = v_r.circle_id;
    if p_valid_to is not null and p_valid_to < v_from then
      raise exception 'The end date is before the start date.' using errcode = '22023', hint = 'dates_invalid';
    end if;
    perform set_config('resilience.trusted_source', 'on', true);
    insert into public.task_definitions (circle_id, template_id, name, time_group, shift_label, due_time,
      is_medication_related, category, valid_from, valid_to, details, origin, source_type)
    values (v_r.circle_id, null, v_r.title, p_time_group, nullif(btrim(p_shift_label), ''), p_due_time, false,
      case when v_r.kind in ('activity', 'exercise') then 'activity'::public.task_category else 'other' end,
      v_from, p_valid_to, v_r.details, 'clinician_recommendation', 'clinician_recommendation')
    returning id into v_task;
    perform set_config('resilience.trusted_source', 'off', true);
    update public.clinician_recommendations
       set status = 'confirmed', decided_by = v_user, decided_at = now(),
           resulting_task_definition_id = v_task, version = v_r.version
     where id = v_r.id
     returning * into v_r;
  end if;
  perform public.write_audit(v_r.circle_id, 'clinician_recommendation_decided', 'clinician_recommendations', v_r.id,
    jsonb_build_object('kind', v_r.kind, 'decision', p_decision, 'task_definition_id', v_task));
  return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status,
                            'task_definition_id', v_task);
end;
$$;

