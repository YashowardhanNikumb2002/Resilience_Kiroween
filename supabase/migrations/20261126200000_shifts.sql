-- Task 3.6 (database half): shifts, assignments, coverage and the shift start panel (R5.1 to
-- R5.3; design "shifts", "shift_assignments", matrix row "Shifts").
--
-- * shifts: one stretch of care. `started_at`/`started_by` record that a caregiver started it
--   (R5.2 "WHEN a caregiver starts a shift"). Shifts that cross midnight follow OI-16.
-- * shift_assignments: who covers a shift.
-- * save_shift(): the owner creates and edits any shift. A family caregiver may create a shift
--   only when they are one of its caregivers (matrix: "Family caregiver insert requires being
--   assigned in the new shift"). Every assigned person must be an active member.
-- * start_shift(): an assigned caregiver or the owner starts the shift, from two hours before it
--   begins until it ends. Starting twice changes nothing. The screen then calls shift_start_panel() as the caregiver.
-- * shift_start_panel(): the start screen's sections in a fixed order, unfinished items first
--   (R5.2, done-when). It runs as the caller, so every section follows that person's read rules.
--   Until handoffs exist (3.7), "unfinished" comes from the previous shift's task entries:
--   postponed, not attempted and needs follow-up are to-dos; declined is information only; a
--   medication task is never a to-do ("give later"), only information (S-4). 3.7 replaces this
--   with carried_over_items and adds the latest handoff and its profile notes.
-- * upcoming_coverage_v: shifts that have not ended, with their caregivers (R5.1).

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  shift_date date not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  label text check (label is null or length(btrim(label)) between 1 and 60),
  started_at timestamptz,
  started_by uuid references auth.users (id),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint shifts_ends_after_start check (ends_at > starts_at),
  constraint shifts_started_pair check ((started_at is null) = (started_by is null)),
  -- A shift is at most a day long (OI-16 allows crossing midnight).
  constraint shifts_at_most_a_day check (ends_at - starts_at <= interval '24 hours')
);
create index shifts_by_circle_time on public.shifts (circle_id, starts_at);

create table public.shift_assignments (
  shift_id uuid not null references public.shifts (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  primary key (shift_id, user_id)
);
create index shift_assignments_by_user on public.shift_assignments (user_id);

-- Task entries now point at real shifts (the column came in 2.1). Observations get the same
-- foreign key in 3.7, once 3.1's table is on main.
alter table public.task_entries
  add constraint task_entries_shift_fk foreign key (shift_id) references public.shifts (id) on delete set null;

-- Same circle: an assignment and its shift, and a task entry and its shift.
create function public.shift_links_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shift_id is not null and not exists (
    select 1 from public.shifts s where s.id = new.shift_id and s.circle_id = new.circle_id
  ) then
    raise exception 'The record and its shift must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.shift_links_rules() from public, anon, authenticated;
create trigger shift_assignments_links before insert or update on public.shift_assignments
  for each row execute function public.shift_links_rules();
create trigger task_entries_shift_links before insert or update of shift_id, circle_id on public.task_entries
  for each row execute function public.shift_links_rules();

-- Provenance and history (1.3).
create trigger shifts_set_provenance before insert or update on public.shifts
  for each row execute function public.set_provenance();
create trigger shifts_capture_version after update or delete on public.shifts
  for each row execute function public.capture_version();

-- History follows each table's read rule. This keeps every earlier rule, including the two
-- from 3.1 (#46), so the result is the same whichever of the two migrations runs last.
create or replace function public.can_read_history(p_circle_id uuid, p_table_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_table_name
    when 'consents' then public.has_role(p_circle_id, array['owner']::public.circle_role[])
    when 'person_profiles' then public.is_member(p_circle_id)
    when 'profile_fields' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'clinician_instructions' then public.is_member(p_circle_id)
    when 'routine_templates' then public.is_member(p_circle_id)
    when 'task_definitions' then public.is_member(p_circle_id)
    when 'task_entries' then public.is_member(p_circle_id)
    when 'abc_observations' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'abc_cause_checks' then public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
    when 'shifts' then public.is_member(p_circle_id)
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_shift
-- ---------------------------------------------------------------------------------------------
create function public.save_shift(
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
    delete from public.shift_assignments where shift_id = v_s.id and not (user_id = any (v_ids));
  end if;
  insert into public.shift_assignments (shift_id, circle_id, user_id)
    select v_s.id, p_circle_id, x from unnest(v_ids) x
    on conflict (shift_id, user_id) do nothing;
  -- Ids and counts only (P-4). Who is on the shift is in shift_assignments (review on #47).
  perform public.write_audit(p_circle_id, 'shift_saved', 'shifts', v_s.id,
    jsonb_build_object('version', v_s.version, 'caregivers', cardinality(v_ids)));
  return jsonb_build_object('id', v_s.id, 'version', v_s.version);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- shift_start_panel: runs as the caller (security invoker), so row-level security decides what
-- each section may show. Sections come in this order, and the screen keeps it (R5.2).
-- ---------------------------------------------------------------------------------------------
create function public.shift_start_panel(p_shift_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_s public.shifts%rowtype;
  v_prev public.shifts%rowtype;
begin
  -- Row-level security hides other circles' shifts, so a missing and a forbidden shift look
  -- the same (E-3). The refusal is raised here because the caller cannot run access_denied().
  select * into v_s from public.shifts where id = p_shift_id;
  if v_s.id is null then
    raise exception 'You don''t have access.' using errcode = '42501', hint = 'not_member_or_no_shift';
  end if;
  -- The previous shift: the latest one in the circle that started before this one.
  select * into v_prev from public.shifts
    where circle_id = v_s.circle_id and starts_at < v_s.starts_at
    order by starts_at desc limit 1;

  return jsonb_build_object(
    'shift_id', v_s.id,
    'previous_shift_id', v_prev.id,
    'sections', jsonb_build_array(
      -- 1. Unfinished items from the previous shift, first (done-when).
      jsonb_build_object('key', 'carried_over', 'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'task_entry_id', e.id,
                 'task_definition_id', e.task_definition_id,
                 'task_name', d.name,
                 'status', e.status,
                 -- To-do, or information only (declined, and every medication task, S-4).
                 'kind', case when e.status = 'declined' or d.is_medication_related then 'information' else 'to_do' end,
                 'recorded_by', e.created_by,
                 'recorded_at', e.updated_at
               ) order by (e.status = 'declined' or d.is_medication_related), e.updated_at)
        from public.task_entries e
        join public.task_definitions d on d.id = e.task_definition_id
        where v_prev.id is not null and e.shift_id = v_prev.id
          and e.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined')
      ), '[]'::jsonb)),
      -- 2. Flagged follow-ups in the circle from the 7 days up to this shift (review on #47):
      --    nothing from this shift itself or later, and nothing already listed in section 1. A
      --    medication task is information only here too (S-4). 3.7 adds "closed" follow-ups.
      jsonb_build_object('key', 'follow_ups', 'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'task_entry_id', e.id, 'task_name', d.name, 'entry_date', e.entry_date,
                 'status', e.status,
                 -- Same rule as section 1: declined and medication tasks are information only.
                 'kind', case when e.status = 'declined' or d.is_medication_related then 'information' else 'to_do' end,
                 'recorded_by', e.created_by
               ) order by (e.status = 'declined' or d.is_medication_related), e.entry_date desc)
        from public.task_entries e
        join public.task_definitions d on d.id = e.task_definition_id
        where e.circle_id = v_s.circle_id and e.follow_up_flag
          and e.entry_date between v_s.shift_date - 7 and v_s.shift_date
          and e.shift_id is distinct from v_s.id
          -- "is not distinct from": an entry with no shift must not drop out as NULL.
          and not (v_prev.id is not null and e.shift_id is not distinct from v_prev.id
                   and e.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined'))
      ), '[]'::jsonb)),
      -- 3. Profile fields changed since the previous shift started (or in the last 7 days).
      jsonb_build_object('key', 'profile_updates', 'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'profile_field_id', f.id, 'group', f."group", 'field_key', f.field_key,
                 'updated_by', f.updated_by, 'updated_at', f.updated_at
               ) order by f.updated_at desc)
        from public.profile_fields f
        where f.circle_id = v_s.circle_id
          and f.updated_at >= coalesce(v_prev.starts_at, v_s.starts_at - interval '7 days')
      ), '[]'::jsonb))
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- start_shift: an assigned caregiver or the owner, from two hours before the shift until it ends.
-- Starting twice keeps the first start.
-- It returns only the start, not the panel: this function runs with the owner's rights, so a
-- panel built inside it would skip the caller's read rules. The screen calls
-- shift_start_panel() next, as the caregiver.
-- ---------------------------------------------------------------------------------------------
create function public.start_shift(p_shift_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_s public.shifts%rowtype;
begin
  select * into v_s from public.shifts where id = p_shift_id for update;
  if v_user is null or v_s.id is null or not (
    public.has_role(v_s.circle_id, array['owner']::public.circle_role[])
    or (public.is_member(v_s.circle_id)
        and exists (select 1 from public.shift_assignments a where a.shift_id = v_s.id and a.user_id = v_user))
  ) then
    perform public.access_denied('not_assigned_or_no_shift');
  end if;
  -- A shift can be started from two hours before it begins until it ends (review on #47).
  -- Once started, calling again only returns the first start.
  if v_s.started_at is null and now() < v_s.starts_at - interval '2 hours' then
    raise exception 'This shift starts later. You can start it up to two hours early.'
      using errcode = '22023', hint = 'shift_not_open_yet';
  end if;
  if v_s.started_at is null and now() >= v_s.ends_at then
    raise exception 'This shift has already ended.' using errcode = '22023', hint = 'shift_ended';
  end if;
  if v_s.started_at is null then
    update public.shifts set started_at = now(), started_by = v_user, version = v_s.version
      where id = v_s.id
      returning * into v_s;
    perform public.write_audit(v_s.circle_id, 'shift_started', 'shifts', v_s.id, '{}'::jsonb);
  end if;
  return jsonb_build_object('shift_id', v_s.id, 'started_at', v_s.started_at, 'started_by', v_s.started_by);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Coverage (R5.1): shifts that have not ended, with their caregivers. Runs as the caller.
-- ---------------------------------------------------------------------------------------------
create view public.upcoming_coverage_v with (security_invoker = true) as
  select s.id as shift_id, s.circle_id, s.shift_date, s.starts_at, s.ends_at, s.label, s.started_at,
         coalesce(array_agg(a.user_id order by a.user_id) filter (where a.user_id is not null), '{}') as caregiver_ids
    from public.shifts s
    left join public.shift_assignments a on a.shift_id = s.id
   where s.ends_at > now()
   group by s.id;

-- ---------------------------------------------------------------------------------------------
-- Access: every active member reads shifts and assignments; writes only through the functions.
-- ---------------------------------------------------------------------------------------------
revoke all on public.shifts, public.shift_assignments, public.upcoming_coverage_v from anon, authenticated;
grant select on public.shifts, public.shift_assignments, public.upcoming_coverage_v to authenticated;
alter table public.shifts enable row level security;
alter table public.shifts force row level security;
alter table public.shift_assignments enable row level security;
alter table public.shift_assignments force row level security;
create policy shifts_select on public.shifts for select to authenticated using ((select public.is_member(circle_id)));
create policy shift_assignments_select on public.shift_assignments for select to authenticated using ((select public.is_member(circle_id)));

revoke all on function public.save_shift(uuid, uuid, integer, date, timestamptz, timestamptz, text, uuid[]) from public, anon;
grant execute on function public.save_shift(uuid, uuid, integer, date, timestamptz, timestamptz, text, uuid[]) to authenticated;
revoke all on function public.start_shift(uuid) from public, anon;
grant execute on function public.start_shift(uuid) to authenticated;
revoke all on function public.shift_start_panel(uuid) from public, anon;
grant execute on function public.shift_start_panel(uuid) to authenticated;
