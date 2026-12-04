-- Tasks 3.12 and 3.10 (R16.5): the handoff carries the preparation task's status.
--
-- * handoff_prep_of_shift(shift): internal; the status of the shift's preparation task
--   ('pending', 'done' or 'not_needed'), when it was settled and the lead time. Null when the
--   shift has none. The friendly line is not included (free text stays out of the handoff).
-- * handoff_summary(): the writers of the handoff see the task's status in the summary ("prep").
-- * handoff_signoff(): the task belongs to the task summary part (R20, member_handoff_sections).
--   A reader without that part does not get it, unless they are the next caregiver, who always
--   gets what was handed to them (R5.12). Redefined in full from 20261201061000; only the "prep"
--   key is new. A pending task still never blocks submit: submit_handoff() does not read it.
-- Push after 20261203210000. Additive: create or replace only.
create function public.handoff_prep_of_shift(p_shift_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('status', p.status, 'completed_at', p.completed_at, 'lead_minutes', p.lead_minutes)
    from public.shift_prep_tasks p where p.shift_id = p_shift_id;
$$;
revoke all on function public.handoff_prep_of_shift(uuid) from public, anon, authenticated;
-- ---------------------------------------------------------------------------------------------
-- handoff_signoff: the task lists follow the task summary part (R5.12, R20).
-- ---------------------------------------------------------------------------------------------
create or replace function public.handoff_signoff(p_handoff_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
  v_full boolean;
  v_ts boolean;
  v_next boolean;
begin
  if v_user is null or not public.can_read_handoff(p_handoff_id) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  select * into v_h from public.handoffs where id = p_handoff_id;
  v_full := public.handoff_access(p_handoff_id) = 'full';
  v_ts := public.has_role(v_h.circle_id, array['owner']::public.circle_role[])
          or v_h.created_by = v_user
          or public.has_access(v_h.circle_id, 'handoff_task_summary');
  -- The next caregiver: named on the handoff, or on a shift the added tasks went to.
  v_next := v_h.next_caregiver_id = v_user or exists (
    select 1 from public.shift_tasks st
      join public.shift_assignments a on a.shift_id = st.shift_id
     where st.added_from_handoff_id = v_h.id and a.user_id = v_user);
  return jsonb_build_object(
    'id', v_h.id, 'note', v_h.note, 'signed_initials', v_h.signed_initials, 'signed_at', v_h.signed_at,
    'author_id', v_h.created_by, 'next_caregiver_id', v_h.next_caregiver_id,
    'added', case when v_ts or v_next then coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id and i.carry_choice = 'add'), '[]'::jsonb)
      else '[]'::jsonb end,
    -- The choices for the tasks not added, for readers of the whole handoff with the task summary.
    'not_added', case when v_full and v_ts then coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id and i.carry_choice = 'dont_add'), '[]'::jsonb) end,
    'hidden_parts', case when v_ts then '[]'::jsonb else '["task_summary"]'::jsonb end,
    -- The preparation task of the shift (R16.5): pending, done or not needed. Null when the owner
    -- did not add one, or when this reader may not see it.
    'prep', case when v_ts or v_next then public.handoff_prep_of_shift(v_h.shift_id) end
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- handoff_summary: adds the preparation task.
-- ---------------------------------------------------------------------------------------------
create or replace function public.handoff_summary(p_shift_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s public.shifts%rowtype;
  v_family boolean;
  v_next record;
begin
  select * into v_s from public.shifts where id = p_shift_id;
  if (select auth.uid()) is null or v_s.id is null or not public.can_write_shift_handoff(p_shift_id) then
    perform public.access_denied('not_member_or_no_shift');
  end if;
  v_family := public.has_role(v_s.circle_id, array['owner', 'family_caregiver']::public.circle_role[]);
  select * into v_next from public.handoff_next_shift(p_shift_id);
  return jsonb_build_object(
    'shift', jsonb_build_object('id', v_s.id, 'starts_at', v_s.starts_at, 'ends_at', v_s.ends_at,
      'label', v_s.label, 'shift_date', v_s.shift_date),
    'caregiver_ids', coalesce((select jsonb_agg(a.user_id order by a.user_id) from public.shift_assignments a
                                where a.shift_id = v_s.id), '[]'::jsonb),
    'next', case when v_next.shift_id is null then null else jsonb_build_object(
      'shift_id', v_next.shift_id, 'starts_at', v_next.starts_at, 'caregiver_id', v_next.caregiver_id) end,
    'tasks', coalesce((select jsonb_agg(jsonb_build_object(
        'task_definition_id', t.task_definition_id, 'task_name', t.task_name,
        'is_medication_related', t.is_medication_related, 'status', t.status,
        'support_level', t.support_level, 'not_done_choices', t.not_done_choices,
        'recorded_by', t.recorded_by, 'recorded_at', t.recorded_at,
        'unfinished', t.unfinished, 'default_choice', t.default_choice)
        order by t.unfinished, t.sort_order, t.task_name)
      from public.handoff_shift_tasks(v_s.id) t), '[]'::jsonb),
    -- Good moments and incidents of the shift (R5.4, R5.15, R14.10). A helper sees only their own,
    -- as with the observation table itself.
    'moments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', o.id, 'observed_at', o.observed_at, 'tag_keys', o.tag_keys, 'behavior', o.behavior,
        'consequence', o.consequence, 'needs_finishing', o.needs_finishing,
        'escalation_shown', o.escalation_shown, 'recorded_by', o.created_by,
        'positive', public.is_good_moment(o.tag_keys))
        order by o.observed_at)
      from public.abc_observations o
      where o.shift_id = v_s.id and (v_family or o.created_by = (select auth.uid()))), '[]'::jsonb),
    -- The preparation task (R16.5), for the writers of the handoff.
    'prep', public.handoff_prep_of_shift(v_s.id)
  );
end;
$$;

