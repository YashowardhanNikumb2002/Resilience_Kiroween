-- Task 3.10 (OD-44, R5.4 to R5.8, R5.12, S-4): the handoff as a summary from the records, a carry
-- choice for each unfinished task, one optional note, and the caregiver's initials.
--
-- * handoffs: note (at most 2000 characters), signed_initials (1 to 4 letters), signed_at, and
--   carry_choices, the draft's choices by task ({task_definition_id: "add" | "dont_add"}) so they
--   autosave like the note. The old text sections stay for handoffs written before OD-44.
-- * handoff_items: carry_choice, and a null status for a task of the shift that nobody recorded.
-- * handoff_shift_tasks(): the tasks of a shift with their latest entry, whether each is unfinished
--   and its pre-selected choice (R5.8): "add" for postponed, not attempted and needs follow-up;
--   "dont_add" for declined, offered and not recorded. Internal, used by the functions below.
-- * handoff_summary(shift): what the screen shows before submit (R5.4). Anyone who may write the
--   shift's handoff reads it: an owner, a family caregiver, or a caregiver on the shift.
-- * save_handoff_signoff(): creates or autosaves the caller's draft with the note and the choices.
-- * submit_handoff(handoff, version, initials) replaces the four-argument version. It needs
--   initials and a choice for every unfinished task, and asks for nothing else (R5.6). Only "add"
--   creates a carried-over item, and the task is put on the next shift's task list (shift_tasks,
--   added_from_handoff_id). A medication task is added only as a check (S-4, R4.13).
-- * handoff_signoff(handoff): the note, the initials and the tasks added to the next shift, for
--   everyone who may read the handoff, helpers too (R5.12: the next caregiver always sees them).
--   It is separate from read_handoff(), so task 1.14 (#131) can redefine that one freely.
-- The note is free text about the person: it never goes into the audit metadata or logs (P-4).
-- Push after 20261201041000.
create type public.carry_choice as enum ('add', 'dont_add');
alter table public.handoffs
  add column note text check (note is null or length(note) <= 2000),
  add column signed_initials text check (signed_initials is null or signed_initials ~ '^[A-Za-z]{1,4}$'),
  add column signed_at timestamptz,
  add column carry_choices jsonb not null default '{}'::jsonb check (jsonb_typeof(carry_choices) = 'object'),
  add constraint handoffs_signed_pair check ((signed_initials is null) = (signed_at is null));
alter table public.handoff_items
  add column carry_choice public.carry_choice,
  alter column status drop not null,
  add constraint handoff_items_not_recorded check (status is not null or source_task_entry_id is null);
-- ---------------------------------------------------------------------------------------------
-- The tasks of a shift: its planned tasks and any task recorded on it, with the latest entry.
-- ---------------------------------------------------------------------------------------------
create function public.handoff_shift_tasks(p_shift_id uuid)
returns table (
  task_definition_id uuid, task_name text, is_medication_related boolean, sort_order integer,
  status public.task_status, support_level public.support_level, not_done_choices public.not_done_choice[],
  note text, entry_id uuid, recorded_by uuid, recorded_at timestamptz,
  unfinished boolean, default_choice public.carry_choice
)
language sql
stable
security definer
set search_path = ''
as $$
  with ids as (
    select t.task_definition_id from public.shift_tasks t where t.shift_id = p_shift_id
    union
    select e.task_definition_id from public.task_entries e where e.shift_id = p_shift_id
  ), latest as (
    select distinct on (e.task_definition_id) e.*
      from public.task_entries e
     where e.shift_id = p_shift_id
     order by e.task_definition_id, e.updated_at desc, e.id desc
  )
  select d.id, d.name, d.is_medication_related, d.sort_order,
         l.status, l.support_level, l.not_done_choices, l.non_completion_reason, l.id, l.created_by, l.updated_at,
         l.status is distinct from 'completed',
         case when l.status in ('postponed', 'not_attempted', 'needs_follow_up') then 'add'::public.carry_choice
              when l.status is distinct from 'completed' then 'dont_add'::public.carry_choice end
    from ids
    join public.task_definitions d on d.id = ids.task_definition_id
    left join latest l on l.task_definition_id = d.id;
$$;
revoke all on function public.handoff_shift_tasks(uuid) from public, anon, authenticated;
-- The next shift after this one in the circle, and the first caregiver on it who is not on this shift.
create function public.handoff_next_shift(p_shift_id uuid)
returns table (shift_id uuid, starts_at timestamptz, caregiver_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.starts_at,
         (select a.user_id from public.shift_assignments a
           where a.shift_id = n.id
             and not exists (select 1 from public.shift_assignments c where c.shift_id = p_shift_id and c.user_id = a.user_id)
             and exists (select 1 from public.memberships m where m.circle_id = n.circle_id and m.user_id = a.user_id and m.removed_at is null)
           order by a.user_id limit 1)
    from public.shifts s
    join public.shifts n on n.circle_id = s.circle_id and n.starts_at > s.starts_at
   where s.id = p_shift_id
   order by n.starts_at, n.id
   limit 1;
$$;
revoke all on function public.handoff_next_shift(uuid) from public, anon, authenticated;
-- Who may write a shift's handoff: an owner or a family caregiver, or a caregiver on the shift.
create function public.can_write_shift_handoff(p_shift_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shifts s
     where s.id = p_shift_id
       and (public.has_role(s.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
            or (public.is_member(s.circle_id) and exists (
                  select 1 from public.shift_assignments a
                   where a.shift_id = s.id and a.user_id = (select auth.uid()))))
  );
$$;
revoke all on function public.can_write_shift_handoff(uuid) from public, anon, authenticated;
-- ---------------------------------------------------------------------------------------------
-- handoff_summary: the summary before submit (R5.4). Nothing to retype.
-- ---------------------------------------------------------------------------------------------
create function public.handoff_summary(p_shift_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_s public.shifts%rowtype;
  v_family boolean;
  v_next record;
begin
  select * into v_s from public.shifts where id = p_shift_id;
  if (select auth.uid()) is null or v_s.id is null or not public.can_write_shift_handoff(p_shift_id) then
    perform public.access_denied('not_member_or_no_shift');
  end if;
  v_family := public.has_role(v_s.circle_id, array['owner', 'family_caregiver']::public.circle_role[]);
  select * into v_next from public.handoff_next_shift(p_shift_id);
  return jsonb_build_object(
    'shift', jsonb_build_object('id', v_s.id, 'starts_at', v_s.starts_at, 'ends_at', v_s.ends_at,
      'label', v_s.label, 'shift_date', v_s.shift_date),
    'caregiver_ids', coalesce((select jsonb_agg(a.user_id order by a.user_id) from public.shift_assignments a
                                where a.shift_id = v_s.id), '[]'::jsonb),
    'next', case when v_next.shift_id is null then null else jsonb_build_object(
      'shift_id', v_next.shift_id, 'starts_at', v_next.starts_at, 'caregiver_id', v_next.caregiver_id) end,
    'tasks', coalesce((select jsonb_agg(jsonb_build_object(
        'task_definition_id', t.task_definition_id, 'task_name', t.task_name,
        'is_medication_related', t.is_medication_related, 'status', t.status,
        'support_level', t.support_level, 'not_done_choices', t.not_done_choices,
        'recorded_by', t.recorded_by, 'recorded_at', t.recorded_at,
        'unfinished', t.unfinished, 'default_choice', t.default_choice)
        order by t.unfinished, t.sort_order, t.task_name)
      from public.handoff_shift_tasks(v_s.id) t), '[]'::jsonb),
    -- Good moments and incidents of the shift (R5.4, R5.15, R14.10). A helper sees only their own,
    -- as with the observation table itself.
    'moments', coalesce((select jsonb_agg(jsonb_build_object(
        'id', o.id, 'observed_at', o.observed_at, 'tag_keys', o.tag_keys, 'behavior', o.behavior,
        'consequence', o.consequence, 'needs_finishing', o.needs_finishing,
        'escalation_shown', o.escalation_shown, 'recorded_by', o.created_by,
        'positive', cardinality(o.tag_keys) > 0 and not exists (
          select 1 from unnest(o.tag_keys) k join public.behavior_tags b on b.key = k where b.polarity <> 'positive'))
        order by o.observed_at)
      from public.abc_observations o
      where o.shift_id = v_s.id and (v_family or o.created_by = (select auth.uid()))), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.handoff_summary(uuid) from public, anon;
grant execute on function public.handoff_summary(uuid) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- save_handoff_signoff: the caller's draft, with the note and the choices (R5.13, E-4, E-5).
-- ---------------------------------------------------------------------------------------------
create function public.save_handoff_signoff(
  p_circle_id uuid,
  p_client_id uuid,
  p_expected_version integer,
  p_shift_id uuid,
  p_note text,
  p_carry_choices jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
  v_s public.shifts%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_choices jsonb := coalesce(p_carry_choices, '{}'::jsonb);
  v_next record;
begin
  if v_user is null or p_client_id is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  select * into v_s from public.shifts where id = p_shift_id and circle_id = p_circle_id;
  if v_s.id is null or not public.can_write_shift_handoff(p_shift_id) then
    perform public.access_denied('not_member_or_no_shift');
  end if;
  if length(coalesce(v_note, '')) > 2000 then
    raise exception 'Keep the note to 2000 characters.' using errcode = '22023', hint = 'note_too_long';
  end if;
  if jsonb_typeof(v_choices) <> 'object' or exists (
       select 1 from jsonb_each_text(v_choices) c
        where c.value not in ('add', 'dont_add')
           or c.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           or not exists (select 1 from public.task_definitions d where d.id = c.key::uuid and d.circle_id = p_circle_id)) then
    raise exception 'Choose add or don''t add for tasks of this plan.' using errcode = '22023', hint = 'carry_choices_invalid';
  end if;
  select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id for update;
  if v_h.id is null then
    if p_expected_version is not null then
      perform public.access_denied('not_member_or_no_handoff');
    end if;
    select * into v_next from public.handoff_next_shift(p_shift_id);
    begin
      insert into public.handoffs (circle_id, shift_id, client_id, coverage_caregiver_id, coverage_date,
        coverage_start, coverage_end, next_caregiver_id, note, carry_choices, source_type)
      values (p_circle_id, p_shift_id, p_client_id, v_user, v_s.shift_date, v_s.starts_at, v_s.ends_at,
        v_next.caregiver_id, v_note, v_choices, 'caregiver')
      returning * into v_h;
    exception when unique_violation then
      select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id;
      if v_h.created_by is distinct from v_user then
        perform public.access_denied('not_member_or_no_handoff');
      end if;
    end;
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  if v_h.created_by <> v_user or v_h.shift_id <> p_shift_id then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if v_h.status <> 'draft' then
    raise exception 'A submitted handoff cannot be changed. Add an addendum instead.'
      using errcode = '42501', hint = 'handoff_submitted';
  end if;
  -- A retry without a version changes nothing (E-4).
  if p_expected_version is null then
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  update public.handoffs set note = v_note, carry_choices = v_choices, version = v_h.version
   where id = v_h.id returning * into v_h;
  return jsonb_build_object('id', v_h.id, 'version', v_h.version);
end;
$$;
revoke all on function public.save_handoff_signoff(uuid, uuid, integer, uuid, text, jsonb) from public, anon;
grant execute on function public.save_handoff_signoff(uuid, uuid, integer, uuid, text, jsonb) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- submit_handoff: initials and a choice for every unfinished task (R5.6, R5.8).
-- ---------------------------------------------------------------------------------------------
drop function public.submit_handoff(uuid, integer, boolean, boolean);
create function public.submit_handoff(
  p_handoff_id uuid,
  p_expected_version integer,
  p_initials text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
  v_s public.shifts%rowtype;
  v_initials text := btrim(coalesce(p_initials, ''));
  v_missing integer;
  v_next record;
  v_replaced integer;
  v_added integer;
begin
  select * into v_h from public.handoffs where id = p_handoff_id for update;
  if v_user is null or v_h.id is null or v_h.created_by <> v_user or not public.is_member(v_h.circle_id)
     or not public.can_write_shift_handoff(v_h.shift_id) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if v_h.status <> 'draft' then
    raise exception 'This handoff was already submitted.' using errcode = '22023', hint = 'handoff_submitted';
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  if exists (select 1 from public.handoffs o where o.shift_id = v_h.shift_id and o.status = 'submitted') then
    raise exception 'A handoff for this shift was already submitted. Add an addendum to it instead.'
      using errcode = '22023', hint = 'shift_handoff_submitted';
  end if;
  -- R5.6: the initials are the signature. Nothing else is asked.
  if v_initials !~ '^[A-Za-z]{1,4}$' then
    raise exception 'Type your initials to sign the handoff.' using errcode = '22023', hint = 'initials_required';
  end if;
  -- R5.8: every unfinished task has a choice.
  select count(*) into v_missing from public.handoff_shift_tasks(v_h.shift_id) t
   where t.unfinished and coalesce(v_h.carry_choices ->> t.task_definition_id::text, '') not in ('add', 'dont_add');
  if v_missing > 0 then
    raise exception 'Choose add or don''t add for every unfinished task.'
      using errcode = '22023', hint = 'carry_choice_required';
  end if;
  select * into v_s from public.shifts where id = v_h.shift_id;
  select * into v_next from public.handoff_next_shift(v_h.shift_id);

  -- Frozen task table (R5.7): every task of the shift, with its choice when unfinished.
  insert into public.handoff_items (handoff_id, circle_id, task_definition_id, task_name, is_medication_related,
    status, support_level, not_done_choices, note, source_task_entry_id, carry_choice)
  select v_h.id, v_h.circle_id, t.task_definition_id, t.task_name, t.is_medication_related, t.status,
         t.support_level, t.not_done_choices, t.note, t.entry_id,
         case when t.unfinished then (v_h.carry_choices ->> t.task_definition_id::text)::public.carry_choice end
    from public.handoff_shift_tasks(v_h.shift_id) t;

  -- Frozen ABC summaries of this shift, "to finish" ones included (R14.10).
  insert into public.handoff_observations (handoff_id, circle_id, observation_id, observed_at, tag_keys, behavior,
    outcome, needs_finishing, escalation_shown)
  select v_h.id, v_h.circle_id, o.id, o.observed_at,
         coalesce((select array_agg(t.tag_key order by t.tag_key) from public.abc_observation_tags t where t.abc_id = o.id), '{}'),
         o.behavior, o.outcome, o.needs_finishing, o.escalation_shown
    from public.abc_observations o where o.shift_id = v_h.shift_id;

  -- Carry-forward only for "add" (R5.8). A medication task is a check only (S-4).
  insert into public.carried_over_items (circle_id, handoff_id, handoff_item_id, task_definition_id, task_name, kind,
    state, reason_choices, from_shift_id)
  select v_h.circle_id, v_h.id, i.id, i.task_definition_id, i.task_name,
         case when i.is_medication_related then 'medication_check'::public.carried_kind else 'todo'::public.carried_kind end,
         'open'::public.carried_state, i.not_done_choices, v_h.shift_id
    from public.handoff_items i
   where i.handoff_id = v_h.id and i.carry_choice = 'add';
  get diagnostics v_added = row_count;
  -- A task carried over again replaces its earlier open item, so it is listed once (review on #50).
  with replaced as (
    update public.carried_over_items old set state = 'closed', closed_by = v_user, closed_at = now(),
      close_reason = 'Carried over again in a later handoff.'
    where old.circle_id = v_h.circle_id and old.state = 'open' and old.handoff_id <> v_h.id
      and old.task_definition_id in (
        select c.task_definition_id from public.carried_over_items c
        where c.handoff_id = v_h.id and c.state = 'open' and c.task_definition_id is not null)
    returning 1
  )
  select count(*) into v_replaced from replaced;
  -- Each added task goes on the next shift's task list (R5.8). One already planned stays as it is.
  if v_next.shift_id is not null then
    insert into public.shift_tasks (circle_id, shift_id, task_definition_id, added_from_handoff_id, source_type)
    select v_h.circle_id, v_next.shift_id, i.task_definition_id, v_h.id, 'caregiver'
      from public.handoff_items i
     where i.handoff_id = v_h.id and i.carry_choice = 'add' and i.task_definition_id is not null
    on conflict (shift_id, task_definition_id) do nothing;
  end if;

  update public.handoffs set status = 'submitted', submitted_at = now(), signed_initials = upper(v_initials),
    signed_at = now(), coverage_caregiver_id = coalesce(coverage_caregiver_id, v_user),
    coverage_date = coalesce(coverage_date, v_s.shift_date), coverage_start = coalesce(coverage_start, v_s.starts_at),
    coverage_end = coalesce(coverage_end, v_s.ends_at), next_caregiver_id = coalesce(next_caregiver_id, v_next.caregiver_id),
    version = v_h.version
  where id = v_h.id
  returning * into v_h;
  -- Counts only, never the note (P-4).
  perform public.write_audit(v_h.circle_id, 'handoff_submitted', 'handoffs', v_h.id,
    jsonb_build_object('items', (select count(*) from public.handoff_items where handoff_id = v_h.id),
                       'carried_over', v_added,
                       'not_added', (select count(*) from public.handoff_items where handoff_id = v_h.id and carry_choice = 'dont_add'),
                       'replaced', v_replaced, 'has_note', v_h.note is not null));
  return jsonb_build_object('id', v_h.id, 'version', v_h.version, 'submitted_at', v_h.submitted_at);
end;
$$;
revoke all on function public.submit_handoff(uuid, integer, text) from public, anon;
grant execute on function public.submit_handoff(uuid, integer, text) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- handoff_signoff: the note, the signature and the tasks added to the next shift (R5.12).
-- ---------------------------------------------------------------------------------------------
create function public.handoff_signoff(p_handoff_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_h public.handoffs%rowtype;
  v_full boolean;
begin
  if (select auth.uid()) is null or not public.can_read_handoff(p_handoff_id) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  select * into v_h from public.handoffs where id = p_handoff_id;
  v_full := public.handoff_access(p_handoff_id) = 'full';
  return jsonb_build_object(
    'id', v_h.id, 'note', v_h.note, 'signed_initials', v_h.signed_initials, 'signed_at', v_h.signed_at,
    'author_id', v_h.created_by, 'next_caregiver_id', v_h.next_caregiver_id,
    'added', coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id and i.carry_choice = 'add'), '[]'::jsonb),
    -- The choices for the tasks not added, for readers of the whole handoff.
    'not_added', case when v_full then coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id and i.carry_choice = 'dont_add'), '[]'::jsonb) end
  );
end;
$$;
revoke all on function public.handoff_signoff(uuid) from public, anon;
grant execute on function public.handoff_signoff(uuid) to authenticated;
