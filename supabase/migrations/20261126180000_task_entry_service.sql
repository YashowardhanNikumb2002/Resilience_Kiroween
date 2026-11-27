-- Task 2.2: the task entry service (R4.11, R4.14, E-4, E-5; design "Drafts, retry and
-- idempotency" and the matrix rows for task entries and routine templates).
--
-- * save_task_entry(): creates or edits one task entry. The screen makes a `client_id` when the
--   entry starts. A retried create with the same `client_id` returns the row that already exists
--   and changes nothing, so a retry never makes a duplicate (E-4). An edit must send the version
--   it was based on; a stale version is refused with hint `version_conflict` (E-5). Owners and
--   family caregivers may edit any entry in their circle; a professional helper only their own
--   (matrix 1.6). The status, support level and "What got in the way?" rules from 2.1 still
--   apply, and so does the rule that only a member allowed to verify medication can record a
--   verified dose (trigger task_entries_ty_rules, which also writes the audit entry).
-- * save_routine_template(): the explicit save of a routine and its tasks (R4.14). Owner or
--   family caregiver. Every save bumps the template's version (`last_saved_at` changes) and
--   writes one `routine_template_saved` audit entry, even when only the task list changed. A
--   task left out of the list is switched off (`is_active = false`), never deleted, because
--   entries point at it. Tasks from an approved plan or a recommendation are not touched here.
--
-- Missing and forbidden records get the same refusal (E-3). No free text goes to the audit log.

alter table public.routine_templates add column last_saved_at timestamptz not null default now();

-- ---------------------------------------------------------------------------------------------
-- Medication entries, after Suchith's review of #45 (R4.12, S-4):
-- * a verified dose belongs only to a completed task, so a declined, postponed or not-attempted
--   entry can never count as given;
-- * the medication view also requires `completed`, so the count holds even if that rule moves;
-- * setting or removing a verification needs the verify permission, and removing one writes
--   its own audit entry, so a verified dose can never disappear without a trace.
-- ---------------------------------------------------------------------------------------------
alter table public.task_entries add constraint task_entries_verified_only_when_completed
  check (med_entry_type is distinct from 'administration_verified' or status = 'completed');

create or replace view public.medication_administrations with (security_invoker = true) as
  select e.id, e.circle_id, e.task_definition_id, e.entry_date, e.shift_id,
         e.created_by as verified_by, e.created_at as verified_at
    from public.task_entries e
   where e.med_entry_type = 'administration_verified' and e.status = 'completed';

create or replace function public.task_entries_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_med boolean;
  v_actor uuid;
  v_was_verified boolean := tg_op = 'UPDATE' and old.med_entry_type = 'administration_verified';
  v_is_verified boolean := new.med_entry_type = 'administration_verified';
begin
  select d.is_medication_related into v_med from public.task_definitions d
    where d.id = new.task_definition_id and d.circle_id = new.circle_id;
  if not found then
    raise exception 'The entry and its task must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  if new.not_done_choices is not null
     and cardinality(new.not_done_choices) <> (select count(distinct c) from unnest(new.not_done_choices) c) then
    raise exception 'Choose each reason once.' using errcode = '23514', hint = 'not_done_choices_repeated';
  end if;
  if new.med_entry_type is not null and not v_med then
    raise exception 'Medication entry types belong to medication tasks only.'
      using errcode = '23514', hint = 'med_entry_not_medication_task';
  end if;
  -- Same rule as task_entries_verified_only_when_completed, raised first so the screen gets a
  -- clear hint instead of a bare CHECK failure (review on #45).
  if new.med_entry_type = 'administration_verified' and new.status is distinct from 'completed' then
    raise exception 'A verified dose can only be recorded on a completed task.'
      using errcode = '23514', hint = 'verified_needs_completed';
  end if;
  -- Setting a verification, or taking one away, needs the verify permission.
  if v_is_verified is distinct from v_was_verified and (v_is_verified or v_was_verified) then
    v_actor := coalesce((select auth.uid()), new.updated_by);
    if not exists (
      select 1 from public.memberships m
      where m.circle_id = new.circle_id and m.user_id = v_actor
        and m.removed_at is null and m.can_verify_medication
    ) then
      raise exception 'Only a caregiver allowed to verify medication can record this.'
        using errcode = '42501', hint = 'cannot_verify_medication';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.audit_plan_and_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'routine_templates' then
    perform public.write_audit(new.circle_id, 'routine_template_saved', 'routine_templates', new.id,
      jsonb_build_object('is_active', new.is_active, 'version', new.version), new.updated_by);
  elsif new.med_entry_type = 'administration_verified'
        and (tg_op = 'INSERT' or old.med_entry_type is distinct from new.med_entry_type) then
    perform public.write_audit(new.circle_id, 'medication_administration_verified', 'task_entries', new.id,
      jsonb_build_object('task_definition_id', new.task_definition_id, 'entry_date', new.entry_date),
      new.updated_by);
  elsif tg_op = 'UPDATE' and old.med_entry_type = 'administration_verified'
        and new.med_entry_type is distinct from old.med_entry_type then
    perform public.write_audit(new.circle_id, 'medication_verification_removed', 'task_entries', new.id,
      jsonb_build_object('task_definition_id', new.task_definition_id, 'entry_date', new.entry_date),
      new.updated_by);
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_task_entry
-- ---------------------------------------------------------------------------------------------
-- Note (review on #45): this function writes every field it is given and sets any argument not
-- sent to its default (null or false). Keeping fields on a partial edit is done by the route
-- (`mergeEdit` in src/server/task-entries.ts), which fills omitted fields from the stored row.
-- Any other caller must send the full entry.
create function public.save_task_entry(
  p_circle_id uuid,
  p_client_id uuid,
  p_expected_version integer,
  p_task_definition_id uuid,
  p_entry_date date,
  p_status public.task_status,
  p_support_level public.support_level default null,
  p_med_entry_type public.medication_entry_type default null,
  p_medication_concern boolean default false,
  p_not_done_choices public.not_done_choice[] default null,
  p_duration_minutes integer default null,
  p_comfort_or_preference_note text default null,
  p_non_completion_reason text default null,
  p_context_note text default null,
  p_follow_up_flag boolean default false,
  p_shift_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_e public.task_entries%rowtype;
begin
  if v_user is null or p_client_id is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  select * into v_e from public.task_entries
    where circle_id = p_circle_id and client_id = p_client_id for update;

  if v_e.id is null then
    -- An edit of an entry that does not exist (or is not visible) looks like a missing record.
    if p_expected_version is not null then
      perform public.access_denied('not_member_or_no_entry');
    end if;
    if not exists (select 1 from public.task_definitions d
                   where d.id = p_task_definition_id and d.circle_id = p_circle_id) then
      perform public.access_denied('not_member_or_no_task');
    end if;
    -- A new entry needs a task that is switched on and valid on that day (review on #45).
    if not exists (select 1 from public.task_definitions d
                   where d.id = p_task_definition_id and d.is_active
                     and (d.valid_from is null or p_entry_date >= d.valid_from)
                     and (d.valid_to is null or p_entry_date <= d.valid_to)) then
      raise exception 'This task is not on the plan for that day.'
        using errcode = '22023', hint = 'task_not_active';
    end if;
    begin
      insert into public.task_entries (
        circle_id, task_definition_id, entry_date, shift_id, client_id, status, support_level,
        med_entry_type, medication_concern, not_done_choices, duration_minutes,
        comfort_or_preference_note, non_completion_reason, context_note, follow_up_flag, source_type
      ) values (
        p_circle_id, p_task_definition_id, p_entry_date, p_shift_id, p_client_id, p_status, p_support_level,
        p_med_entry_type, coalesce(p_medication_concern, false), p_not_done_choices, p_duration_minutes,
        p_comfort_or_preference_note, p_non_completion_reason, p_context_note,
        coalesce(p_follow_up_flag, false), 'caregiver'
      ) returning * into v_e;
    exception when unique_violation then
      -- Two copies of the same create arrived at once. The other one won; return it.
      select * into v_e from public.task_entries
        where circle_id = p_circle_id and client_id = p_client_id;
    end;
    return jsonb_build_object('id', v_e.id, 'version', v_e.version);
  end if;

  -- The entry exists. Without a version this is a retry of the create: change nothing.
  if p_expected_version is null then
    return jsonb_build_object('id', v_e.id, 'version', v_e.version);
  end if;
  -- A professional helper edits only their own entries.
  if not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
     and v_e.created_by <> v_user then
    perform public.access_denied('not_member_or_no_entry');
  end if;
  perform public.check_version(p_expected_version, v_e.version);
  if p_task_definition_id is distinct from v_e.task_definition_id or p_entry_date is distinct from v_e.entry_date then
    raise exception 'An entry stays with its task and day. Start a new entry instead.'
      using errcode = '22023', hint = 'entry_task_fixed';
  end if;
  update public.task_entries set
    status = p_status,
    support_level = p_support_level,
    med_entry_type = p_med_entry_type,
    medication_concern = coalesce(p_medication_concern, false),
    not_done_choices = p_not_done_choices,
    duration_minutes = p_duration_minutes,
    comfort_or_preference_note = p_comfort_or_preference_note,
    non_completion_reason = p_non_completion_reason,
    context_note = p_context_note,
    follow_up_flag = coalesce(p_follow_up_flag, false),
    shift_id = p_shift_id,
    version = v_e.version
  where id = v_e.id
  returning * into v_e;
  return jsonb_build_object('id', v_e.id, 'version', v_e.version);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- save_routine_template
--   p_tasks: a JSON list of tasks, each {"id"?, "name", "time_group", "shift_label"?,
--   "due_time"?, "is_medication_related"?, "category"?, "sort_order"?}. A task with an id must
--   already belong to this template. At most 60 tasks.
-- ---------------------------------------------------------------------------------------------
create function public.save_routine_template(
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
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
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

revoke all on function public.save_task_entry(uuid, uuid, integer, uuid, date, public.task_status,
  public.support_level, public.medication_entry_type, boolean, public.not_done_choice[], integer,
  text, text, text, boolean, uuid) from public, anon;
grant execute on function public.save_task_entry(uuid, uuid, integer, uuid, date, public.task_status,
  public.support_level, public.medication_entry_type, boolean, public.not_done_choice[], integer,
  text, text, text, boolean, uuid) to authenticated;
revoke all on function public.save_routine_template(uuid, uuid, integer, text, boolean, jsonb) from public, anon;
grant execute on function public.save_routine_template(uuid, uuid, integer, text, boolean, jsonb) to authenticated;
