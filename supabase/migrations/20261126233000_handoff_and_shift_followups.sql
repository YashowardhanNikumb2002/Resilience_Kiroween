-- Follow-ups from Suchith's reviews of the merged #47 and #50 (2026-11-26).
--
-- * save_shift(): the `shift_saved` audit entry also holds the caregiver ids on the shift after the
--   save and the ids taken off it (ids only), so a past assignment can be traced to a person.
-- * save_handoff_draft(): a retry that meets an existing client_id returns the draft only to its
--   author.
-- * submit_handoff(): one submitted handoff per shift; a second one is refused with hint
--   `shift_handoff_submitted` (add an addendum instead), backed by a unique partial index.
--
-- The functions are copied from 20261126200000_shifts.sql and 20261126231000_handoffs.sql with
-- only these changes. Push to the hosted project before #53 (20261126235000).

create or replace function public.save_shift(
  p_circle_id uuid,
  p_shift_id uuid,
  p_expected_version integer,
  p_shift_date date,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_label text,
  p_caregiver_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_owner boolean := public.has_role(p_circle_id, array['owner']::public.circle_role[]);
  v_s public.shifts%rowtype;
  v_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_caregiver_ids) x where x is not null), '{}');
  v_removed uuid[];
begin
  if v_user is null or not (
    v_owner
    or (p_shift_id is null
        and public.has_role(p_circle_id, array['family_caregiver']::public.circle_role[])
        and v_user = any (v_ids))
  ) then
    perform public.access_denied('not_owner_or_not_assigned');
  end if;
  if cardinality(v_ids) = 0 or cardinality(v_ids) > 10 then
    raise exception 'Choose between one and ten caregivers for the shift.'
      using errcode = '22023', hint = 'caregivers_invalid';
  end if;
  if exists (select 1 from unnest(v_ids) x where not exists (
    select 1 from public.memberships m where m.circle_id = p_circle_id and m.user_id = x and m.removed_at is null
  )) then
    raise exception 'Everyone on a shift must be in the care circle.'
      using errcode = '22023', hint = 'caregiver_not_member';
  end if;

  if p_shift_id is null then
    perform public.check_version(p_expected_version, null);
    insert into public.shifts (circle_id, shift_date, starts_at, ends_at, label, source_type)
      values (p_circle_id, p_shift_date, p_starts_at, p_ends_at, nullif(btrim(p_label), ''), 'caregiver')
      returning * into v_s;
  else
    select * into v_s from public.shifts where id = p_shift_id and circle_id = p_circle_id for update;
    if v_s.id is null then
      perform public.access_denied('not_owner_or_no_shift');
    end if;
    perform public.check_version(p_expected_version, v_s.version);
    -- Once started, a caregiver on the shift who started it stays on it (review on #47). An
    -- owner who started a shift they are not on is not added by this rule, so they can still
    -- edit it (re-review on #47).
    if v_s.started_by is not null and not (v_s.started_by = any (v_ids))
       and exists (select 1 from public.shift_assignments a
                   where a.shift_id = v_s.id and a.user_id = v_s.started_by) then
      raise exception 'The caregiver who started this shift stays on it.'
        using errcode = '22023', hint = 'shift_starter_kept';
    end if;
    update public.shifts
      set shift_date = p_shift_date, starts_at = p_starts_at, ends_at = p_ends_at,
          label = nullif(btrim(p_label), ''), version = v_s.version
      where id = v_s.id
      returning * into v_s;
    select coalesce(array_agg(a.user_id order by a.user_id), '{}') into v_removed
      from public.shift_assignments a where a.shift_id = v_s.id and not (a.user_id = any (v_ids));
    delete from public.shift_assignments where shift_id = v_s.id and not (user_id = any (v_ids));
  end if;
  insert into public.shift_assignments (shift_id, circle_id, user_id)
    select v_s.id, p_circle_id, x from unnest(v_ids) x
    on conflict (shift_id, user_id) do nothing;
  -- Ids and counts only (P-4). Who is on the shift is in shift_assignments (review on #47).
  perform public.write_audit(p_circle_id, 'shift_saved', 'shifts', v_s.id,
    -- Ids only (P-4): who is on the shift after this save, and who was taken off (review on #47).
    jsonb_build_object('version', v_s.version, 'caregivers', cardinality(v_ids),
                       'caregiver_ids', to_jsonb(v_ids), 'removed_ids', to_jsonb(coalesce(v_removed, '{}'))));
  return jsonb_build_object('id', v_s.id, 'version', v_s.version);
end;
$$;
create or replace function public.save_handoff_draft(
  p_circle_id uuid,
  p_client_id uuid,
  p_expected_version integer,
  p_shift_id uuid,
  p_coverage_caregiver_id uuid default null,
  p_coverage_date date default null,
  p_coverage_start timestamptz default null,
  p_coverage_end timestamptz default null,
  p_next_caregiver_id uuid default null,
  p_completed_care text default null,
  p_exceptions text default null,
  p_observation_highlights text default null,
  p_incidents_response text default null,
  p_next_shift_priorities text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
begin
  if v_user is null or p_client_id is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- The covering caregiver and the next caregiver must be active members of this circle.
  if (p_coverage_caregiver_id is not null and not exists (
        select 1 from public.memberships m where m.circle_id = p_circle_id
          and m.user_id = p_coverage_caregiver_id and m.removed_at is null))
     or (p_next_caregiver_id is not null and not exists (
        select 1 from public.memberships m where m.circle_id = p_circle_id
          and m.user_id = p_next_caregiver_id and m.removed_at is null)) then
    raise exception 'Choose someone in the care circle.' using errcode = '22023', hint = 'caregiver_not_in_circle';
  end if;
  select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id for update;
  if v_h.id is null then
    if p_expected_version is not null then
      perform public.access_denied('not_member_or_no_handoff');
    end if;
    -- Only someone on the shift, an owner or a family caregiver writes its handoff (review on
    -- #50). Otherwise a helper could write one for any shift and read its ABC summaries back.
    if not exists (select 1 from public.shifts s where s.id = p_shift_id and s.circle_id = p_circle_id)
       or not (public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
               or exists (select 1 from public.shift_assignments a
                          where a.shift_id = p_shift_id and a.user_id = v_user)) then
      perform public.access_denied('not_member_or_no_shift');
    end if;
    begin
      insert into public.handoffs (circle_id, shift_id, client_id, coverage_caregiver_id, coverage_date, coverage_start,
        coverage_end, next_caregiver_id, completed_care, exceptions, observation_highlights, incidents_response,
        next_shift_priorities, source_type)
      values (p_circle_id, p_shift_id, p_client_id, p_coverage_caregiver_id, p_coverage_date, p_coverage_start,
        p_coverage_end, p_next_caregiver_id, p_completed_care, p_exceptions, p_observation_highlights,
        p_incidents_response, p_next_shift_priorities, 'caregiver')
      returning * into v_h;
    exception when unique_violation then
      select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id;
      -- A retry returns only the caller's own draft (review on #50).
      if v_h.created_by is distinct from v_user then
        perform public.access_denied('not_member_or_no_handoff');
      end if;
    end;
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  -- Only the author edits a draft, and only while still on the shift or an owner or family
  -- caregiver (re-review on #50). A retry without a version changes nothing (E-4).
  if v_h.created_by <> v_user
     or not (public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
             or exists (select 1 from public.shift_assignments a
                        where a.shift_id = v_h.shift_id and a.user_id = v_user)) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if p_expected_version is null then
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  if v_h.status <> 'draft' then
    raise exception 'A submitted handoff cannot be changed. Add an addendum instead.'
      using errcode = '42501', hint = 'handoff_submitted';
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  update public.handoffs set
    coverage_caregiver_id = p_coverage_caregiver_id, coverage_date = p_coverage_date,
    coverage_start = p_coverage_start, coverage_end = p_coverage_end, next_caregiver_id = p_next_caregiver_id,
    completed_care = p_completed_care, exceptions = p_exceptions, observation_highlights = p_observation_highlights,
    incidents_response = p_incidents_response, next_shift_priorities = p_next_shift_priorities,
    version = v_h.version
  where id = v_h.id
  returning * into v_h;
  return jsonb_build_object('id', v_h.id, 'version', v_h.version);
end;
$$;
create or replace function public.submit_handoff(
  p_handoff_id uuid,
  p_expected_version integer,
  p_confirm_nothing_in_exceptions boolean default false,
  p_confirm_nothing_in_priorities boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
  v_replaced integer;
begin
  select * into v_h from public.handoffs where id = p_handoff_id for update;
  -- The author must still be on the shift, or be an owner or a family caregiver.
  if v_user is null or v_h.id is null or v_h.created_by <> v_user or not public.is_member(v_h.circle_id)
     or not (public.has_role(v_h.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
             or exists (select 1 from public.shift_assignments a
                        where a.shift_id = v_h.shift_id and a.user_id = v_user)) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if v_h.status <> 'draft' then
    raise exception 'This handoff was already submitted.' using errcode = '22023', hint = 'handoff_submitted';
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  -- One submitted handoff per shift (review on #50). A second caregiver on the shift adds an
  -- addendum to the first instead. The unique index below is the backstop.
  if exists (select 1 from public.handoffs o where o.shift_id = v_h.shift_id and o.status = 'submitted') then
    raise exception 'A handoff for this shift was already submitted. Add an addendum to it instead.'
      using errcode = '22023', hint = 'shift_handoff_submitted';
  end if;
  -- R5.6: coverage is required; an empty section needs "Nothing to report?" confirmed.
  if v_h.coverage_caregiver_id is null or v_h.coverage_date is null or v_h.coverage_start is null or v_h.coverage_end is null then
    raise exception 'Add who covered the shift and when.' using errcode = '22023', hint = 'coverage_required';
  end if;
  if coalesce(btrim(v_h.exceptions), '') = '' and not coalesce(p_confirm_nothing_in_exceptions, false) then
    raise exception 'Nothing to report under exceptions?' using errcode = '22023', hint = 'confirm_nothing_in_exceptions';
  end if;
  if coalesce(btrim(v_h.next_shift_priorities), '') = '' and not coalesce(p_confirm_nothing_in_priorities, false) then
    raise exception 'Nothing to report for the next shift?' using errcode = '22023', hint = 'confirm_nothing_in_priorities';
  end if;

  -- Frozen task table (R5.7): the latest entry of each task in this shift.
  insert into public.handoff_items (handoff_id, circle_id, task_definition_id, task_name, is_medication_related,
    status, support_level, not_done_choices, note, source_task_entry_id)
  select v_h.id, v_h.circle_id, x.task_definition_id, x.name, x.is_medication_related, x.status, x.support_level,
         x.not_done_choices, x.non_completion_reason, x.id
  from (
    select distinct on (e.task_definition_id) e.*, d.name, d.is_medication_related
    from public.task_entries e join public.task_definitions d on d.id = e.task_definition_id
    where e.shift_id = v_h.shift_id
    order by e.task_definition_id, e.updated_at desc
  ) x;

  -- Frozen ABC summaries of this shift, "to finish" ones included (R14.10).
  insert into public.handoff_observations (handoff_id, circle_id, observation_id, observed_at, tag_keys, behavior,
    outcome, needs_finishing, escalation_shown)
  select v_h.id, v_h.circle_id, o.id, o.observed_at,
         coalesce((select array_agg(t.tag_key order by t.tag_key) from public.abc_observation_tags t where t.abc_id = o.id), '{}'),
         o.behavior, o.outcome, o.needs_finishing, o.escalation_shown
  from public.abc_observations o where o.shift_id = v_h.shift_id;

  -- Carry-forward (R5.8, S-4).
  insert into public.carried_over_items (circle_id, handoff_id, handoff_item_id, task_definition_id, task_name, kind,
    state, reason_choices, from_shift_id)
  select v_h.circle_id, v_h.id, i.id, i.task_definition_id, i.task_name,
         case when i.is_medication_related then 'medication_check'::public.carried_kind
              when i.status = 'declined' then 'information'
              else 'todo' end,
         case when i.status = 'declined' and not i.is_medication_related then 'shown'::public.carried_state else 'open' end,
         i.not_done_choices, v_h.shift_id
  from public.handoff_items i
  where i.handoff_id = v_h.id
    and (i.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined')
         or (i.is_medication_related and i.status <> 'completed'));
  -- A task carried over again replaces its earlier open item, so it is listed once (review on
  -- #50). The earlier item is closed with a fixed reason and counted in the audit entry.
  with replaced as (
    update public.carried_over_items old set state = 'closed', closed_by = v_user, closed_at = now(),
      close_reason = 'Carried over again in a later handoff.'
    where old.circle_id = v_h.circle_id and old.state = 'open' and old.handoff_id <> v_h.id
      and old.task_definition_id in (
        select c.task_definition_id from public.carried_over_items c
        where c.handoff_id = v_h.id and c.state = 'open' and c.task_definition_id is not null)
    returning 1
  )
  select count(*) into v_replaced from replaced;

  update public.handoffs set status = 'submitted', submitted_at = now(),
    confirmed_nothing_in_exceptions = coalesce(p_confirm_nothing_in_exceptions, false) and coalesce(btrim(v_h.exceptions), '') = '',
    confirmed_nothing_in_priorities = coalesce(p_confirm_nothing_in_priorities, false) and coalesce(btrim(v_h.next_shift_priorities), '') = '',
    version = v_h.version
  where id = v_h.id
  returning * into v_h;
  perform public.write_audit(v_h.circle_id, 'handoff_submitted', 'handoffs', v_h.id,
    jsonb_build_object('items', (select count(*) from public.handoff_items where handoff_id = v_h.id),
                       'carried_over', (select count(*) from public.carried_over_items where handoff_id = v_h.id),
                       'replaced', v_replaced));
  return jsonb_build_object('id', v_h.id, 'version', v_h.version, 'submitted_at', v_h.submitted_at);
end;
$$;

create unique index handoffs_one_submitted_per_shift on public.handoffs (shift_id) where status = 'submitted';
