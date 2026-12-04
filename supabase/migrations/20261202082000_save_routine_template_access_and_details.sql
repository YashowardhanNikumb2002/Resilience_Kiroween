-- save_routine_template() with both changes (review on #115, item 5). 20261202080000 (#115, extra
-- details on tasks) adds the "details" field; 20261201011000 (#131, access settings, on main) changes
-- who may call it. Migrations run in file-name order, not merge order, so #131's version ran last and
-- dropped "details": every routine save cleared the task details (seen on a local database).
-- This file is the one definition with both. It was built with a three-way merge of the function
-- from 20261126180000 (base), 20261202080000 (details) and 20261201011000 (access), and differs from
-- 20261201011000 only in the details lines and the role check below. Signature unchanged, so the
-- grants stay.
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
  -- Who may save. Proposed task 2.13 (R4.19, #6's replacement, 20261202076000) makes this the
  -- owner's only and adds plan_task_requests: a member with "Can edit the plan" then asks instead.
  -- Until that table exists, the rule of 20261201011000 stays: the owner, or any member the owner
  -- switched "Can edit the plan" on for (R4.1, R20.1, R20.4, OD-42). Checking for the table keeps
  -- the result the same in either merge order. The intake draft trigger still keeps activating an
  -- intake routine to the owner (R15.2).
  if (select auth.uid()) is null then
    perform public.access_denied('cannot_edit_plan');
  end if;
  if to_regclass('public.plan_task_requests') is not null then
    if not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
      perform public.access_denied('not_owner');
    end if;
  elsif not public.has_access(p_circle_id, 'edit_plan') then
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
        category, sort_order, details, source_type
      ) values (
        p_circle_id, v_t.id, btrim(v_task ->> 'name'), (v_task ->> 'time_group')::public.task_time_group,
        nullif(btrim(v_task ->> 'shift_label'), ''), (v_task ->> 'due_time')::time,
        coalesce((v_task ->> 'is_medication_related')::boolean, false),
        coalesce((v_task ->> 'category')::public.task_category, 'other'),
        coalesce((v_task ->> 'sort_order')::integer, v_i), nullif(btrim(v_task ->> 'details'), ''), 'caregiver'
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
        -- A caller that does not send "details" keeps the stored text; an empty string clears it.
        details = case when v_task ? 'details' then nullif(btrim(v_task ->> 'details'), '') else details end,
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
