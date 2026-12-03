-- Only the owner confirms or declines a clinician-recommended item (2026-11-29, Suchith; for Yash
-- to review and Nishita to confirm, because R13.3 lets a family caregiver confirm the four
-- non-medication kinds). Family caregivers still add items; they wait for the owner. The owner's
-- own items are confirmed in the same request by POST /api/recommendations, which calls
-- add_clinician_recommendation() and then this function, so no database change is needed for that.
--
-- decide_clinician_recommendation() is redefined in full from 20261128011000_clinician_recommendations.sql with
-- only the role check changed. Signature and grants are unchanged.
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

