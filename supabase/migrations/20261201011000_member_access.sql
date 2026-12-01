-- Task 1.14 (OD-44, R20): access settings per member. The owner decides, for each other member,
-- what they may edit and see beyond their own shifts. Enforced here, in the database (R20.4).
--
-- * memberships: two more switches, can_edit_plan and can_see_trends (off by default), next to
--   can_see_other_shifts (20261129011000) and can_verify_medication. can_verify_medication is now
--   a switch for family caregivers too; only an owner must always have it.
-- * member_handoff_sections: which other parts of a handoff a member sees (R5.12). A row means
--   "shown". Parts: task_summary, good_moments, incident_details. It replaces the circle-wide
--   helper setting (circle_handoff_sharing, set_handoff_sharing(), handoff_helper_sections()),
--   which is copied into it for each current helper and then dropped.
-- * Role defaults (R20.2, proposed, Nishita confirms in task 7.12): a family caregiver can verify
--   medication and sees every handoff part, and the other switches are off; a professional helper
--   has everything off. Copied when someone joins and when the owner changes their role.
-- * has_access(circle, switch): the caller's live switch, like has_role(). Always true for the
--   owner. Used by the policies and by the functions below.
-- * set_member_access(circle, user, changes): the only writer. Owner only, not for an owner's own
--   row or another owner's. One member_access_changed audit entry per call that changes
--   something, with the old and new value of each changed switch.
-- * Applied in: save_routine_template() (edit_plan), the progress views and
--   progress_summary_counts() (trends), can_read_shift_tasks() (other_shifts, already in
--   20261129011000), the medication checks (verify_medication, already reading the column; the
--   carried-over medication check no longer lets a family caregiver through by role), read_handoff()
--   and the handoff base-table policies (handoff parts).
-- * The next caregiver always gets the note (next_shift_priorities), the tasks added to their shift
--   (carried_over_items, read by every member) and an incident that showed the urgent notice. No
--   switch turns those off.
--
-- Push after 20261129012000. Needs 20261201010000 (the audit action) first.
-- If #115 (task 2.7, task details) merges after this, its save_routine_template() must keep the
-- has_access(p_circle_id, 'edit_plan') check below, and this one must gain its details field.

alter table public.memberships
  add column can_edit_plan boolean not null default false,
  add column can_see_trends boolean not null default false;
alter table public.memberships drop constraint memberships_med_grant;
alter table public.memberships add constraint memberships_owner_verifies
  check (role <> 'owner' or can_verify_medication);

create type public.member_handoff_part as enum ('task_summary', 'good_moments', 'incident_details');

create table public.member_handoff_sections (
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  section public.member_handoff_part not null,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (circle_id, user_id, section)
);

-- ---------------------------------------------------------------------------------------------
-- has_access: the caller's own switch in a circle. The owner has every switch.
-- Switches: edit_plan, trends, other_shifts, verify_medication, handoff_task_summary,
-- handoff_good_moments, handoff_incident_details. An unknown name is false.
-- ---------------------------------------------------------------------------------------------
create function public.has_access(p_circle_id uuid, p_switch text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
     where m.circle_id = p_circle_id
       and m.user_id = (select auth.uid())
       and m.removed_at is null
       and (
         m.role = 'owner'
         or case p_switch
              when 'edit_plan' then m.can_edit_plan
              when 'trends' then m.can_see_trends
              when 'other_shifts' then m.can_see_other_shifts
              when 'verify_medication' then m.can_verify_medication
              when 'handoff_task_summary' then exists (select 1 from public.member_handoff_sections s
                where s.circle_id = m.circle_id and s.user_id = m.user_id and s.section = 'task_summary')
              when 'handoff_good_moments' then exists (select 1 from public.member_handoff_sections s
                where s.circle_id = m.circle_id and s.user_id = m.user_id and s.section = 'good_moments')
              when 'handoff_incident_details' then exists (select 1 from public.member_handoff_sections s
                where s.circle_id = m.circle_id and s.user_id = m.user_id and s.section = 'incident_details')
              else false
            end
       )
  );
$$;
revoke all on function public.has_access(uuid, text) from public, anon;
grant execute on function public.has_access(uuid, text) to authenticated;

-- A family caregiver or owner reads submitted handoffs straight from the tables only while every
-- part is shown to them; otherwise read_handoff() is the only way in (R20.4).
create function public.reads_whole_handoffs(p_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(p_circle_id, array['owner']::public.circle_role[])
      or (public.has_role(p_circle_id, array['family_caregiver']::public.circle_role[])
          and public.has_access(p_circle_id, 'handoff_task_summary')
          and public.has_access(p_circle_id, 'handoff_good_moments')
          and public.has_access(p_circle_id, 'handoff_incident_details'));
$$;
revoke all on function public.reads_whole_handoffs(uuid) from public, anon;
grant execute on function public.reads_whole_handoffs(uuid) to authenticated;

-- The handoff parts a role starts with (R20.2, proposed). Internal.
create function public.apply_handoff_part_defaults(p_circle_id uuid, p_user_id uuid, p_role public.circle_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.member_handoff_sections where circle_id = p_circle_id and user_id = p_user_id;
  if p_role = 'family_caregiver' then
    insert into public.member_handoff_sections (circle_id, user_id, section, updated_by)
      select p_circle_id, p_user_id, s, (select auth.uid())
        from unnest(enum_range(null::public.member_handoff_part)) s;
  end if;
end;
$$;
revoke all on function public.apply_handoff_part_defaults(uuid, uuid, public.circle_role) from public, anon, authenticated;

-- Copy the role defaults when someone joins (accept_invitation, create_circle, the seed).
create function public.memberships_access_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.apply_handoff_part_defaults(new.circle_id, new.user_id, new.role);
  return null;
end;
$$;
revoke all on function public.memberships_access_defaults() from public, anon, authenticated;
create trigger memberships_access_defaults after insert on public.memberships
  for each row execute function public.memberships_access_defaults();

-- Current members: family caregivers keep seeing every part (as before). Helpers keep the parts
-- the circle shared with them: completed care or exceptions become the task summary, observation
-- highlights become good moments, incidents and response become incident details.
insert into public.member_handoff_sections (circle_id, user_id, section)
  select m.circle_id, m.user_id, s
    from public.memberships m, unnest(enum_range(null::public.member_handoff_part)) s
   where m.removed_at is null and m.role = 'family_caregiver'
  on conflict do nothing;
insert into public.member_handoff_sections (circle_id, user_id, section)
  select distinct m.circle_id, m.user_id,
         (case c.section
            when 'completed_care' then 'task_summary'
            when 'exceptions' then 'task_summary'
            when 'observation_highlights' then 'good_moments'
            else 'incident_details'
          end)::public.member_handoff_part
    from public.memberships m
    join public.circle_handoff_sharing c on c.circle_id = m.circle_id and c.shared_with_helpers
   where m.removed_at is null and m.role = 'professional_helper'
  on conflict do nothing;

revoke all on public.member_handoff_sections from public, anon, authenticated;
grant select on public.member_handoff_sections to authenticated;
alter table public.member_handoff_sections enable row level security;
alter table public.member_handoff_sections force row level security;
-- The owner reads every member's parts; a member reads their own.
create policy member_handoff_sections_select on public.member_handoff_sections for select to authenticated using (
  (select public.has_role(circle_id, array['owner']::public.circle_role[]))
  or (user_id = (select auth.uid()) and (select public.is_member(circle_id)))
);

-- ---------------------------------------------------------------------------------------------
-- set_member_access: the owner changes one member's switches (R20.1, R20.3).
--   p_changes: a JSON object with any of can_edit_plan, can_see_trends, can_see_other_shifts,
--   can_verify_medication (true or false) and handoff_sections (a list of task_summary,
--   good_moments, incident_details: the full list of parts to show). Keys left out keep their
--   value. Takes effect at once. Returns the member's access after the change.
-- ---------------------------------------------------------------------------------------------
create function public.set_member_access(p_circle_id uuid, p_user_id uuid, p_changes jsonb)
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
  if p_changes ? 'can_verify_medication' and (p_changes ->> 'can_verify_medication')::boolean is distinct from v_m.can_verify_medication then
    v_diff := v_diff || jsonb_build_object('can_verify_medication', jsonb_build_object('from', v_m.can_verify_medication, 'to', (p_changes ->> 'can_verify_medication')::boolean));
  end if;
  update public.memberships set
    can_edit_plan = coalesce((p_changes ->> 'can_edit_plan')::boolean, can_edit_plan),
    can_see_trends = coalesce((p_changes ->> 'can_see_trends')::boolean, can_see_trends),
    can_see_other_shifts = coalesce((p_changes ->> 'can_see_other_shifts')::boolean, can_see_other_shifts),
    can_verify_medication = coalesce((p_changes ->> 'can_verify_medication')::boolean, can_verify_medication)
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

-- One member's access, for set_member_access() and the access screen. Owner only, because the
-- owner is the one who sets it; a member's own switches are in their own memberships row.
create function public.member_access_of(p_circle_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  select * into v_m from public.memberships
   where circle_id = p_circle_id and user_id = p_user_id and removed_at is null;
  if v_m.id is null then
    perform public.access_denied('not_owner_or_no_member');
  end if;
  return jsonb_build_object(
    'membership_id', v_m.id, 'user_id', v_m.user_id, 'role', v_m.role,
    'can_edit_plan', v_m.can_edit_plan or v_m.role = 'owner',
    'can_see_trends', v_m.can_see_trends or v_m.role = 'owner',
    'can_see_other_shifts', v_m.can_see_other_shifts or v_m.role = 'owner',
    'can_verify_medication', v_m.can_verify_medication,
    'handoff_sections', case when v_m.role = 'owner'
      then to_jsonb(enum_range(null::public.member_handoff_part)::text[])
      else coalesce((select jsonb_agg(s.section::text order by s.section)
        from public.member_handoff_sections s
        where s.circle_id = p_circle_id and s.user_id = p_user_id), '[]'::jsonb) end
  );
end;
$$;
revoke all on function public.set_member_access(uuid, uuid, jsonb) from public, anon;
grant execute on function public.set_member_access(uuid, uuid, jsonb) to authenticated;
revoke all on function public.member_access_of(uuid, uuid) from public, anon;
grant execute on function public.member_access_of(uuid, uuid) to authenticated;

-- The handoff sections one member sees, with the section names the handoff screens use:
-- coverage, next_shift_priorities and carried_over always; tasks, completed_care and exceptions
-- with the task summary; observation_highlights with good moments; incidents_response with
-- incident details. For the "who sees what" line on the handoff form. Any member may ask about
-- another member of the same circle; no user: only the parts every reader gets.
create function public.handoff_sections_for(p_circle_id uuid, p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.circle_role;
  v_parts text[];
begin
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  select m.role into v_role from public.memberships m
   where m.circle_id = p_circle_id and m.user_id = p_user_id and m.removed_at is null;
  if v_role = 'owner' then
    v_parts := enum_range(null::public.member_handoff_part)::text[];
  else
    select coalesce(array_agg(s.section::text), '{}') into v_parts
      from public.member_handoff_sections s
     where s.circle_id = p_circle_id and s.user_id = p_user_id and v_role is not null;
  end if;
  return to_jsonb(array['coverage', 'next_shift_priorities', 'carried_over']
    || case when 'task_summary' = any (v_parts) then array['tasks', 'completed_care', 'exceptions'] else '{}'::text[] end
    || case when 'good_moments' = any (v_parts) then array['observation_highlights'] else '{}'::text[] end
    || case when 'incident_details' = any (v_parts) then array['incidents_response'] else '{}'::text[] end);
end;
$$;
revoke all on function public.handoff_sections_for(uuid, uuid) from public, anon;
grant execute on function public.handoff_sections_for(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- change_role: a new role starts from its defaults. Redefined in full from 20261125034623; only
-- the update changed. Signature and grants are unchanged.
-- ---------------------------------------------------------------------------------------------
create or replace function public.change_role(p_membership_id uuid, p_role public.circle_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
begin
  select * into v_m from public.memberships where id = p_membership_id for update;
  if not found or v_m.removed_at is not null
     or not public.has_role(v_m.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_member');
  end if;
  if p_role not in ('owner', 'family_caregiver', 'professional_helper') then
    raise exception 'Choose owner, family caregiver or professional helper.'
      using errcode = '22023', hint = 'role_not_assignable';
  end if;
  if p_role is distinct from v_m.role then
    -- A new role starts from that role's defaults (R20.2). The role_changed entry records it.
    update public.memberships
      set role = p_role,
          can_verify_medication = p_role in ('owner', 'family_caregiver'),
          can_edit_plan = false,
          can_see_trends = false,
          can_see_other_shifts = false
      where id = p_membership_id;
    perform public.apply_handoff_part_defaults(v_m.circle_id, v_m.user_id, p_role);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_routine_template: the owner or "Can edit the plan". Redefined in full from 20261126180000;
-- only the role check changed. Signature and grants are unchanged.
-- ---------------------------------------------------------------------------------------------
create or replace function public.save_routine_template(
  p_circle_id uuid,
  p_template_id uuid,
  p_expected_version integer,
  p_name text,
  p_is_active boolean,
  p_tasks jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_t public.routine_templates%rowtype;
  v_task jsonb;
  v_kept uuid[] := '{}';
  v_id uuid;
  v_i integer := 0;
begin
  -- The owner or a family caregiver may edit the routine template. A professional helper may
  -- only when the owner switched on "Can edit the plan" for them (R4.1, R20, OD-42). The intake
  -- draft trigger enforces that only the owner activates a routine made by the intake (R15.2).
  if (select auth.uid()) is null
     or not (
       public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
       or public.has_access(p_circle_id, 'edit_plan')
     ) then
    perform public.access_denied('cannot_edit_plan');
  end if;
  if p_tasks is null or jsonb_typeof(p_tasks) <> 'array' or jsonb_array_length(p_tasks) > 60 then
    raise exception 'The routine needs a list of up to 60 tasks.' using errcode = '22023', hint = 'tasks_invalid';
  end if;
  -- Lock the circle so two activations cannot both pass the one-active check.
  perform 1 from public.care_circles where id = p_circle_id for update;

  if p_template_id is null then
    perform public.check_version(p_expected_version, null);
    if coalesce(p_is_active, false) then
      update public.routine_templates set is_active = false, last_saved_at = now(), version = version
        where circle_id = p_circle_id and is_active;
    end if;
    insert into public.routine_templates (circle_id, name, is_active, source_type)
      values (p_circle_id, btrim(p_name), coalesce(p_is_active, false), 'caregiver')
      returning * into v_t;
  else
    select * into v_t from public.routine_templates
      where id = p_template_id and circle_id = p_circle_id for update;
    if v_t.id is null then
      perform public.access_denied('not_owner_or_no_template');
    end if;
    perform public.check_version(p_expected_version, v_t.version);
    if p_is_active is null then
      p_is_active := v_t.is_active;  -- not given: keep the current state (review on #45)
    end if;
    if coalesce(p_is_active, false) and not v_t.is_active then
      update public.routine_templates set is_active = false, last_saved_at = now(), version = version
        where circle_id = p_circle_id and is_active and id <> v_t.id;
    end if;
  end if;

  for v_task in select * from jsonb_array_elements(p_tasks) loop
    v_i := v_i + 1;
    v_id := nullif(v_task ->> 'id', '')::uuid;
    if v_id is null then
      insert into public.task_definitions (
        circle_id, template_id, name, time_group, shift_label, due_time, is_medication_related,
        category, sort_order, source_type
      ) values (
        p_circle_id, v_t.id, btrim(v_task ->> 'name'), (v_task ->> 'time_group')::public.task_time_group,
        nullif(btrim(v_task ->> 'shift_label'), ''), (v_task ->> 'due_time')::time,
        coalesce((v_task ->> 'is_medication_related')::boolean, false),
        coalesce((v_task ->> 'category')::public.task_category, 'other'),
        coalesce((v_task ->> 'sort_order')::integer, v_i), 'caregiver'
      ) returning id into v_id;
    else
      if not exists (select 1 from public.task_definitions d
                     where d.id = v_id and d.template_id = v_t.id and d.origin = 'caregiver') then
        perform public.access_denied('not_owner_or_no_task');
      end if;
      update public.task_definitions set
        name = btrim(v_task ->> 'name'),
        time_group = (v_task ->> 'time_group')::public.task_time_group,
        shift_label = nullif(btrim(v_task ->> 'shift_label'), ''),
        due_time = (v_task ->> 'due_time')::time,
        is_medication_related = coalesce((v_task ->> 'is_medication_related')::boolean, false),
        category = coalesce((v_task ->> 'category')::public.task_category, 'other'),
        sort_order = coalesce((v_task ->> 'sort_order')::integer, v_i),
        is_active = true
      where id = v_id;
    end if;
    v_kept := v_kept || v_id;
  end loop;
  -- Tasks left out of the list are switched off, not deleted.
  update public.task_definitions set is_active = false
    where template_id = v_t.id and origin = 'caregiver' and is_active and not (id = any (v_kept));

  -- The explicit save itself: bump the version and write one audit entry (R4.14, R2.8). A new
  -- template already got its entry from the insert.
  if p_template_id is not null then
    update public.routine_templates
      set name = btrim(p_name), is_active = coalesce(p_is_active, false), last_saved_at = now(),
          version = v_t.version
      where id = v_t.id
      returning * into v_t;
  end if;
  return jsonb_build_object('id', v_t.id, 'version', v_t.version);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- close_carried_over_item: a medication check needs "Can verify medication" (a family caregiver no
-- longer has it by role). Redefined in full from 20261126231000; only that check changed.
-- ---------------------------------------------------------------------------------------------
create or replace function public.close_carried_over_item(p_item_id uuid, p_how text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_i public.carried_over_items%rowtype;
  v_family boolean;
begin
  select * into v_i from public.carried_over_items where id = p_item_id for update;
  if v_user is null or v_i.id is null or not public.is_member(v_i.circle_id) then
    perform public.access_denied('not_member_or_no_item');
  end if;
  v_family := public.has_role(v_i.circle_id, array['owner', 'family_caregiver']::public.circle_role[]);
  if p_how not in ('completed', 'closed') then
    raise exception 'Choose done or close.' using errcode = '22023', hint = 'how_invalid';
  end if;
  if v_i.state <> 'open' then
    raise exception 'This item is not open.' using errcode = '22023', hint = 'item_not_open';
  end if;
  if p_how = 'closed' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'Add a short reason for closing it.' using errcode = '22023', hint = 'reason_required';
  end if;
  -- A medication check needs "Can verify medication" (R20). The owner always has it.
  if v_i.kind = 'medication_check' and not (public.has_role(v_i.circle_id, array['owner']::public.circle_role[]) or exists (
       select 1 from public.memberships m where m.circle_id = v_i.circle_id and m.user_id = v_user
         and m.removed_at is null and m.can_verify_medication)) then
    perform public.access_denied('not_allowed_for_item');
  end if;
  if p_how = 'closed' and not v_family and not exists (
       select 1 from public.shift_assignments a where a.shift_id = v_i.from_shift_id and a.user_id = v_user) then
    perform public.access_denied('not_allowed_for_item');
  end if;
  update public.carried_over_items set state = p_how::public.carried_state, closed_by = v_user, closed_at = now(),
    close_reason = nullif(btrim(p_reason), '')
  where id = v_i.id;
  perform public.write_audit(v_i.circle_id, 'carried_over_closed', 'carried_over_items', v_i.id,
    jsonb_build_object('how', p_how, 'kind', v_i.kind));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Progress (R8.13): the detailed views need "Can see trends" as well as the owner or family role;
-- the counts-only summary needs "Can see trends" for every role but the owner. Columns unchanged.
-- ---------------------------------------------------------------------------------------------
create or replace view public.progress_task_support_v with (security_invoker = true) as
  select distinct on (e.task_definition_id, e.entry_date)
         e.circle_id, e.task_definition_id, d.name as task_name, d.is_medication_related,
         e.entry_date, e.support_level, e.id as task_entry_id, e.created_by as recorded_by,
         e.updated_at as recorded_at
    from public.task_entries e
    join public.task_definitions d on d.id = e.task_definition_id
   where e.status = 'completed' and e.support_level is not null
     and public.has_role(e.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(e.circle_id, 'trends')
   order by e.task_definition_id, e.entry_date, e.updated_at desc, e.id desc;
create or replace view public.progress_status_counts_v with (security_invoker = true) as
  select e.circle_id, e.entry_date, e.status, e.created_by as recorded_by, count(*)::integer as entries
    from public.task_entries e
   where public.has_role(e.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(e.circle_id, 'trends')
   group by e.circle_id, e.entry_date, e.status, e.created_by;
create or replace view public.progress_comfort_observations_v with (security_invoker = true) as
  select o.circle_id, o.id as observation_id, o.observed_at,
         (o.observed_at at time zone c.time_zone)::date as observed_on,
         coalesce((select array_agg(t.tag_key order by t.tag_key)
                     from public.abc_observation_tags t where t.abc_id = o.id), '{}') as tag_keys,
         o.outcome, o.source, o.created_by as recorded_by
    from public.abc_observations o
    join public.care_circles c on c.id = o.circle_id
   where public.has_role(o.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(o.circle_id, 'trends')
     and (o.outcome = 'more_comfortable' or exists (
           select 1 from public.abc_observation_tags t
           join public.behavior_tags b on b.key = t.tag_key
           where t.abc_id = o.id and b.polarity in ('positive', 'neutral')));
create or replace view public.progress_handoff_continuity_v with (security_invoker = true) as
  select h.circle_id, 'handoff_submitted'::text as event, h.id as record_id,
         (h.submitted_at at time zone c.time_zone)::date as event_on, h.submitted_at as event_at,
         h.created_by as recorded_by
    from public.handoffs h join public.care_circles c on c.id = h.circle_id
   where h.status = 'submitted'
     and public.has_role(h.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(h.circle_id, 'trends')
  union all
  select r.circle_id, 'handoff_read', r.handoff_id,
         (r.read_at at time zone c.time_zone)::date, r.read_at, r.user_id
    from public.handoff_reads r join public.care_circles c on c.id = r.circle_id
   where public.has_role(r.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(r.circle_id, 'trends')
  union all
  select i.circle_id, 'carried_over_closed', i.id,
         (i.closed_at at time zone c.time_zone)::date, i.closed_at, i.closed_by
    from public.carried_over_items i join public.care_circles c on c.id = i.circle_id
   where i.state in ('completed', 'closed')
     and public.has_role(i.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and public.has_access(i.circle_id, 'trends');
create or replace function public.progress_summary_counts(p_circle_id uuid, p_from date, p_to date)
returns table (on_date date, measure text, entries integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- The owner, or a member the owner switched on "Can see trends" for (R8.13, R20).
  if (select auth.uid()) is null or not public.has_access(p_circle_id, 'trends') then
    perform public.access_denied('cannot_see_trends');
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
      select (r.read_at at time zone c.time_zone)::date, 'handoffs_read'
        from public.handoff_reads r join public.care_circles c on c.id = r.circle_id
       where r.circle_id = p_circle_id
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

-- ---------------------------------------------------------------------------------------------
-- read_handoff: parts per member (R5.12, R20). Redefined in full from 20261126231000. The note to
-- the next caregiver (next_shift_priorities), coverage, addenda and the safety exception are
-- unchanged and reach every reader. New key hidden_parts names the parts left out.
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
    -- ABC summaries: all of them with incident details; otherwise only the ones that showed the
    -- urgent safety notice (the safety exception, R5.12).
    'observations', coalesce((select jsonb_agg(jsonb_build_object(
        'observed_at', o.observed_at, 'tag_keys', o.tag_keys, 'behavior', o.behavior,
        'outcome', case when v_share_ir then o.outcome end,
        'needs_finishing', o.needs_finishing, 'escalation_shown', o.escalation_shown,
        'shared_for_safety', not v_share_ir) order by o.observed_at)
      from public.handoff_observations o
      where o.handoff_id = v_h.id and (v_share_ir or o.escalation_shown)), '[]'::jsonb),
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
-- handoff_prefill: helper_sections now names what the next caregiver will see. Redefined in full
-- from 20261126231000; only that key changed.
-- ---------------------------------------------------------------------------------------------
create or replace function public.handoff_prefill(p_shift_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_s public.shifts%rowtype;
  v_next uuid;
begin
  select * into v_s from public.shifts where id = p_shift_id;
  if v_s.id is null then
    raise exception 'You don''t have access.' using errcode = '42501', hint = 'not_member_or_no_shift';
  end if;
  select a.user_id into v_next
    from public.shifts n join public.shift_assignments a on a.shift_id = n.id
    where n.circle_id = v_s.circle_id and n.starts_at > v_s.starts_at
    order by n.starts_at, a.user_id limit 1;
  return jsonb_build_object(
    'coverage', jsonb_build_object('caregiver_id', (select auth.uid()), 'date', v_s.shift_date,
      'start', v_s.starts_at, 'end', v_s.ends_at, 'next_caregiver_id', v_next),
    'completed', coalesce((select jsonb_agg(jsonb_build_object('task_name', d.name, 'support_level', e.support_level) order by d.sort_order, d.name)
      from public.task_entries e join public.task_definitions d on d.id = e.task_definition_id
      where e.shift_id = v_s.id and e.status = 'completed'), '[]'::jsonb),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object('task_name', d.name, 'status', e.status,
        'not_done_choices', e.not_done_choices, 'is_medication_related', d.is_medication_related) order by d.sort_order, d.name)
      from public.task_entries e join public.task_definitions d on d.id = e.task_definition_id
      where e.shift_id = v_s.id and e.status <> 'completed'), '[]'::jsonb),
    -- "To finish" observations are listed and never block submit (R14.10).
    'to_finish', coalesce((select jsonb_agg(jsonb_build_object('observation_id', o.id, 'observed_at', o.observed_at) order by o.observed_at)
      from public.abc_observations o where o.shift_id = v_s.id and o.needs_finishing), '[]'::jsonb),
    -- What the next caregiver will see of this handoff, under their own parts (R5.12, R20).
    'helper_sections', public.handoff_sections_for(v_s.circle_id, v_next)
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Handoff base tables: a family caregiver reads them straight only while every part is shown
-- (reads_whole_handoffs). Otherwise read_handoff() applies their parts. Authors keep their own.
-- ---------------------------------------------------------------------------------------------
drop policy handoffs_select on public.handoffs;
create policy handoffs_select on public.handoffs for select to authenticated using (
  (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
  or (status = 'submitted' and (select public.reads_whole_handoffs(circle_id)))
);
drop policy handoff_items_select on public.handoff_items;
create policy handoff_items_select on public.handoff_items for select to authenticated using (
  (select public.reads_whole_handoffs(circle_id))
);
drop policy handoff_observations_select on public.handoff_observations;
create policy handoff_observations_select on public.handoff_observations for select to authenticated using (
  (select public.reads_whole_handoffs(circle_id))
);

-- ---------------------------------------------------------------------------------------------
-- The circle-wide helper setting is replaced by member_handoff_sections (copied above).
-- ---------------------------------------------------------------------------------------------
drop function public.set_handoff_sharing(uuid, public.handoff_section, boolean);
drop function public.handoff_helper_sections(uuid);
drop function public.handoff_section_shared(uuid, public.handoff_section);
drop table public.circle_handoff_sharing;
