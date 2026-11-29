-- Good moments (task 3.10's database half, OD-38, R14.11, R5.15; design "good_moments_v").
--
-- One row per positive tag on an ABC observation. The note is the observation's `consequence`,
-- where a Good moment's optional "What helped?" note is saved (quick_log_observation, 3.2).
-- Text only: there is no photo column.
--
-- It runs as the caller (security_invoker), so the rules of abc_observations apply: owners and
-- family caregivers read every good moment in the circle, a professional helper only their own
-- (the same as ABC records). The shift-start and handoff screens filter on shift_id for "Good
-- moments today"; the Good moments list filters on circle_id.
--
-- Push to the hosted project after #66 (20261127072000).
create view public.good_moments_v with (security_invoker = true) as
  select o.id, o.circle_id, o.shift_id, o.observed_at, t.tag_key, o.consequence as note,
         o.created_by as author_id
    from public.abc_observations o
    join public.abc_observation_tags t on t.abc_id = o.id
    join public.behavior_tags b on b.key = t.tag_key
   where b.polarity = 'positive';
revoke all on public.good_moments_v from public, anon, authenticated;
grant select on public.good_moments_v to authenticated;
