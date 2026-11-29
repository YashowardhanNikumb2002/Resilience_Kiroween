-- Task 3.11 (OD-44, database half): the schedule. Owner-only shifts with their tasks, a way for
-- everyone else to suggest a change, and the first of the owner's access switches.
--
-- * memberships.can_see_other_shifts: the owner's switch for "Can see other shifts' tasks" (R20).
--   Off by default. The rest of the switches and the function that sets them come with task 1.14.
-- * can_read_shift_tasks(): who may read a shift's tasks (R19.3): the owner, a caregiver assigned
--   to that shift, or a member the owner switched on. Time blocks (shifts and shift_assignments)
--   stay readable by every member, so the Schedule can show everyone's blocks.
-- * shift_tasks: the tasks of each shift. The owner picks them (set_shift_tasks). A task a
--   handoff added to the next shift carries added_from_handoff_id and is kept when the owner
--   edits the pick (R5.8, task 3.10).
-- * save_shift(): owner only now (R19, replaces the family caregiver's create right).
-- * schedule_suggestions: a short note from any member to the owner about a shift or a task
--   (R19.6). It changes nothing. Only the owner reads all notes; an author reads their own. The text
--   is patient-adjacent, so it never goes into the audit metadata or the logs (P-4).
-- Push after 20261128040000. Needs 20261129010000 (the audit actions) first.

alter table public.memberships add column can_see_other_shifts boolean not null default false;

create function public.can_read_shift_tasks(p_circle_id uuid, p_shift_id uuid)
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
         or m.can_see_other_shifts
         or exists (select 1 from public.shift_assignments a
                     where a.shift_id = p_shift_id and a.circle_id = p_circle_id and a.user_id = m.user_id)
       )
  );
$$;
revoke all on function public.can_read_shift_tasks(uuid, uuid) from public, anon;
grant execute on function public.can_read_shift_tasks(uuid, uuid) to authenticated;

create table public.shift_tasks (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  task_definition_id uuid not null references public.task_definitions (id) on delete cascade,
  added_from_handoff_id uuid references public.handoffs (id) on delete set null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (shift_id, task_definition_id)
);
create index shift_tasks_by_shift on public.shift_tasks (shift_id);
create index shift_tasks_by_task on public.shift_tasks (task_definition_id);
create trigger shift_tasks_set_provenance before insert or update on public.shift_tasks
  for each row execute function public.set_provenance();

-- The shift and the task belong to the same circle as the row.
create function public.shift_tasks_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.shifts s where s.id = new.shift_id and s.circle_id = new.circle_id)
     or not exists (select 1 from public.task_definitions d where d.id = new.task_definition_id and d.circle_id = new.circle_id) then
    raise exception 'The shift and the task must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.shift_tasks_rules() from public, anon, authenticated;
create trigger shift_tasks_links before insert or update on public.shift_tasks
  for each row execute function public.shift_tasks_rules();

-- ---------------------------------------------------------------------------------------------
-- set_shift_tasks: the owner picks a shift's tasks. Tasks a handoff added are kept.
-- ---------------------------------------------------------------------------------------------
create function public.set_shift_tasks(p_circle_id uuid, p_shift_id uuid, p_task_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ids uuid[] := coalesce((select array_agg(distinct x) from unnest(p_task_ids) x where x is not null), '{}');
  v_added uuid[];
  v_removed uuid[];
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if not exists (select 1 from public.shifts s where s.id = p_shift_id and s.circle_id = p_circle_id) then
    perform public.access_denied('no_shift');
  end if;
  if cardinality(v_ids) > 50 then
    raise exception 'A shift can hold at most 50 tasks.' using errcode = '22023', hint = 'too_many_tasks';
  end if;
  if exists (select 1 from unnest(v_ids) x where not exists (
    select 1 from public.task_definitions d
     where d.id = x and d.circle_id = p_circle_id and d.is_active
  )) then
    raise exception 'Choose tasks that are in the plan.' using errcode = '22023', hint = 'task_not_in_plan';
  end if;
  with gone as (
    delete from public.shift_tasks t
     where t.shift_id = p_shift_id and t.added_from_handoff_id is null and not (t.task_definition_id = any (v_ids))
    returning t.task_definition_id
  ) select coalesce(array_agg(task_definition_id), '{}') into v_removed from gone;
  with added as (
    insert into public.shift_tasks (circle_id, shift_id, task_definition_id, source_type)
    select p_circle_id, p_shift_id, x, 'caregiver' from unnest(v_ids) x
    on conflict (shift_id, task_definition_id) do nothing
    returning task_definition_id
  ) select coalesce(array_agg(task_definition_id), '{}') into v_added from added;
  -- Ids and counts only (P-4), like save_shift: which tasks were added and taken off.
  perform public.write_audit(p_circle_id, 'shift_tasks_saved', 'shifts', p_shift_id,
    jsonb_build_object('added', cardinality(v_added), 'removed', cardinality(v_removed), 'chosen', cardinality(v_ids),
                       'added_ids', to_jsonb(v_added), 'removed_ids', to_jsonb(v_removed)));
  return jsonb_build_object('shift_id', p_shift_id, 'added', cardinality(v_added), 'removed', cardinality(v_removed));
end;
$$;
revoke all on function public.set_shift_tasks(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.set_shift_tasks(uuid, uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- save_shift: owner only (R19, OD-44). Same arguments as before.
-- ---------------------------------------------------------------------------------------------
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
  -- OD-44: only the owner makes the schedule. Everyone else sends a suggestion
  -- (suggest_schedule_change). A family caregiver used to be able to create a shift they were on.
  if v_user is null or not v_owner then
    perform public.access_denied('not_owner');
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
revoke all on function public.save_shift(uuid, uuid, integer, date, timestamptz, timestamptz, text, uuid[]) from public, anon;
grant execute on function public.save_shift(uuid, uuid, integer, date, timestamptz, timestamptz, text, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- schedule_suggestions: a note to the owner. It changes nothing (R19.6).
-- ---------------------------------------------------------------------------------------------
create table public.schedule_suggestions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  shift_id uuid references public.shifts (id) on delete cascade,
  task_definition_id uuid references public.task_definitions (id) on delete cascade,
  text text not null check (length(btrim(text)) between 1 and 500),
  closed_by uuid references auth.users (id),
  closed_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint schedule_suggestions_one_target check (num_nonnulls(shift_id, task_definition_id) = 1),
  constraint schedule_suggestions_closed_pair check ((closed_by is null) = (closed_at is null))
);
create index schedule_suggestions_by_circle on public.schedule_suggestions (circle_id, created_at desc);
create trigger schedule_suggestions_set_provenance before insert or update on public.schedule_suggestions
  for each row execute function public.set_provenance();

create function public.suggest_schedule_change(
  p_circle_id uuid,
  p_shift_id uuid,
  p_task_definition_id uuid,
  p_text text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_text text := btrim(coalesce(p_text, ''));
  v_id uuid;
begin
  if v_user is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member');
  end if;
  if (p_shift_id is null) = (p_task_definition_id is null) then
    raise exception 'Choose either a shift or a task.' using errcode = '22023', hint = 'one_target';
  end if;
  if length(v_text) = 0 or length(v_text) > 500 then
    raise exception 'Write a short note, up to 500 characters.' using errcode = '22023', hint = 'text_invalid';
  end if;
  if (p_shift_id is not null and not exists (
        select 1 from public.shifts s where s.id = p_shift_id and s.circle_id = p_circle_id))
     or (p_task_definition_id is not null and not exists (
        select 1 from public.task_definitions d where d.id = p_task_definition_id and d.circle_id = p_circle_id)) then
    perform public.access_denied('no_target');
  end if;
  -- A limit so a note box cannot be used to flood the owner.
  if (select count(*) from public.schedule_suggestions x
       where x.circle_id = p_circle_id and x.created_by = v_user and x.closed_at is null) >= 20 then
    raise exception 'You have 20 notes waiting for the owner. Wait for the owner to read them.'
      using errcode = '22023', hint = 'too_many_open';
  end if;
  insert into public.schedule_suggestions (circle_id, shift_id, task_definition_id, text, source_type)
    values (p_circle_id, p_shift_id, p_task_definition_id, v_text, 'caregiver')
    returning id into v_id;
  -- Ids only. The note's text is never written to the audit log (P-4).
  perform public.write_audit(p_circle_id, 'schedule_suggested', 'schedule_suggestions', v_id,
    jsonb_build_object('target', case when p_shift_id is not null then 'shift' else 'task' end));
  return jsonb_build_object('id', v_id);
end;
$$;

create function public.close_schedule_suggestion(p_circle_id uuid, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_s public.schedule_suggestions%rowtype;
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  select * into v_s from public.schedule_suggestions where id = p_id and circle_id = p_circle_id for update;
  if v_s.id is null then
    perform public.access_denied('no_suggestion');
  end if;
  if v_s.closed_at is null then
    update public.schedule_suggestions
       set closed_by = v_user, closed_at = now(), version = v_s.version
     where id = v_s.id;
    perform public.write_audit(p_circle_id, 'schedule_suggestion_closed', 'schedule_suggestions', v_s.id, '{}'::jsonb);
  end if;
  return jsonb_build_object('id', v_s.id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access. Deny by default; writes only through the functions above.
-- ---------------------------------------------------------------------------------------------
revoke all on public.shift_tasks, public.schedule_suggestions from anon, authenticated;
grant select on public.shift_tasks, public.schedule_suggestions to authenticated;
alter table public.shift_tasks enable row level security;
alter table public.shift_tasks force row level security;
alter table public.schedule_suggestions enable row level security;
alter table public.schedule_suggestions force row level security;
create policy shift_tasks_select on public.shift_tasks for select to authenticated using (
  (select public.can_read_shift_tasks(circle_id, shift_id))
);
create policy schedule_suggestions_select on public.schedule_suggestions for select to authenticated using (
  (select public.has_role(circle_id, array['owner']::public.circle_role[]))
  or (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
);
revoke all on function public.suggest_schedule_change(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.close_schedule_suggestion(uuid, uuid) from public, anon;
grant execute on function public.suggest_schedule_change(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.close_schedule_suggestion(uuid, uuid) to authenticated;
