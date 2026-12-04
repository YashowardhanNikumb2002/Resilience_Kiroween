-- Every member of a care circle can mark a medication task as confirmed (Suchith, 2026-12-04).
-- This replaces the role defaults in R20.2, where a professional helper started with
-- "Can verify medication" off. Nishita approves the change in the pull request.
--
-- * Existing members: every row is set to true.
-- * New rows and role changes: a trigger keeps the value true for every writer (invite
--   acceptance, change_role(), set_member_access(), reset_demo()), so none of them need changing.
-- * The column default becomes true, and a check states the rule.
-- * The medication checks still read the column, so they now pass for every active member.
-- * set_member_access() refuses can_verify_medication = false (hint medication_always_on), so the
--   audit log never records a change the trigger undid. Copied from 20261201011000 with that one
--   change.
--
-- Push after 20261203230000.
create function public.memberships_everyone_verifies_medication()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.can_verify_medication := true;
  return new;
end;
$$;

create trigger memberships_everyone_verifies_medication
  before insert or update of can_verify_medication, role on public.memberships
  for each row execute function public.memberships_everyone_verifies_medication();

update public.memberships set can_verify_medication = true where not can_verify_medication;

alter table public.memberships alter column can_verify_medication set default true;
alter table public.memberships drop constraint memberships_owner_verifies;
alter table public.memberships add constraint memberships_everyone_verifies
  check (can_verify_medication);

create or replace function public.set_member_access(p_circle_id uuid, p_user_id uuid, p_changes jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_m public.memberships%rowtype;
  v_key text;
  v_old_parts text[];
  v_new_parts text[];
  v_diff jsonb := '{}'::jsonb;
  v_switches constant text[] := array['can_edit_plan', 'can_see_trends', 'can_see_other_shifts', 'can_verify_medication'];
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  select * into v_m from public.memberships
   where circle_id = p_circle_id and user_id = p_user_id and removed_at is null
   for update;
  -- A missing member and an owner look the same (E-3). An owner always has every switch.
  if v_m.id is null or v_m.role = 'owner' then
    perform public.access_denied('not_owner_or_no_member');
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'Choose what to change.' using errcode = '22023', hint = 'access_change_invalid';
  end if;
  for v_key in select jsonb_object_keys(p_changes) loop
    if v_key = 'handoff_sections' then
      if jsonb_typeof(p_changes -> v_key) <> 'array' or exists (
           select 1 from jsonb_array_elements(p_changes -> v_key) x
            where jsonb_typeof(x) <> 'string'
               or not (x #>> '{}' = any (enum_range(null::public.member_handoff_part)::text[]))) then
        raise exception 'Choose task_summary, good_moments or incident_details.'
          using errcode = '22023', hint = 'access_change_invalid';
      end if;
    elsif not (v_key = any (v_switches)) or jsonb_typeof(p_changes -> v_key) <> 'boolean' then
      raise exception 'Choose what to change.' using errcode = '22023', hint = 'access_change_invalid';
    end if;
  end loop;

  if p_changes ? 'can_edit_plan' and (p_changes ->> 'can_edit_plan')::boolean is distinct from v_m.can_edit_plan then
    v_diff := v_diff || jsonb_build_object('can_edit_plan', jsonb_build_object('from', v_m.can_edit_plan, 'to', (p_changes ->> 'can_edit_plan')::boolean));
  end if;
  if p_changes ? 'can_see_trends' and (p_changes ->> 'can_see_trends')::boolean is distinct from v_m.can_see_trends then
    v_diff := v_diff || jsonb_build_object('can_see_trends', jsonb_build_object('from', v_m.can_see_trends, 'to', (p_changes ->> 'can_see_trends')::boolean));
  end if;
  if p_changes ? 'can_see_other_shifts' and (p_changes ->> 'can_see_other_shifts')::boolean is distinct from v_m.can_see_other_shifts then
    v_diff := v_diff || jsonb_build_object('can_see_other_shifts', jsonb_build_object('from', v_m.can_see_other_shifts, 'to', (p_changes ->> 'can_see_other_shifts')::boolean));
  end if;
  -- Everyone can verify medication (2026-12-04). Turning it off is refused, so the audit log never
  -- records a change that did not happen. Sending true is accepted and changes nothing.
  if p_changes ? 'can_verify_medication' and not (p_changes ->> 'can_verify_medication')::boolean then
    raise exception 'Everyone in the care circle can confirm medication. This cannot be turned off.'
      using errcode = '22023', hint = 'medication_always_on';
  end if;
  update public.memberships set
    can_edit_plan = coalesce((p_changes ->> 'can_edit_plan')::boolean, can_edit_plan),
    can_see_trends = coalesce((p_changes ->> 'can_see_trends')::boolean, can_see_trends),
    can_see_other_shifts = coalesce((p_changes ->> 'can_see_other_shifts')::boolean, can_see_other_shifts)
  where id = v_m.id;

  if p_changes ? 'handoff_sections' then
    select coalesce(array_agg(section::text order by section), '{}') into v_old_parts
      from public.member_handoff_sections where circle_id = p_circle_id and user_id = p_user_id;
    select coalesce(array_agg(distinct x order by x), '{}') into v_new_parts
      from jsonb_array_elements_text(p_changes -> 'handoff_sections') x;
    if v_old_parts is distinct from v_new_parts then
      delete from public.member_handoff_sections
       where circle_id = p_circle_id and user_id = p_user_id and not (section::text = any (v_new_parts));
      insert into public.member_handoff_sections (circle_id, user_id, section, updated_by)
        select p_circle_id, p_user_id, x::public.member_handoff_part, v_user from unnest(v_new_parts) x
        on conflict do nothing;
      v_diff := v_diff || jsonb_build_object('handoff_sections', jsonb_build_object('from', to_jsonb(v_old_parts), 'to', to_jsonb(v_new_parts)));
    end if;
  end if;

  -- One entry per change, with who (the actor), whom, and each switch's old and new value (R20.3).
  -- Switch names and part names only, no free text (P-4).
  if v_diff <> '{}'::jsonb then
    perform public.write_audit(p_circle_id, 'member_access_changed', 'memberships', v_m.id,
      jsonb_build_object('user_id', p_user_id, 'role', v_m.role, 'changes', v_diff));
  end if;
  return public.member_access_of(p_circle_id, p_user_id);
end;
$$;
