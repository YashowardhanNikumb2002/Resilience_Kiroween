-- Task 2.1: the plan and task tables (R4.3 to R4.7, R4.12, R4.15; design "Plan and tasks").
--
-- * routine_templates: one active routine per circle.
-- * task_definitions: the tasks in a routine, plus dated tasks from an approved plan or a
--   confirmed clinician recommendation (`valid_from`, `valid_to`, `origin`).
-- * task_entries: what happened on one day for one task. Task status and support level are two
--   separate columns (R4.5). A support level is allowed only for `completed` and
--   `needs_follow_up` (R4.6, OD-30); null there means "not recorded" (R4.7).
-- * medication_administrations: the only place that counts a dose as given. It lists
--   `administration_verified` entries only (R4.12, property G).
--
-- Reads: every active member of the circle (matrix 1.6). Writes: none from the API in this task.
-- Task 2.2 adds the writer functions (task entry service with client_id and version, and
-- save_routine_template()). Until then nothing but the database itself can write these tables.
-- The medication rules and audit entries are triggers, so they also hold for 2.2's functions.
--
-- Nothing here stores a dose, a time to give medication or what to do about a medication
-- concern (S-4). `medication_concern` only makes the screen show the standard text.

create type public.task_status as enum (
  'completed', 'offered', 'declined', 'postponed', 'not_attempted', 'needs_follow_up'
);
create type public.support_level as enum (
  'independent', 'verbal_cue_or_reassurance', 'visual_cue_or_setup',
  'partial_physical_assistance', 'full_assistance'
);
create type public.medication_entry_type as enum (
  'scheduled_reminder', 'willingness_observation', 'administration_verified'
);
create type public.not_done_choice as enum (
  'tired', 'in_pain', 'not_interested', 'confused_by_steps', 'too_noisy', 'other'
);
create type public.task_time_group as enum ('morning', 'afternoon', 'evening', 'named_shift');
create type public.task_origin as enum ('caregiver', 'clinician_recommendation', 'plan_suggestion');
-- "A category for meals" (task 2.1; the Meals progress tile needs it). Proposed list.
create type public.task_category as enum ('meal', 'personal_care', 'activity', 'rest', 'other');

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------
create table public.routine_templates (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  is_active boolean not null default false,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);
-- One active routine per circle.
create unique index routine_templates_one_active on public.routine_templates (circle_id) where is_active;

create table public.task_definitions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  -- Null for a dated task from an approved plan or a recommendation, which never edits the routine.
  template_id uuid references public.routine_templates (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  time_group public.task_time_group not null,
  shift_label text check (shift_label is null or length(btrim(shift_label)) between 1 and 60),
  due_time time,
  default_assignee uuid references auth.users (id),
  is_medication_related boolean not null default false,
  category public.task_category not null default 'other',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  valid_from date,
  valid_to date,
  origin public.task_origin not null default 'caregiver',
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint task_definitions_dates check (valid_to is null or valid_from is null or valid_to >= valid_from),
  constraint task_definitions_shift_label check ((time_group = 'named_shift') = (shift_label is not null))
);
create index task_definitions_by_template on public.task_definitions (template_id, sort_order);
create index task_definitions_by_circle on public.task_definitions (circle_id);

create table public.task_entries (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  task_definition_id uuid not null references public.task_definitions (id) on delete cascade,
  entry_date date not null,
  -- Shifts come in task 3.6; the foreign key is added there.
  shift_id uuid,
  -- Set by the screen. A retried save with the same client_id is the same entry (2.2, E-4).
  client_id uuid not null,
  status public.task_status not null,
  support_level public.support_level,
  med_entry_type public.medication_entry_type,
  medication_concern boolean not null default false,
  not_done_choices public.not_done_choice[],
  duration_minutes integer check (duration_minutes between 0 and 1440),
  comfort_or_preference_note text check (length(comfort_or_preference_note) <= 2000),
  non_completion_reason text check (length(non_completion_reason) <= 2000),
  context_note text check (length(context_note) <= 2000),
  follow_up_flag boolean not null default false,
  choices_offered integer check (choices_offered >= 0),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, client_id),
  -- R4.6 (OD-30): a support level only for completed and needs-follow-up tasks.
  constraint task_entries_support_level_only_when_done
    check (support_level is null or status in ('completed', 'needs_follow_up')),
  -- R4.15: "What got in the way?" only for tasks that were not completed, at most three.
  constraint task_entries_not_done_choices_status
    check (not_done_choices is null or status in ('declined', 'postponed', 'not_attempted', 'needs_follow_up')),
  constraint task_entries_not_done_choices_count
    check (not_done_choices is null or cardinality(not_done_choices) between 1 and 3)
);
create index task_entries_by_circle_date on public.task_entries (circle_id, entry_date);
create index task_entries_by_task_date on public.task_entries (task_definition_id, entry_date desc);
create index task_entries_follow_ups on public.task_entries (circle_id, follow_up_flag) where follow_up_flag;

-- ---------------------------------------------------------------------------------------------
-- Rules that need a lookup (triggers)
-- ---------------------------------------------------------------------------------------------
-- A task belongs to the same circle as its routine.
create function public.task_definitions_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.template_id is not null and not exists (
    select 1 from public.routine_templates t where t.id = new.template_id and t.circle_id = new.circle_id
  ) then
    raise exception 'The task and its routine must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_rules() from public, anon, authenticated;
create trigger task_definitions_rules
  before insert or update of template_id, circle_id on public.task_definitions
  for each row execute function public.task_definitions_rules();

-- Task entries: same circle as the task; "What got in the way?" choices are distinct;
-- a medication entry type only on a medication-related task; and only a member allowed to
-- verify medication may record `administration_verified` (R4.12). Runs after set_provenance
-- (trigger names fire in alphabetical order), so created_by is already the signed-in person.
create function public.task_entries_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_med boolean;
  v_actor uuid;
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
  if new.med_entry_type = 'administration_verified'
     and (tg_op = 'INSERT' or old.med_entry_type is distinct from new.med_entry_type) then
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
revoke all on function public.task_entries_rules() from public, anon, authenticated;
create trigger task_entries_ty_rules
  before insert or update on public.task_entries
  for each row execute function public.task_entries_rules();

-- ---------------------------------------------------------------------------------------------
-- Provenance and history (task 1.3)
-- ---------------------------------------------------------------------------------------------
create trigger routine_templates_set_provenance before insert or update on public.routine_templates
  for each row execute function public.set_provenance();
create trigger routine_templates_capture_version after update or delete on public.routine_templates
  for each row execute function public.capture_version();
create trigger task_definitions_set_provenance before insert or update on public.task_definitions
  for each row execute function public.set_provenance();
create trigger task_definitions_capture_version after update or delete on public.task_definitions
  for each row execute function public.capture_version();
create trigger task_entries_set_provenance before insert or update on public.task_entries
  for each row execute function public.set_provenance();
create trigger task_entries_capture_version after update or delete on public.task_entries
  for each row execute function public.capture_version();

-- History follows each table's read rule (1.3). Keeps every rule from 1.6.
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
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Audit (R2.8): routine_template_saved and medication_administration_verified. Ids and flags
-- only, never the routine name or any note (P-4).
-- ---------------------------------------------------------------------------------------------
create function public.audit_plan_and_tasks()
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
  end if;
  return null;
end;
$$;
revoke all on function public.audit_plan_and_tasks() from public, anon, authenticated;
create trigger routine_templates_audit after insert or update on public.routine_templates
  for each row execute function public.audit_plan_and_tasks();
create trigger task_entries_audit after insert or update of med_entry_type on public.task_entries
  for each row execute function public.audit_plan_and_tasks();

-- ---------------------------------------------------------------------------------------------
-- The only count of doses given (R4.12, property G). Runs as the caller, so the table's
-- read rule applies.
-- ---------------------------------------------------------------------------------------------
create view public.medication_administrations with (security_invoker = true) as
  select e.id, e.circle_id, e.task_definition_id, e.entry_date, e.shift_id,
         e.created_by as verified_by, e.created_at as verified_at
    from public.task_entries e
   where e.med_entry_type = 'administration_verified';

-- ---------------------------------------------------------------------------------------------
-- Access: read for active members; no direct writes (task 2.2 adds the writer functions).
-- ---------------------------------------------------------------------------------------------
revoke all on public.routine_templates, public.task_definitions, public.task_entries,
  public.medication_administrations from anon, authenticated;
grant select on public.routine_templates, public.task_definitions, public.task_entries,
  public.medication_administrations to authenticated;

alter table public.routine_templates enable row level security;
alter table public.routine_templates force row level security;
alter table public.task_definitions enable row level security;
alter table public.task_definitions force row level security;
alter table public.task_entries enable row level security;
alter table public.task_entries force row level security;

create policy routine_templates_select on public.routine_templates
  for select to authenticated using ((select public.is_member(circle_id)));
create policy task_definitions_select on public.task_definitions
  for select to authenticated using ((select public.is_member(circle_id)));
create policy task_entries_select on public.task_entries
  for select to authenticated using ((select public.is_member(circle_id)));
