-- No extra details on a medication task (review on #3, 2026-12-03, S-4). A medication task is a
-- reminder and a record only. Free text on it could hold a time or a way to give the medicine
-- ("Give at 8 with breakfast"), which gets around task_definitions_no_medication_time
-- (20261127074000) and the medication word list. The rule is on the table, so it holds for every
-- writer: save_routine_template(), submit_intake(), reset_demo() and later plan suggestions.
--
-- * Existing rows: task_definitions.details is new in this pull request (20261202080000) and not on
--   the hosted project yet, so no stored task can break the rule there. The update below clears any
--   local row that does, so the CHECK can be validated at once.
-- * task_definitions_no_medication_details(): a trigger that gives the screen a clear hint
--   ('details_on_medication_task'), as task_definitions_no_medication_time() does. It runs on
--   "update of details, is_medication_related" too, so switching an existing task with details to
--   medication is refused. The CHECK is the backstop.
-- * The routine API (src/lib/routine-input.ts) and the intake screen send no details for a
--   medication task, and the editor saves an empty value, which clears the stored text.
-- * check_intake_answers() is redefined from 20261202080000 with only this rule added, so the intake
--   autosave refuses details on a medication task. Signature unchanged; it stays revoked from
--   public, anon and authenticated (20261127072000).
-- * decide_clinician_recommendation() is not changed: a task from a care-team item is always
--   created with is_medication_related = false, so it cannot break the rule.
update public.task_definitions set details = null where is_medication_related and details is not null;
create function public.task_definitions_no_medication_details()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_medication_related and new.details is not null then
    -- Draft wording for Nishita (review on #3).
    raise exception 'Medication tasks have no extra details. Remove the details, or leave this task as not medication.'
      using errcode = '23514', hint = 'details_on_medication_task';
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_no_medication_details() from public, anon, authenticated;
create trigger task_definitions_no_medication_details
  before insert or update of details, is_medication_related on public.task_definitions
  for each row execute function public.task_definitions_no_medication_details();
alter table public.task_definitions add constraint task_definitions_no_medication_details
  check (not (is_medication_related and details is not null));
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
        -- No extra details on a medication task (20261202085000, S-4): the same rule as the
        -- task_definitions_no_medication_details CHECK, so the autosave refuses it at once.
        if coalesce((v_task ->> 'is_medication_related')::boolean, false)
           and nullif(btrim(coalesce(v_task ->> 'details', '')), '') is not null then
          raise exception 'Medication tasks have no extra details. Remove the details, or leave this task as not medication.'
            using errcode = '22023', hint = 'details_on_medication_task';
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
