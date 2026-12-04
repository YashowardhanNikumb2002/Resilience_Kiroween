-- Extra details on tasks (2026-11-29, Suchith; for Yash to review). One optional free-text field
-- per task, shown to every member of the care circle with the task (helpers too), for notes such
-- as "use the blue cup". It is set in the routine editor, the intake's first routine and, for a
-- task from a clinician-recommended item, copied from the item's details when it is confirmed.
--
-- * task_definitions.details: up to 2000 characters.
-- * No medication information (S-4): a trigger refuses medication words in the details for every
--   writer, with the same message as clinician-recommended items. It runs only when the details
--   change, so existing rows are not checked again. check_intake_answers() refuses them at autosave.
-- * Redefined in full, each with only the details added: check_intake_answers() (2.4) and
--   decide_clinician_recommendation() (2.5, as changed by 20261129020000, owner only). Signatures
--   and grants are unchanged. save_routine_template() (a caller that leaves "details" out keeps the
--   stored text) and submit_intake() are defined once, in 20261202082000 and 20261202083000, with
--   the changes that came from main (#131) and #113 as well.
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
        -- A diagnosis or a stage too (20261202081000 defines mentions_diagnosis(); it is looked up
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

