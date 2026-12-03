-- Proposed task 2.13 (R4.19 proposed; changes R4.1 and R20.1 as decided in OD-42, for Nishita and
-- the team to approve). Push after 20261202075000.
--
-- "Can edit the plan" no longer edits the routine directly. A member the owner switched it on for
-- sends a request to add one task, and the request changes nothing until the owner decides it.
-- The owner may change the task before adding it, or decline it. Approving adds the task to the
-- active routine. Only adding a task can be requested; changing or removing a task stays with the
-- owner in the routine editor.
--
-- * plan_task_requests: one requested task. The requester and the owner read it, nobody else.
--   The row keeps what was asked. The task that was added (possibly changed by the owner) is
--   linked through task_definition_id.
-- * request_plan_task(): a member with "Can edit the plan" who is not the owner (the owner adds
--   tasks in the routine editor). At most 20 waiting requests per person.
-- * decide_plan_task_request(): the owner only. Approve (with the task as the owner left it) or
--   decline. A request is decided once.
-- * save_routine_template(): back to the owner only. Redefined in full from 20261201011000; the
--   role check is the only change. Dated before the proposed task 2.11 (#3), whose
--   20261202082000 redefines this function again with the task details. That copy is owner only
--   once this table exists, so the result is the same in either merge order on a fresh database.
--   On the hosted project, deploy this before #3: a later push of this file would need
--   --include-all and would drop the details.
--
-- Audit entries hold ids and the decision only, never the task name (P-4).

-- ---------------------------------------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------------------------------------
create table public.plan_task_requests (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  time_group public.task_time_group not null,
  shift_label text check (shift_label is null or length(btrim(shift_label)) between 1 and 60),
  due_time time,
  is_medication_related boolean not null default false,
  category public.task_category not null default 'other',
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  task_definition_id uuid references public.task_definitions (id) on delete set null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint plan_task_requests_shift_label check ((time_group = 'named_shift') = (shift_label is not null)),
  -- A medication reminder gets no time (S-4).
  constraint plan_task_requests_no_medication_time check (not (is_medication_related and due_time is not null)),
  constraint plan_task_requests_decided check (
    (status = 'pending') = (decided_by is null)
    and (decided_by is null) = (decided_at is null)
  ),
  constraint plan_task_requests_task_only_when_approved check (task_definition_id is null or status = 'approved')
);
create index plan_task_requests_by_circle on public.plan_task_requests (circle_id, status, created_at desc);
create trigger plan_task_requests_set_provenance before insert or update on public.plan_task_requests
  for each row execute function public.set_provenance();

-- ---------------------------------------------------------------------------------------------
-- Shared checks for one task, the same rules as task_definitions and the routine editor
-- ---------------------------------------------------------------------------------------------
create function public.plan_task_fields(p_task jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_task ->> 'name', ''));
  v_group text := p_task ->> 'time_group';
  v_label text := nullif(btrim(coalesce(p_task ->> 'shift_label', '')), '');
  v_med boolean := coalesce((p_task ->> 'is_medication_related')::boolean, false);
  v_due time;
begin
  if p_task is null or jsonb_typeof(p_task) <> 'object' then
    raise exception 'Send one task.' using errcode = '22023', hint = 'task_invalid';
  end if;
  if length(v_name) = 0 or length(v_name) > 120 then
    raise exception 'The task needs a name, up to 120 characters.' using errcode = '22023', hint = 'task_invalid';
  end if;
  if v_group is null or v_group not in ('morning', 'afternoon', 'evening', 'named_shift') then
    raise exception 'Choose a time of day.' using errcode = '22023', hint = 'task_invalid';
  end if;
  if (v_group = 'named_shift') <> (v_label is not null) or length(coalesce(v_label, '')) > 60 then
    raise exception 'A named shift needs its name, up to 60 characters.' using errcode = '22023', hint = 'task_invalid';
  end if;
  begin
    v_due := nullif(p_task ->> 'due_time', '')::time;
  exception when others then
    raise exception 'The time is not valid.' using errcode = '22023', hint = 'task_invalid';
  end;
  if v_med and v_due is not null then
    raise exception 'A medication reminder has no time.' using errcode = '22023', hint = 'task_invalid';
  end if;
  if coalesce(p_task ->> 'category', 'other') not in (select unnest(enum_range(null::public.task_category))::text) then
    raise exception 'Choose a kind of task.' using errcode = '22023', hint = 'task_invalid';
  end if;
  return jsonb_build_object(
    'name', v_name,
    'time_group', v_group,
    'shift_label', v_label,
    'due_time', v_due,
    'is_medication_related', v_med,
    'category', coalesce(p_task ->> 'category', 'other')
  );
end;
$$;
revoke all on function public.plan_task_fields(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- request_plan_task: a member with "Can edit the plan" asks to add one task
-- ---------------------------------------------------------------------------------------------
create function public.request_plan_task(p_circle_id uuid, p_task jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_f jsonb;
  v_id uuid;
begin
  -- Members the owner switched "Can edit the plan" on for. The owner adds tasks directly.
  if v_user is null
     or not public.has_access(p_circle_id, 'edit_plan')
     or public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('cannot_request_task');
  end if;
  v_f := public.plan_task_fields(p_task);
  -- A limit so requests cannot flood the owner.
  if (select count(*) from public.plan_task_requests r
       where r.circle_id = p_circle_id and r.created_by = v_user and r.status = 'pending') >= 20 then
    raise exception 'You have 20 requests waiting for the owner.'
      using errcode = '22023', hint = 'too_many_open';
  end if;
  insert into public.plan_task_requests (
    circle_id, name, time_group, shift_label, due_time, is_medication_related, category, source_type
  ) values (
    p_circle_id, v_f ->> 'name', (v_f ->> 'time_group')::public.task_time_group, v_f ->> 'shift_label',
    (v_f ->> 'due_time')::time, (v_f ->> 'is_medication_related')::boolean,
    (v_f ->> 'category')::public.task_category, 'caregiver'
  ) returning id into v_id;
  perform public.write_audit(p_circle_id, 'plan_task_requested', 'plan_task_requests', v_id, '{}'::jsonb);
  return jsonb_build_object('id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- decide_plan_task_request: the owner approves (with any changes) or declines
-- ---------------------------------------------------------------------------------------------
create function public.decide_plan_task_request(
  p_circle_id uuid,
  p_id uuid,
  p_decision text,
  p_task jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_r public.plan_task_requests%rowtype;
  v_t public.routine_templates%rowtype;
  v_f jsonb;
  v_task uuid;
  v_changed boolean := false;
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  -- Locks in one order: the circle first, as save_routine_template() does, then the request. Two
  -- decisions on one request, or a decision and a routine save, then wait for each other instead
  -- of deadlocking, and the second decision sees the request already decided.
  perform 1 from public.care_circles where id = p_circle_id for update;
  select * into v_r from public.plan_task_requests where id = p_id and circle_id = p_circle_id for update;
  if v_r.id is null then
    perform public.access_denied('no_request');
  end if;
  if v_r.status <> 'pending' then
    raise exception 'This request was already decided.' using errcode = '22023', hint = 'request_decided';
  end if;
  if p_decision = 'decline' then
    update public.plan_task_requests
       set status = 'declined', decided_by = v_user, decided_at = now(), version = v_r.version
     where id = v_r.id;
  elsif p_decision = 'approve' then
    -- The task as the owner left it. Without changes, the task as it was asked.
    v_f := public.plan_task_fields(coalesce(p_task, jsonb_build_object(
      'name', v_r.name, 'time_group', v_r.time_group, 'shift_label', v_r.shift_label,
      'due_time', v_r.due_time, 'is_medication_related', v_r.is_medication_related,
      'category', v_r.category)));
    v_changed := v_f ->> 'name' <> v_r.name
      or v_f ->> 'time_group' <> v_r.time_group::text
      or (v_f ->> 'shift_label') is distinct from v_r.shift_label
      or (v_f ->> 'due_time')::time is distinct from v_r.due_time
      or (v_f ->> 'is_medication_related')::boolean <> v_r.is_medication_related
      or v_f ->> 'category' <> v_r.category::text;
    select * into v_t from public.routine_templates
      where circle_id = p_circle_id and is_active for update;
    if v_t.id is null then
      raise exception 'Turn on a daily routine first, then add the task.'
        using errcode = '22023', hint = 'no_active_routine';
    end if;
    insert into public.task_definitions (
      circle_id, template_id, name, time_group, shift_label, due_time, is_medication_related,
      category, sort_order, source_type
    ) values (
      p_circle_id, v_t.id, v_f ->> 'name', (v_f ->> 'time_group')::public.task_time_group,
      v_f ->> 'shift_label', (v_f ->> 'due_time')::time, (v_f ->> 'is_medication_related')::boolean,
      (v_f ->> 'category')::public.task_category,
      coalesce((select max(d.sort_order) from public.task_definitions d where d.template_id = v_t.id), 0) + 1,
      'caregiver'
    ) returning id into v_task;
    -- The routine changed, so a routine editor opened before this must reload before it saves.
    -- Otherwise that save would switch the new task off. Writes one routine_template_saved entry.
    update public.routine_templates set last_saved_at = now(), version = v_t.version where id = v_t.id;
    update public.plan_task_requests
       set status = 'approved', decided_by = v_user, decided_at = now(), task_definition_id = v_task,
           version = v_r.version
     where id = v_r.id;
  else
    raise exception 'Choose approve or decline.' using errcode = '22023', hint = 'decision_invalid';
  end if;
  perform public.write_audit(p_circle_id, 'plan_task_request_decided', 'plan_task_requests', v_r.id,
    jsonb_build_object('decision', p_decision, 'task_definition_id', v_task, 'changed', v_changed));
  return jsonb_build_object('id', v_r.id, 'task_definition_id', v_task);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_routine_template: the owner only again (2.13). Otherwise unchanged from 20261201011000.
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
  -- The owner only (proposed R4.19). A member with "Can edit the plan" sends a request instead
  -- (request_plan_task), which the owner decides. The intake draft trigger still keeps
  -- activating an intake routine to the owner (R15.2).
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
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
-- Access. Deny by default; writes only through the functions above.
-- ---------------------------------------------------------------------------------------------
revoke all on public.plan_task_requests from anon, authenticated;
grant select on public.plan_task_requests to authenticated;
alter table public.plan_task_requests enable row level security;
alter table public.plan_task_requests force row level security;
create policy plan_task_requests_select on public.plan_task_requests for select to authenticated using (
  (select public.has_role(circle_id, array['owner']::public.circle_role[]))
  or (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
);
revoke all on function public.request_plan_task(uuid, jsonb) from public, anon;
revoke all on function public.decide_plan_task_request(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.request_plan_task(uuid, jsonb) to authenticated;
grant execute on function public.decide_plan_task_request(uuid, uuid, text, jsonb) to authenticated;
