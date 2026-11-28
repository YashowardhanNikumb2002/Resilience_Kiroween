-- Task 2.4: the intake (R15.1, R15.2, R15.7, R13.3, S-6; design "intake_forms",
-- "caregiver_availability", matrix rows "Intake" and "Caregiver availability").
--
-- * intake_forms: one row per circle and section, autosaved in place. Owners and family
--   caregivers read and write them; professional helpers see nothing. The answers are patient
--   free text, so they stay in the database and out of server logs (P-4).
--     Essentials (R15.7): identity_connection, daily_support, hearing_vision, stressful_situations.
--     Later: strengths_goals, care_instructions. Availability is its own table.
--   Answers, by section (the screens send this shape; the database checks it):
--     profile sections: {"preferred_name"?: text, "fields": {field_key: text, ...}}
--       (hearing_vision fields go to the "daily_support" profile group)
--     daily_support may also hold "routine": [{name, time_group, due_time?, category?,
--       is_medication_related?}, ...] for the first routine
--     stressful_situations: {"situations": [situation_key, ...], "other"?: text}. The keys are
--       the intake checklist (shared constants) and feed suggest_bar_tags() (3.2).
--     care_instructions: {"notes"?: text}. Stored only. It never writes care instructions
--       (S-10); 2.5 turns medication references into proposed recommendations (R13.3, R13.5).
-- * submit_intake(): every section saved since the last submit becomes `submitted`, and the
--   answers become DRAFT profile fields (`draft_from_intake`) and an INACTIVE routine. No draft
--   field is shown to helpers or used for guidance, and nothing can be logged against the draft
--   routine, until the owner confirms (R15.2, S-6). Members can read the draft routine's task
--   names (the routine read rule from 2.1 covers inactive routines too).
--   If the person's profile does not exist yet, only the owner can submit, because creating the
--   profile is owner-only (save_person_profile, 1.6).
--   A field that is already confirmed is never overwritten. A medication task gets no due time
--   (S-4). One `intake_submitted` audit entry, counts only.
-- * confirm_intake_fields(): the owner confirms draft fields (intake review), with one
--   `intake_fields_confirmed` entry. The owner activates the routine with save_routine_template()
--   (2.2), which writes `routine_template_saved`. Only the owner may switch on a routine the
--   intake made, whoever writes it (trigger routine_templates_intake_owner; review on #66).
-- * intake_essentials_done(): true when the four Essentials sections are submitted. Nothing is
--   blocked while Later is open (R15.7).
-- * caregiver_availability: each member's days, hours and limits. A member reads and edits only
--   their own row; the owner reads all of them (plan fitting, P1).
--
-- Push to the hosted project after #63 (20261127070000).

create type public.intake_section as enum (
  'identity_connection', 'daily_support', 'hearing_vision', 'stressful_situations',
  'strengths_goals', 'care_instructions'
);
create type public.intake_status as enum ('in_progress', 'submitted', 'reviewed');

create table public.intake_forms (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  section public.intake_section not null,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object' and length(answers::text) <= 20000),
  status public.intake_status not null default 'in_progress',
  submitted_at timestamptz,
  -- The inactive routine the last submit made from daily_support, replaced on the next submit.
  draft_routine_id uuid references public.routine_templates (id) on delete set null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, section)
);
create trigger intake_forms_set_provenance before insert or update on public.intake_forms
  for each row execute function public.set_provenance();

create table public.caregiver_availability (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  member_id uuid not null references auth.users (id),
  -- [{"days": ["mon", ...], "from": "07:00", "to": "11:00"}, ...]
  days_and_hours jsonb not null default '[]'::jsonb check (jsonb_typeof(days_and_hours) = 'array' and length(days_and_hours::text) <= 4000),
  -- The screen asks people not to enter health details here.
  limits text check (limits is null or length(limits) <= 500),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, member_id)
);
create trigger caregiver_availability_set_provenance before insert or update on public.caregiver_availability
  for each row execute function public.set_provenance();

-- ---------------------------------------------------------------------------------------------
-- Answers: the shape each section may have. Raises with a clear hint, or returns nothing.
-- ---------------------------------------------------------------------------------------------
create function public.check_intake_answers(p_section public.intake_section, p_answers jsonb)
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
           or (v_task ? 'category' and coalesce(v_task ->> 'category', '') not in ('meal', 'personal_care', 'activity', 'rest', 'other')) then
          raise exception 'Each task needs a name, a time of day (morning, afternoon or evening) and, if given, a time like 08:30.'
            using errcode = '22023', hint = 'routine_invalid';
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
revoke all on function public.check_intake_answers(public.intake_section, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Autosave one section (finish later, R15.1). Owner or family caregiver. A new section sends no
-- version; an edit sends the version it was based on (E-5). Saving a submitted section again
-- makes it "in progress" until the next submit.
-- ---------------------------------------------------------------------------------------------
create function public.save_intake_section(
  p_circle_id uuid, p_section public.intake_section, p_answers jsonb, p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.intake_forms%rowtype;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  perform public.check_intake_answers(p_section, p_answers);
  select * into v_f from public.intake_forms where circle_id = p_circle_id and section = p_section for update;
  if v_f.id is null then
    perform public.check_version(p_expected_version, null);
    insert into public.intake_forms (circle_id, section, answers, source_type)
      values (p_circle_id, p_section, p_answers, 'caregiver') returning * into v_f;
  else
    perform public.check_version(p_expected_version, v_f.version);
    -- The provenance trigger bumps the version only when something changed.
    update public.intake_forms
       set answers = p_answers,
           status = case when answers is distinct from p_answers then 'in_progress'::public.intake_status else status end,
           version = v_f.version
     where id = v_f.id
     returning * into v_f;
  end if;
  return jsonb_build_object('id', v_f.id, 'version', v_f.version, 'status', v_f.status);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Submit (R15.2): sections in progress become submitted; answers become drafts.
-- ---------------------------------------------------------------------------------------------
create function public.submit_intake(p_circle_id uuid)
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
          is_medication_related, category, sort_order, is_active, source_type)
        values (p_circle_id, v_template, btrim(v_task ->> 'name'), (v_task ->> 'time_group')::public.task_time_group,
          -- A medication task is a reminder only: no time to give it (S-4).
          case when coalesce((v_task ->> 'is_medication_related')::boolean, false) then null
               else nullif(v_task ->> 'due_time', '')::time end,
          coalesce((v_task ->> 'is_medication_related')::boolean, false),
          coalesce(v_task ->> 'category', 'other')::public.task_category, v_i, false, 'caregiver');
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

-- Only the owner switches on a routine the intake made (R15.2; review on #66). A trigger, so it
-- holds for save_routine_template() (which also lets family caregivers save routines) and every
-- other writer. The service role (no signed-in person) is not limited, for the seed.
create function public.routine_templates_intake_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active and not old.is_active
     and (select auth.uid()) is not null
     and exists (select 1 from public.intake_forms f where f.draft_routine_id = new.id)
     and not public.has_role(new.circle_id, array['owner']::public.circle_role[]) then
    raise exception 'Only the owner can turn on the routine from the intake.'
      using errcode = '42501', hint = 'owner_must_activate';
  end if;
  return new;
end;
$$;
revoke all on function public.routine_templates_intake_owner() from public, anon, authenticated;
create trigger routine_templates_intake_owner before update of is_active on public.routine_templates
  for each row execute function public.routine_templates_intake_owner();
-- The same rule for the draft's tasks (Suchith's re-review of #66): save_routine_template() switches
-- on the tasks it is given even when the routine stays off, and save_task_entry() checks only the
-- task. So inside an intake draft that is not active yet, only the owner switches a task on, by
-- update or by inserting an active task. Once the owner has activated the routine, family
-- caregivers edit it as any other routine.
create function public.task_definitions_intake_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active)
     and (select auth.uid()) is not null
     and exists (select 1 from public.intake_forms f
                   join public.routine_templates r on r.id = f.draft_routine_id
                  where f.draft_routine_id = new.template_id and not r.is_active)
     and not public.has_role(new.circle_id, array['owner']::public.circle_role[]) then
    raise exception 'Only the owner can turn on the routine from the intake.'
      using errcode = '42501', hint = 'owner_must_activate';
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_intake_owner() from public, anon, authenticated;
create trigger task_definitions_intake_owner before insert or update of is_active on public.task_definitions
  for each row execute function public.task_definitions_intake_owner();
-- ---------------------------------------------------------------------------------------------
-- Intake review: the owner confirms draft fields (R15.2, design "review_status").
-- ---------------------------------------------------------------------------------------------
create function public.confirm_intake_fields(p_circle_id uuid, p_field_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
  v_left integer;
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_circle');
  end if;
  if cardinality(coalesce(p_field_ids, '{}')) = 0 or exists (
       select 1 from unnest(p_field_ids) x
        where not exists (select 1 from public.profile_fields f
                          where f.id = x and f.circle_id = p_circle_id and f.review_status = 'draft_from_intake')) then
    raise exception 'Choose draft details from this intake.' using errcode = '22023', hint = 'not_a_draft';
  end if;
  update public.profile_fields set review_status = 'confirmed', version = version
   where circle_id = p_circle_id and id = any (p_field_ids);
  get diagnostics v_n = row_count;
  select count(*) into v_left from public.profile_fields
   where circle_id = p_circle_id and review_status = 'draft_from_intake';
  if v_left = 0 then
    update public.intake_forms set status = 'reviewed', version = version
     where circle_id = p_circle_id and status = 'submitted';
  end if;
  perform public.write_audit(p_circle_id, 'intake_fields_confirmed', 'care_circles', p_circle_id,
    jsonb_build_object('confirmed', v_n, 'drafts_left', v_left));
  return jsonb_build_object('confirmed', v_n, 'drafts_left', v_left);
end;
$$;

create function public.intake_essentials_done(p_circle_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Outsiders get the same refusal for a real and a missing circle (E-3).
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  return (select count(*) = 4 from public.intake_forms
           where circle_id = p_circle_id and status in ('submitted', 'reviewed')
             and section in ('identity_connection', 'daily_support', 'hearing_vision', 'stressful_situations'));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Availability: each member saves their own (R15.1).
-- ---------------------------------------------------------------------------------------------
create function public.save_my_availability(
  p_circle_id uuid, p_days_and_hours jsonb, p_limits text, p_expected_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_a public.caregiver_availability%rowtype;
begin
  if v_user is null or not public.has_role(p_circle_id,
       array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[]) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  if p_days_and_hours is null or jsonb_typeof(p_days_and_hours) <> 'array' or jsonb_array_length(p_days_and_hours) > 14
     or exists (select 1 from jsonb_array_elements(p_days_and_hours) s
                where jsonb_typeof(s) <> 'object' or jsonb_typeof(s -> 'days') <> 'array'
                   or exists (select 1 from jsonb_array_elements_text(s -> 'days') d
                              where d not in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'))
                   or coalesce(s ->> 'from', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
                   or coalesce(s ->> 'to', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'Choose days and times like 07:00 to 11:00.' using errcode = '22023', hint = 'availability_invalid';
  end if;
  if p_limits is not null and length(p_limits) > 500 then
    raise exception 'Keep limits short, up to 500 characters.' using errcode = '22023', hint = 'limits_too_long';
  end if;
  select * into v_a from public.caregiver_availability where circle_id = p_circle_id and member_id = v_user for update;
  if v_a.id is null then
    perform public.check_version(p_expected_version, null);
    insert into public.caregiver_availability (circle_id, member_id, days_and_hours, limits, source_type)
      values (p_circle_id, v_user, p_days_and_hours, nullif(btrim(p_limits), ''), 'caregiver') returning * into v_a;
  else
    perform public.check_version(p_expected_version, v_a.version);
    update public.caregiver_availability
       set days_and_hours = p_days_and_hours, limits = nullif(btrim(p_limits), ''), version = v_a.version
     where id = v_a.id returning * into v_a;
  end if;
  return jsonb_build_object('id', v_a.id, 'version', v_a.version);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access. Deny by default; writes only through the functions above.
-- ---------------------------------------------------------------------------------------------
revoke all on public.intake_forms, public.caregiver_availability from anon, authenticated;
grant select on public.intake_forms, public.caregiver_availability to authenticated;
alter table public.intake_forms enable row level security;
alter table public.intake_forms force row level security;
alter table public.caregiver_availability enable row level security;
alter table public.caregiver_availability force row level security;
create policy intake_forms_select on public.intake_forms for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
);
create policy caregiver_availability_select on public.caregiver_availability for select to authenticated using (
  (member_id = (select auth.uid()) and (select public.is_member(circle_id)))
  or (select public.has_role(circle_id, array['owner']::public.circle_role[]))
);
revoke all on function public.save_intake_section(uuid, public.intake_section, jsonb, integer) from public, anon;
revoke all on function public.submit_intake(uuid) from public, anon;
revoke all on function public.confirm_intake_fields(uuid, uuid[]) from public, anon;
revoke all on function public.intake_essentials_done(uuid) from public, anon;
revoke all on function public.save_my_availability(uuid, jsonb, text, integer) from public, anon;
grant execute on function public.save_intake_section(uuid, public.intake_section, jsonb, integer) to authenticated;
grant execute on function public.submit_intake(uuid) to authenticated;
grant execute on function public.confirm_intake_fields(uuid, uuid[]) to authenticated;
grant execute on function public.intake_essentials_done(uuid) to authenticated;
grant execute on function public.save_my_availability(uuid, jsonb, text, integer) to authenticated;
