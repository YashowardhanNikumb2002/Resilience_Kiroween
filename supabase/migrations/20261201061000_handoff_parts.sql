-- Task 3.10 after task 1.14 (#131, R5.12, R5.15, R20): the OD-44 handoff under each member's
-- handoff parts. Review on #138 by Suchith, 2026-12-01.
--
-- * is_good_moment(tag_keys): a moment with at least one positive tag and no concern tag. Neutral
--   tags do not change it. One definition for the handoff summary and read_handoff(). Internal.
-- * read_handoff(): good moments now follow the good moments part (they followed incident details
--   before, because the OD-44 handoff has no observation_highlights text). Redefined in full from
--   20261201011000; only the observations block differs, plus a good_moment key.
-- * handoff_signoff(): the tasks not added need the task summary part (or the owner or author).
--   The tasks added to the next shift need the task summary part too, unless the reader is the
--   next caregiver or on a shift those tasks were added to (R5.12: the next caregiver always sees
--   them). The note and the signature reach every reader, like next_shift_priorities. Also returns
--   hidden_parts, so the screen says what is not shared.
-- * handoff_summary(): the "positive" flag uses is_good_moment(). Redefined in full from
--   20261201060000; only that expression differs. Its behavior and consequence text goes to anyone
--   who may write the shift's handoff (owner, family caregiver, a caregiver on the shift) before
--   submit, without the incident details part: writers need the records to write the handoff.
-- Push after 20261201060000.

create function public.is_good_moment(p_tag_keys text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from unnest(coalesce(p_tag_keys, '{}')) k
                   join public.behavior_tags b on b.key = k where b.polarity = 'positive')
     and not exists (select 1 from unnest(coalesce(p_tag_keys, '{}')) k
                       join public.behavior_tags b on b.key = k where b.polarity = 'concern');
$$;
revoke all on function public.is_good_moment(text[]) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- read_handoff: good moments follow the good moments part.
-- ---------------------------------------------------------------------------------------------
create or replace function public.read_handoff(p_handoff_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_access text := public.handoff_access(p_handoff_id);
  v_h public.handoffs%rowtype;
  v_full boolean;
  v_all boolean;
  v_ts boolean; v_gm boolean; v_id boolean;
  v_share_cc boolean; v_share_ex boolean; v_share_oh boolean; v_share_ir boolean;
begin
  if (select auth.uid()) is null or v_access is null then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  select * into v_h from public.handoffs where id = p_handoff_id;
  v_full := v_access = 'full';
  -- The owner and the author see every part. Everyone else sees the parts the owner switched on
  -- for them (R5.12, R20): the task summary (completed care, exceptions and the task table), good
  -- moments (observation highlights) and incident details (incidents and every ABC summary).
  v_all := public.has_role(v_h.circle_id, array['owner']::public.circle_role[])
           or v_h.created_by = (select auth.uid());
  v_ts := v_all or public.has_access(v_h.circle_id, 'handoff_task_summary');
  v_gm := v_all or public.has_access(v_h.circle_id, 'handoff_good_moments');
  v_id := v_all or public.has_access(v_h.circle_id, 'handoff_incident_details');
  v_share_cc := v_ts;
  v_share_ex := v_ts;
  v_share_oh := v_gm;
  v_share_ir := v_id;
  return jsonb_build_object(
    'id', v_h.id, 'circle_id', v_h.circle_id, 'shift_id', v_h.shift_id, 'status', v_h.status,
    'version', v_h.version, 'author_id', v_h.created_by, 'submitted_at', v_h.submitted_at,
    'view', v_access,
    'coverage', jsonb_build_object('caregiver_id', v_h.coverage_caregiver_id, 'date', v_h.coverage_date,
      'start', v_h.coverage_start, 'end', v_h.coverage_end, 'next_caregiver_id', v_h.next_caregiver_id),
    'next_shift_priorities', v_h.next_shift_priorities,
    'confirmed_nothing_in_priorities', v_h.confirmed_nothing_in_priorities,
    -- Shared sections, or null when hidden from this helper (the screen says it is not shared).
    'completed_care', case when v_share_cc then v_h.completed_care end,
    'exceptions', case when v_share_ex then v_h.exceptions end,
    'confirmed_nothing_in_exceptions', case when v_share_ex then v_h.confirmed_nothing_in_exceptions end,
    'observation_highlights', case when v_share_oh then v_h.observation_highlights end,
    'incidents_response', case when v_share_ir then v_h.incidents_response end,
    'hidden_parts', to_jsonb(array_remove(array[
      case when not v_ts then 'task_summary' end, case when not v_gm then 'good_moments' end,
      case when not v_id then 'incident_details' end
    ], null)),
    'hidden_sections', to_jsonb(array_remove(array[
      case when not v_share_cc then 'completed_care' end, case when not v_share_ex then 'exceptions' end,
      case when not v_share_oh then 'observation_highlights' end, case when not v_share_ir then 'incidents_response' end
    ], null)),
    -- The task table is part of the task summary. Tasks added to the next shift are always shown,
    -- through carried_over_items and the start panel, not here.
    'items', case when not v_ts then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'support_level', i.support_level,
        'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id), '[]'::jsonb) end,
    -- ABC summaries: all of them with incident details. Good moments with the good moments part
    -- (R5.15). Otherwise only the ones that showed the urgent safety notice (the safety exception,
    -- R5.12). A moment with any concern tag is an incident detail, never a good moment.
    'observations', coalesce((select jsonb_agg(jsonb_build_object(
        'observed_at', o.observed_at, 'tag_keys', o.tag_keys, 'behavior', o.behavior,
        'outcome', case when v_share_ir or (v_gm and public.is_good_moment(o.tag_keys)) then o.outcome end,
        'needs_finishing', o.needs_finishing, 'escalation_shown', o.escalation_shown,
        'good_moment', public.is_good_moment(o.tag_keys),
        'shared_for_safety', not v_share_ir and not (v_gm and public.is_good_moment(o.tag_keys)))
        order by o.observed_at)
      from public.handoff_observations o
      where o.handoff_id = v_h.id
        and (v_share_ir or o.escalation_shown or (v_gm and public.is_good_moment(o.tag_keys)))), '[]'::jsonb),
    -- Addenda (corrections after submit) reach everyone who may read the handoff, helpers too,
    -- so a correction is never hidden from the next caregiver (Nishita/Yash, review on #50).
    'addenda', coalesce((select jsonb_agg(jsonb_build_object(
        'author_id', a.author_id, 'created_at', a.created_at, 'text', a.text) order by a.created_at)
      from public.handoff_addenda a where a.handoff_id = v_h.id), '[]'::jsonb),
    'read_by', case when v_full then coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', r.user_id, 'read_at', r.read_at) order by r.read_at)
      from public.handoff_reads r where r.handoff_id = v_h.id), '[]'::jsonb) end
  );
end;
$$;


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
    'hidden_parts', case when v_ts then '[]'::jsonb else '["task_summary"]'::jsonb end
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- handoff_summary: one definition of a good moment.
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
      where o.shift_id = v_s.id and (v_family or o.created_by = (select auth.uid()))), '[]'::jsonb)
  );
end;
$$;

