-- Task 5.1: the progress views (R8.1, R8.2, R8.4, R8.5, R8.7, R4.9; design "Progress and Pattern
-- Design").
--
-- Views cannot take a period, so each view has one row per day (or per event) and the screen
-- filters to the period it shows (default 7 days). Days are in the circle's time zone.
--
-- * Detailed views, for owners and family caregivers (matrix: "Progress overview R / R / summary
--   only"). They run as the caller (security_invoker), so the base tables' RLS applies, and they
--   also return rows only to an owner or a family caregiver, because a professional helper reads
--   progress as counts only even where they can read the base rows:
--     progress_task_support_v        support level per task and day (latest completed entry)
--     progress_status_counts_v       task entries per day, status and recorder
--     progress_comfort_observations_v ABC rows with a positive or neutral tag, or a more
--                                    comfortable outcome (ids, tags and outcome, no free text)
--     progress_handoff_continuity_v  handoffs submitted, read and carried-over items closed
-- * progress_summary_counts(circle, from, to): counts per day and measure for every member of the
--   circle, helpers included, with no notes, no names and no ids. The design called it
--   `progress_summary_helper_v`; it is a function because it must count rows a helper cannot read
--   one by one, and every view in public runs as the caller (pgTAP rule, review on PR #10).
-- * Every row names who recorded it, so one observer's view is not shown as consensus (R8.7).
--   Support level stays per task and is never added into one number (R4.9). No column is called
--   score, stage, decline, severity, rank or risk (R8.5; checked by a test over the whole schema).
-- * "Follow-ups closed" (R8.1): the app has no separate "close a follow-up" action yet; closing
--   a carried-over item is the closest record, so continuity counts that. Open for Yash and
--   Nishita.
--
-- Push to the hosted project after #55 (20261127010000).

create view public.progress_task_support_v with (security_invoker = true) as
  select distinct on (e.task_definition_id, e.entry_date)
         e.circle_id, e.task_definition_id, d.name as task_name, d.is_medication_related,
         e.entry_date, e.support_level, e.id as task_entry_id, e.created_by as recorded_by,
         e.updated_at as recorded_at
    from public.task_entries e
    join public.task_definitions d on d.id = e.task_definition_id
   where e.status = 'completed' and e.support_level is not null
     and public.has_role(e.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
   order by e.task_definition_id, e.entry_date, e.updated_at desc;

create view public.progress_status_counts_v with (security_invoker = true) as
  select e.circle_id, e.entry_date, e.status, e.created_by as recorded_by, count(*)::integer as entries
    from public.task_entries e
   where public.has_role(e.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
   group by e.circle_id, e.entry_date, e.status, e.created_by;

create view public.progress_comfort_observations_v with (security_invoker = true) as
  select o.circle_id, o.id as observation_id, o.observed_at,
         (o.observed_at at time zone c.time_zone)::date as observed_on,
         coalesce((select array_agg(t.tag_key order by t.tag_key)
                     from public.abc_observation_tags t where t.abc_id = o.id), '{}') as tag_keys,
         o.outcome, o.source, o.created_by as recorded_by
    from public.abc_observations o
    join public.care_circles c on c.id = o.circle_id
   where public.has_role(o.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and (o.outcome = 'more_comfortable' or exists (
           select 1 from public.abc_observation_tags t
           join public.behavior_tags b on b.key = t.tag_key
           where t.abc_id = o.id and b.polarity in ('positive', 'neutral')));

create view public.progress_handoff_continuity_v with (security_invoker = true) as
  select h.circle_id, 'handoff_submitted'::text as event, h.id as record_id,
         (h.submitted_at at time zone c.time_zone)::date as event_on, h.submitted_at as event_at,
         h.created_by as recorded_by
    from public.handoffs h join public.care_circles c on c.id = h.circle_id
   where h.status = 'submitted'
     and public.has_role(h.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
  union all
  select r.circle_id, 'handoff_read', r.handoff_id,
         (r.read_at at time zone c.time_zone)::date, r.read_at, r.user_id
    from public.handoff_reads r join public.care_circles c on c.id = r.circle_id
   where public.has_role(r.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
  union all
  select i.circle_id, 'carried_over_closed', i.id,
         (i.closed_at at time zone c.time_zone)::date, i.closed_at, i.closed_by
    from public.carried_over_items i join public.care_circles c on c.id = i.circle_id
   where i.state in ('completed', 'closed')
     and public.has_role(i.circle_id, array['owner', 'family_caregiver']::public.circle_role[]);

-- Counts only, for every member of the circle (helpers included). A function rather than a view,
-- because it counts rows a helper cannot read one by one, and every view in public runs as the
-- caller (pgTAP rule from the review on PR #10). It checks membership itself, takes the period,
-- and returns no notes, no names and no ids.
create function public.progress_summary_counts(p_circle_id uuid, p_from date, p_to date)
returns table (on_date date, measure text, entries integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'Choose a period of up to 93 days.' using errcode = '22023', hint = 'period_invalid';
  end if;
  return query
  select x.on_date, x.measure, count(*)::integer
    from (
      select e.entry_date as on_date, 'tasks_' || e.status::text as measure
        from public.task_entries e
       where e.circle_id = p_circle_id
      union all
      select (o.observed_at at time zone c.time_zone)::date, 'comfort_observations'
        from public.abc_observations o join public.care_circles c on c.id = o.circle_id
       where o.circle_id = p_circle_id and (o.outcome = 'more_comfortable' or exists (
             select 1 from public.abc_observation_tags t
             join public.behavior_tags b on b.key = t.tag_key
             where t.abc_id = o.id and b.polarity in ('positive', 'neutral')))
      union all
      select (h.submitted_at at time zone c.time_zone)::date, 'handoffs_submitted'
        from public.handoffs h join public.care_circles c on c.id = h.circle_id
       where h.circle_id = p_circle_id and h.status = 'submitted'
      union all
      select (i.closed_at at time zone c.time_zone)::date, 'carried_over_closed'
        from public.carried_over_items i join public.care_circles c on c.id = i.circle_id
       where i.circle_id = p_circle_id and i.state in ('completed', 'closed')
    ) x
   where x.on_date between p_from and p_to
   group by x.on_date, x.measure
   order by x.on_date, x.measure;
end;
$$;
revoke all on function public.progress_summary_counts(uuid, date, date) from public, anon;
grant execute on function public.progress_summary_counts(uuid, date, date) to authenticated;

revoke all on public.progress_task_support_v, public.progress_status_counts_v,
  public.progress_comfort_observations_v, public.progress_handoff_continuity_v from public, anon, authenticated;
grant select on public.progress_task_support_v, public.progress_status_counts_v,
  public.progress_comfort_observations_v, public.progress_handoff_continuity_v to authenticated;
