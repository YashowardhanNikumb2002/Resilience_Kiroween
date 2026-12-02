-- Task 2.10: save which dose concern was chosen (R4.13, S-4).
-- First named 20261130010000; renamed (review on #129) so it sorts after every migration already on
-- main (20261201011000) and in the open stack (up to 20261201090000). The hosted database refuses an
-- older-dated migration after newer ones without `db push --include-all`. Nothing else redefines
-- save_task_entry(), so the new position changes nothing in what it does.
-- Until now the entry stored only a yes or no (`medication_concern`), so a saved "a dose may have
-- been missed" came back as "I am unsure about a dose". The kind changes only the label on the
-- screen. The notice is the same for all three and the app never says what to do about the dose.
alter table public.task_entries add column medication_concern_kind text;
-- A concern saved before this column existed has no kind (it was the old "unsure" choice, and the
-- screen reads it that way). A new save always sets one. No kind without a concern.
alter table public.task_entries add constraint task_entries_concern_kind_check
  check (
    medication_concern_kind is null
    or (medication_concern and medication_concern_kind in ('unsure', 'missed', 'double'))
  );
-- The argument list changes, so the old function is replaced, not extended.
drop function public.save_task_entry(uuid, uuid, integer, uuid, date, public.task_status,
  public.support_level, public.medication_entry_type, boolean, public.not_done_choice[], integer,
  text, text, text, boolean, uuid);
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
  p_medication_concern_kind text default null,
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
  v_kind text;
begin
  if v_user is null or p_client_id is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- The kind of dose concern is kept only with a concern. A concern sent without a kind is
  -- "unsure", the one choice the screen had before the kind was saved (task 2.10, R4.13).
  if p_medication_concern_kind is not null
     and p_medication_concern_kind not in ('unsure', 'missed', 'double') then
    raise exception 'That dose concern is not one of the choices.'
      using errcode = '22023', hint = 'dose_concern_kind_invalid';
  end if;
  v_kind := case when coalesce(p_medication_concern, false)
                 then coalesce(p_medication_concern_kind, 'unsure') end;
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
        med_entry_type, medication_concern, medication_concern_kind, not_done_choices, duration_minutes,
        comfort_or_preference_note, non_completion_reason, context_note, follow_up_flag, source_type
      ) values (
        p_circle_id, p_task_definition_id, p_entry_date, p_shift_id, p_client_id, p_status, p_support_level,
        p_med_entry_type, coalesce(p_medication_concern, false), v_kind, p_not_done_choices, p_duration_minutes,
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
    medication_concern_kind = v_kind,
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
revoke all on function public.save_task_entry(uuid, uuid, integer, uuid, date, public.task_status,
  public.support_level, public.medication_entry_type, boolean, text, public.not_done_choice[],
  integer, text, text, text, boolean, uuid) from public, anon;
grant execute on function public.save_task_entry(uuid, uuid, integer, uuid, date, public.task_status,
  public.support_level, public.medication_entry_type, boolean, text, public.not_done_choice[],
  integer, text, text, text, boolean, uuid) to authenticated;
