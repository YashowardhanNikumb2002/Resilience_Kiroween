-- Task 4.3, database half: what the guidance service may know about the circle (R7.8, R7.9, R2.6,
-- review on #22).
--
-- * guidance_consent(): the circle's current consent flags for guidance, for any active member.
--   Consents are owner-only (1.1), but guidance for every caregiver must follow them, so this
--   returns only the two flags guidance needs and nothing else from the consent record.
-- * guidance_record_signals(): the record-based red-flag signals (design "Red-flag rules"), as
--   true or false only. A professional helper cannot read other caregivers' ABC records, so the
--   function never returns ids, notes or counts, only whether each signal holds.
--     unresolved_tasks    the same task not completed on its 3 most recent recorded days (in the
--                         last 14 days)
--     escalating_support  a "Pattern noticed" support card in the last 7 days (P1; false until
--                         those cards exist)
--     record_flag         an observation in the last 24 hours that showed the urgent notice, or
--                         is tagged "Medication declined" (Nishita's rule from 7.3, adjusted to the
--                         tags that exist; her OK is asked for on #57)
--   Which signals count is decided by the approved red-flag rules (`red_flag_rules`, kind
--   `record`), not here.
--
-- Push to the hosted project after #68 (20261127074000). Renamed from 20261127070000 when #66
-- to #68 reached main first, so it still sorts after the last migration on hosted.

create function public.guidance_consent(p_circle_id uuid)
returns table (personalized_guidance boolean, ai_assistance boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  return query
  select coalesce(c.purpose_personalized_guidance, false), coalesce(c.allow_ai_assistance, false)
    from (select 1) one
    left join lateral (
      select x.purpose_personalized_guidance, x.allow_ai_assistance from public.consents x
       where x.circle_id = p_circle_id and x.revoked_at is null
       order by x.created_at desc limit 1) c on true;
end;
$$;

create function public.guidance_record_signals(p_circle_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_unresolved boolean;
  v_support boolean;
  v_flag boolean;
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id,
       array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[]) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- Per task, its 3 most recent recorded days (the latest entry of each day); all 3 not completed.
  select exists (
    select 1 from (
      select d.task_definition_id, d.entry_date, d.status,
             row_number() over (partition by d.task_definition_id order by d.entry_date desc) as n
        from (
          select distinct on (e.task_definition_id, e.entry_date) e.task_definition_id, e.entry_date, e.status
            from public.task_entries e
           where e.circle_id = p_circle_id and e.entry_date >= current_date - 14
           order by e.task_definition_id, e.entry_date, e.updated_at desc, e.id desc
        ) d
    ) r
    where r.n <= 3
    group by r.task_definition_id
    having count(*) = 3 and bool_and(r.status <> 'completed')
  ) into v_unresolved;
  select exists (
    select 1 from public.review_flags f
     where f.circle_id = p_circle_id and f.kind = 'support_pattern'
       and f.created_at >= now() - interval '7 days' and f.dismissed_at is null
  ) into v_support;
  select exists (
    select 1 from public.abc_observations o
     where o.circle_id = p_circle_id and o.observed_at >= now() - interval '24 hours'
       and (o.escalation_shown or exists (
             select 1 from public.abc_observation_tags t
              where t.abc_id = o.id and t.tag_key = 'medication_declined'))
  ) into v_flag;
  return jsonb_build_object('unresolved_tasks', v_unresolved, 'escalating_support', v_support,
                            'record_flag', v_flag);
end;
$$;

revoke all on function public.guidance_consent(uuid) from public, anon;
revoke all on function public.guidance_record_signals(uuid) from public, anon;
grant execute on function public.guidance_consent(uuid) to authenticated;
grant execute on function public.guidance_record_signals(uuid) to authenticated;
