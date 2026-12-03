-- submit_intake() with both changes: the "details" field from 20261201075000 (task details, #115)
-- and "all_mine" from 20261201072000 (#113). 20261201075000 redefines submit_intake() from the
-- intake version and runs after 20261201072000, so on its own it would drop "all_mine". This file
-- is the one definition that has both. From #113's note: submit_intake() returns "all_mine": true
-- when every section it sent was last saved by the caller (review on #113). The submit route used to check this in a separate query before calling
-- submit_intake(), so a family caregiver's save that landed in between was sent too, and its
-- drafts, written as the owner, were then confirmed by the owner's save without the owner seeing
-- them. Now the check reads the same rows the function locks and sends, in the same transaction.
-- The role check is owner only (OD-46, R15.10), as in 20261201072500 on main. Do not widen it.
-- Everything else is unchanged from 20261201075000 (task details). Signature and grants unchanged.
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
  v_all_mine boolean := true;
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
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
    -- Read from the row this loop has locked, so a save by someone else cannot slip in between
    -- this check and the drafts made from it (review on #113).
    v_all_mine := v_all_mine and v_f.updated_by = v_user;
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
                            'essentials_done', public.intake_essentials_done(p_circle_id),
                            'all_mine', v_all_mine);
end;
$$;

