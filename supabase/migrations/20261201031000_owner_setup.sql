-- Task 1.13 (OD-44, R15.8, database half): the owner's first-time setup.
--
-- The steps, in order (R15.8): the care circle, the person's profile and intake Essentials, the
-- caregivers with an invite link each, the schedule, then each caregiver's access. Nothing about a
-- step is stored: each one is read from the real records, so an owner who stops after any step
-- comes back to the same place, and a step done some other way (for example from More) counts.
--
-- * care_circles.setup_finished_at: set once by finish_owner_setup(). After that the setup is not
--   shown again. A seeded demo circle (demo_key set) never needs the setup.
-- * owner_setup_progress(circle): owner only. Returns whether the setup is needed, each step with
--   done or not, and the first open step. Access is optional: the defaults are safe (R20.2), so it
--   never holds the owner back.
-- * finish_owner_setup(circle): owner only. Needs the four required steps done. The owner may make
--   the schedule before anyone has joined (R15.8), so "caregivers" needs one invite link, not a
--   joined member. Writes one `owner_setup_finished` audit entry.
-- Push after 20261201022000 (task 3.12) if that is merged; it does not depend on it. Needs
-- 20261201030000 (the audit action) first.
alter table public.care_circles add column setup_finished_at timestamptz;
create function public.owner_setup_steps(p_circle_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_array(
    jsonb_build_object('key', 'circle', 'done', true, 'optional', false),
    jsonb_build_object('key', 'profile', 'optional', false, 'done',
      exists (select 1 from public.person_profiles p where p.circle_id = p_circle_id)
      and (select count(*) = 4 from public.intake_forms f
            where f.circle_id = p_circle_id and f.status in ('submitted', 'reviewed')
              and f.section in ('identity_connection', 'daily_support', 'hearing_vision', 'stressful_situations'))),
    -- An invite link that was not cancelled (open, used or out of date), or someone already in.
    jsonb_build_object('key', 'caregivers', 'optional', false, 'done',
      exists (select 1 from public.invitations i where i.circle_id = p_circle_id and i.cancelled_at is null)
      or exists (select 1 from public.memberships m
                  where m.circle_id = p_circle_id and m.role <> 'owner' and m.removed_at is null)),
    jsonb_build_object('key', 'schedule', 'optional', false, 'done',
      exists (select 1 from public.shifts s where s.circle_id = p_circle_id)),
    jsonb_build_object('key', 'access', 'optional', true, 'done',
      (select c.setup_finished_at is not null from public.care_circles c where c.id = p_circle_id))
  );
$$;
revoke all on function public.owner_setup_steps(uuid) from public, anon, authenticated;
create function public.owner_setup_progress(p_circle_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_c public.care_circles%rowtype;
  v_steps jsonb;
  v_next text;
begin
  -- Outsiders and other roles get the same refusal for a real and a missing circle (E-3).
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  select * into v_c from public.care_circles where id = p_circle_id;
  v_steps := public.owner_setup_steps(p_circle_id);
  select s ->> 'key' into v_next
    from jsonb_array_elements(v_steps) with ordinality as t(s, n)
   where not (s ->> 'done')::boolean
   order by n limit 1;
  return jsonb_build_object(
    'required', v_c.demo_key is null and v_c.setup_finished_at is null,
    'demo', v_c.demo_key is not null,
    'finished_at', v_c.setup_finished_at,
    'steps', v_steps,
    'next', v_next,
    'can_finish', not exists (
      select 1 from jsonb_array_elements(v_steps) s
       where not (s ->> 'optional')::boolean and not (s ->> 'done')::boolean)
  );
end;
$$;
revoke all on function public.owner_setup_progress(uuid) from public, anon;
grant execute on function public.owner_setup_progress(uuid) to authenticated;
create function public.finish_owner_setup(p_circle_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.care_circles%rowtype;
  v_open text[];
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  select * into v_c from public.care_circles where id = p_circle_id for update;
  -- Finishing twice keeps the first time and writes no second entry.
  if v_c.setup_finished_at is not null then
    return jsonb_build_object('finished_at', v_c.setup_finished_at);
  end if;
  select coalesce(array_agg(s ->> 'key'), '{}') into v_open
    from jsonb_array_elements(public.owner_setup_steps(p_circle_id)) s
   where not (s ->> 'optional')::boolean and not (s ->> 'done')::boolean;
  if cardinality(v_open) > 0 then
    raise exception 'Some setup steps are still open.'
      using errcode = '22023', hint = 'setup_steps_open';
  end if;
  update public.care_circles set setup_finished_at = now() where id = p_circle_id
    returning * into v_c;
  perform public.write_audit(p_circle_id, 'owner_setup_finished', 'care_circles', p_circle_id, '{}'::jsonb);
  return jsonb_build_object('finished_at', v_c.setup_finished_at);
end;
$$;
revoke all on function public.finish_owner_setup(uuid) from public, anon;
grant execute on function public.finish_owner_setup(uuid) to authenticated;
