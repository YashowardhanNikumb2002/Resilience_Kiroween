-- Task 2.5: clinician-recommended items (R13.1 to R13.8, S-4, S-10; design
-- "clinician_recommendations", property 17 / Q).
--
-- * clinician_recommendations: an item the person's clinician recommended, entered by the owner
--   or a family caregiver. It starts `proposed` and reaches the plan only when someone confirms
--   it. A declined item stays, with who declined it and when (R13.8).
-- * Medication schedule references cannot be entered in P0 (OD-35). feature_settings() holds
--   `allow_medication_entry = false`, and a trigger refuses that kind for every writer while it is
--   false, the service role included. The demo's one medication reference is the seeded row in
--   clinician_instructions (Care instructions).
-- * Confirming an activity, exercise, routine change or respite session creates one dated task
--   (`origin = clinician_recommendation`, no routine template), with the time group, due time and
--   dates the person confirming picks (R13.4, G22). It never edits an existing task or the
--   routine: a routine change becomes a task to make the change, and a person makes it (S-6).
-- * The screen labels the task "Recommended by <clinician>, <date>" from the confirmed row
--   (`resulting_task_definition_id`), as text, not color alone (R13.6). Every member reads
--   confirmed rows, so a helper sees the label too.
-- * Writes only through add_clinician_recommendation() and decide_clinician_recommendation().
--   No AI, guidance or suggestion code may call them (R13.7; scripts/lib/care-instructions-guard).
-- * Reads: owners and family caregivers read every row; a professional helper reads confirmed rows
--   only (matrix 1.6). Audit metadata holds the kind, the decision and ids, never the text (P-4).
--
-- Push after #68 (20261127074000) and Suchith's #48 and #49 (20261127080000, 20261127081000).

create type public.recommendation_kind as enum (
  'activity', 'exercise', 'routine_change', 'respite_session', 'medication_schedule_reference'
);
create type public.recommendation_status as enum ('proposed', 'confirmed', 'declined');

-- The P0 setting (OD-35). P1 changes this one line, with owner-only confirmation (R13.3).
create function public.feature_settings()
returns table (allow_medication_entry boolean)
language sql
immutable
set search_path = ''
as $$ select false $$;

create table public.clinician_recommendations (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  -- Set by the screen. A retried save with the same client_id is the same item (E-4).
  client_id uuid not null,
  kind public.recommendation_kind not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  details text check (length(details) <= 2000),
  -- Fictional in the demo.
  clinician_name text not null check (length(btrim(clinician_name)) between 1 and 120),
  -- Null in P0; set in P1 when a clinician member wrote the item (R13.9).
  clinician_user_id uuid references auth.users (id),
  recommended_on date not null,
  status public.recommendation_status not null default 'proposed',
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  resulting_task_definition_id uuid references public.task_definitions (id),
  resulting_instruction_id uuid references public.clinician_instructions (id),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, client_id),
  -- A decision names who made it and when; a proposed item has neither (R13.8).
  constraint clinician_recommendations_decided check (
    (status = 'proposed') = (decided_by is null and decided_at is null)
  ),
  -- A medication reference links only to Care instructions; other kinds only to a task.
  constraint clinician_recommendations_link_kind check (
    (kind = 'medication_schedule_reference' and resulting_task_definition_id is null)
    or (kind <> 'medication_schedule_reference' and resulting_instruction_id is null)
  ),
  -- Only a confirmed item links to anything, and a confirmed item links to its result.
  constraint clinician_recommendations_link_status check (
    case when status = 'confirmed'
         then num_nonnulls(resulting_task_definition_id, resulting_instruction_id) = 1
         else num_nonnulls(resulting_task_definition_id, resulting_instruction_id) = 0 end
  )
);
create index clinician_recommendations_by_circle on public.clinician_recommendations (circle_id, status);
create unique index clinician_recommendations_one_task on public.clinician_recommendations (resulting_task_definition_id)
  where resulting_task_definition_id is not null;

-- Rules for every writer: medication entry off in P0, the circle and kind are fixed, a decision is
-- final, and a linked task is in the same circle and came from a recommendation.
create function public.clinician_recommendations_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'medication_schedule_reference'
     and not (select s.allow_medication_entry from public.feature_settings() s)
     and (tg_op = 'INSERT' or old.kind is distinct from new.kind) then
    raise exception 'Medication references cannot be added in this version.'
      using errcode = '23514', hint = 'medication_entry_off';
  end if;
  if tg_op = 'UPDATE' then
    if new.circle_id is distinct from old.circle_id or new.kind is distinct from old.kind then
      raise exception 'A recommendation keeps its care circle and kind.'
        using errcode = '23514', hint = 'recommendation_fixed';
    end if;
    if old.status <> 'proposed' and (
         new.status is distinct from old.status or new.decided_by is distinct from old.decided_by
         or new.decided_at is distinct from old.decided_at
         or new.resulting_task_definition_id is distinct from old.resulting_task_definition_id
         or new.resulting_instruction_id is distinct from old.resulting_instruction_id) then
      raise exception 'This recommendation was already decided.'
        using errcode = '23514', hint = 'recommendation_decided';
    end if;
  end if;
  if new.resulting_task_definition_id is not null and not exists (
       select 1 from public.task_definitions d
        where d.id = new.resulting_task_definition_id and d.circle_id = new.circle_id
          and d.origin = 'clinician_recommendation') then
    raise exception 'The task must be in the same care circle and come from this recommendation.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  if new.resulting_instruction_id is not null and not exists (
       select 1 from public.clinician_instructions i
        where i.id = new.resulting_instruction_id and i.circle_id = new.circle_id) then
    raise exception 'The care instruction must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.clinician_recommendations_rules() from public, anon, authenticated;
create trigger clinician_recommendations_rules before insert or update on public.clinician_recommendations
  for each row execute function public.clinician_recommendations_rules();

-- Provenance and history (task 1.3).
create trigger clinician_recommendations_set_provenance before insert or update on public.clinician_recommendations
  for each row execute function public.set_provenance();
create trigger clinician_recommendations_capture_version after update or delete on public.clinician_recommendations
  for each row execute function public.capture_version();

-- History follows the read rule: earlier versions of a proposed or declined item are not for
-- helpers, so only owners and family caregivers read this table's history. Keeps every earlier rule.
create or replace function public.can_read_history(p_circle_id uuid, p_table_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_table_name
    when 'consents' then public.has_role(p_circle_id, array['owner']::public.circle_role[])
    when 'person_profiles' then public.is_member(p_circle_id)
    when 'profile_fields' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'clinician_instructions' then public.is_member(p_circle_id)
    when 'routine_templates' then public.is_member(p_circle_id)
    when 'task_definitions' then public.is_member(p_circle_id)
    when 'task_entries' then public.is_member(p_circle_id)
    when 'abc_observations' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'abc_cause_checks' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'shifts' then public.is_member(p_circle_id)
    -- Handoffs: earlier versions are draft versions (a submitted handoff never changes), so
    -- only the author reads them, through record_versions_handoff_author.
    when 'handoffs' then false
    when 'clinician_recommendations' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Writers
-- ---------------------------------------------------------------------------------------------
create function public.add_clinician_recommendation(
  p_circle_id uuid,
  p_client_id uuid,
  p_kind public.recommendation_kind,
  p_title text,
  p_details text,
  p_clinician_name text,
  p_recommended_on date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_r public.clinician_recommendations%rowtype;
  v_today date;
begin
  -- R13.1: owners and family caregivers add items; professional helpers do not.
  if v_user is null or p_client_id is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  -- A retry with the same client_id returns the same item, only to its author (E-4). The screen
  -- sends a new client_id for each new item: a retry with changed text still returns the first one.
  select * into v_r from public.clinician_recommendations where circle_id = p_circle_id and client_id = p_client_id;
  if v_r.id is not null then
    if v_r.created_by <> v_user then
      perform public.access_denied('not_owner_or_family');
    end if;
    return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
  end if;
  if p_kind is null then
    raise exception 'Choose what kind of item this is.' using errcode = '22023', hint = 'kind_required';
  end if;
  if p_kind = 'medication_schedule_reference'
     and not (select s.allow_medication_entry from public.feature_settings() s) then
    raise exception 'Medication references cannot be added in this version.'
      using errcode = '22023', hint = 'medication_entry_off';
  end if;
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 120 then
    raise exception 'Add a short name for this item, up to 120 characters.' using errcode = '22023', hint = 'title_required';
  end if;
  if length(coalesce(p_details, '')) > 2000 then
    raise exception 'Details can be up to 2000 characters.' using errcode = '22023', hint = 'details_too_long';
  end if;
  if coalesce(btrim(p_clinician_name), '') = '' or length(btrim(p_clinician_name)) > 120 or p_recommended_on is null then
    raise exception 'Add who recommended this and when.' using errcode = '22023', hint = 'recommender_missing';
  end if;
  select (now() at time zone c.time_zone)::date into v_today from public.care_circles c where c.id = p_circle_id;
  if p_recommended_on > v_today then
    raise exception 'The recommendation date cannot be in the future.' using errcode = '22023', hint = 'recommended_on_future';
  end if;
  -- An activity, exercise, routine change or respite item holds no medication information; that
  -- belongs in Care instructions (S-4, R13.5).
  if public.mentions_medication(p_title) or public.mentions_medication(p_details) then
    raise exception 'Medication information belongs in Care instructions, entered from the care team.'
      using errcode = '22023', hint = 'medication_words';
  end if;
  -- The trusted-source flag covers only this one insert (as in save_clinician_instruction).
  perform set_config('resilience.trusted_source', 'on', true);
  begin
    insert into public.clinician_recommendations (circle_id, client_id, kind, title, details, clinician_name,
      recommended_on, source_type)
    values (p_circle_id, p_client_id, p_kind, btrim(p_title), nullif(btrim(p_details), ''), btrim(p_clinician_name),
      p_recommended_on, 'clinician_recommendation')
    returning * into v_r;
  exception when unique_violation then
    -- Two saves with the same client_id at once (review on #69): the other one won, so return it,
    -- to its author only, as a retry does.
    perform set_config('resilience.trusted_source', 'off', true);
    select * into v_r from public.clinician_recommendations where circle_id = p_circle_id and client_id = p_client_id;
    if v_r.id is null or v_r.created_by <> v_user then
      perform public.access_denied('not_owner_or_family');
    end if;
    return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
  end;
  perform set_config('resilience.trusted_source', 'off', true);
  perform public.write_audit(p_circle_id, 'clinician_recommendation_added', 'clinician_recommendations', v_r.id,
    jsonb_build_object('kind', v_r.kind));
  return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
end;
$$;

-- Confirm or decline. Confirming takes the schedule the person picks (R13.4, G22).
create function public.decide_clinician_recommendation(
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
  -- The same answer for a missing item and one in another circle (E-3).
  if v_user is null or v_r.id is null
     or not public.has_role(v_r.circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  -- R13.3: only the owner decides a medication reference.
  if v_r.kind = 'medication_schedule_reference'
     and not public.has_role(v_r.circle_id, array['owner']::public.circle_role[]) then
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
      is_medication_related, category, valid_from, valid_to, origin, source_type)
    values (v_r.circle_id, null, v_r.title, p_time_group, nullif(btrim(p_shift_label), ''), p_due_time, false,
      case when v_r.kind in ('activity', 'exercise') then 'activity'::public.task_category else 'other' end,
      v_from, p_valid_to, 'clinician_recommendation', 'clinician_recommendation')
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

-- ---------------------------------------------------------------------------------------------
-- Access: owners and family caregivers read every item; a professional helper reads confirmed
-- items only. No direct writes.
-- ---------------------------------------------------------------------------------------------
revoke all on public.clinician_recommendations from anon, authenticated;
grant select on public.clinician_recommendations to authenticated;
alter table public.clinician_recommendations enable row level security;
alter table public.clinician_recommendations force row level security;
create policy clinician_recommendations_select on public.clinician_recommendations
  for select to authenticated using (
    (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
    or (status = 'confirmed' and (select public.is_member(circle_id)))
  );

revoke all on function public.feature_settings() from public, anon;
grant execute on function public.feature_settings() to authenticated;
revoke all on function public.add_clinician_recommendation(uuid, uuid, public.recommendation_kind, text, text, text, date)
  from public, anon;
grant execute on function public.add_clinician_recommendation(uuid, uuid, public.recommendation_kind, text, text, text, date)
  to authenticated;
revoke all on function public.decide_clinician_recommendation(uuid, text, integer, public.task_time_group, text, time,
  date, date) from public, anon;
grant execute on function public.decide_clinician_recommendation(uuid, text, integer, public.task_time_group, text, time,
  date, date) to authenticated;
