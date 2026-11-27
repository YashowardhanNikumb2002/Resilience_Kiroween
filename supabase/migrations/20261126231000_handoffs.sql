-- Task 3.7 (database half): handoffs and carry-forward (R5.4 to R5.14, R14.10, OD-27; design
-- "handoffs", "handoff_items", "handoff_addenda", "carried_over_items", "handoff_reads",
-- "handoff_profile_notes").
--
-- What a professional helper sees (OI-3, decided by Nishita on 2026-11-26):
-- * only handoffs that are relevant to their own shift: one they wrote, one for the shift right
--   before a shift they are on, or one that names them as the next caregiver;
-- * always: coverage, next-shift priorities, the task table and the carried-over items;
-- * the sections that can hold personal details (completed care, exceptions, observation
--   highlights, incidents and response with its ABC summaries) only when the owner shares that
--   section with helpers. Sharing starts off for every section;
-- * safety exception: an ABC record that showed the urgent safety notice always reaches the
--   next caregiver on that shift (time, tags and what happened), whatever the setting, because
--   a real change must never be hidden (product-safety).
-- Helpers read handoffs only through read_handoff(), which applies these rules. Owners and
-- family caregivers read the tables directly.
--
-- Carry-forward (R5.8, S-4): postponed, not attempted and needs follow-up become open to-dos;
-- declined becomes information only, shown once at the next shift's start; a medication task
-- that was not completed becomes a medication check that never says "give later". To-dos and
-- medication checks stay open across shifts until someone completes or closes them.
-- A submitted handoff cannot be changed, only added to with an addendum (R5.11).

create type public.handoff_status as enum ('draft', 'submitted');
create type public.carried_kind as enum ('todo', 'information', 'medication_check');
create type public.carried_state as enum ('open', 'shown', 'completed', 'closed');
create type public.profile_note_status as enum ('saved', 'proposed', 'confirmed', 'declined');
create type public.handoff_section as enum ('completed_care', 'exceptions', 'observation_highlights', 'incidents_response');

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------
create table public.handoffs (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  client_id uuid not null,
  status public.handoff_status not null default 'draft',
  -- Coverage (R5.5): who covered, when, and who comes next.
  coverage_caregiver_id uuid references auth.users (id),
  coverage_date date,
  coverage_start timestamptz,
  coverage_end timestamptz,
  next_caregiver_id uuid references auth.users (id),
  completed_care text check (length(completed_care) <= 4000),
  exceptions text check (length(exceptions) <= 4000),
  observation_highlights text check (length(observation_highlights) <= 4000),
  incidents_response text check (length(incidents_response) <= 4000),
  next_shift_priorities text check (length(next_shift_priorities) <= 4000),
  confirmed_nothing_in_exceptions boolean not null default false,
  confirmed_nothing_in_priorities boolean not null default false,
  submitted_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, client_id),
  constraint handoffs_submitted_pair check ((status = 'submitted') = (submitted_at is not null)),
  constraint handoffs_coverage_order check (coverage_end is null or coverage_start is null or coverage_end > coverage_start)
);
create index handoffs_by_circle_status on public.handoffs (circle_id, status);
create index handoffs_by_shift on public.handoffs (shift_id);

-- Frozen at submit (R5.7): each task's status and support level as handed over.
create table public.handoff_items (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  task_definition_id uuid references public.task_definitions (id) on delete set null,
  task_name text not null,
  is_medication_related boolean not null,
  status public.task_status not null,
  support_level public.support_level,
  not_done_choices public.not_done_choice[],
  note text,
  source_task_entry_id uuid references public.task_entries (id) on delete set null
);
create index handoff_items_by_handoff on public.handoff_items (handoff_id);

-- Frozen at submit: the shift's ABC records, so the handoff keeps what was handed over (R6.8,
-- R14.10) and a helper can be shown a summary without reading the observation table.
create table public.handoff_observations (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  observation_id uuid references public.abc_observations (id) on delete set null,
  observed_at timestamptz not null,
  tag_keys text[] not null default '{}',
  behavior text not null,
  outcome public.abc_outcome,
  needs_finishing boolean not null,
  escalation_shown boolean not null
);
create index handoff_observations_by_handoff on public.handoff_observations (handoff_id);

create table public.handoff_addenda (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  text text not null check (length(btrim(text)) between 1 and 2000)
);
create index handoff_addenda_by_handoff on public.handoff_addenda (handoff_id, created_at);

create table public.carried_over_items (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  handoff_item_id uuid not null references public.handoff_items (id) on delete cascade,
  task_definition_id uuid references public.task_definitions (id) on delete set null,
  task_name text not null,
  kind public.carried_kind not null,
  state public.carried_state not null,
  -- "Declined, tired" (R5.8): the reasons the caregiver chose, never a judgement.
  reason_choices public.not_done_choice[],
  from_shift_id uuid not null references public.shifts (id) on delete cascade,
  created_at timestamptz not null default now(),
  closed_by uuid references auth.users (id),
  closed_at timestamptz,
  close_reason text check (length(close_reason) <= 300),
  constraint carried_over_items_closed_pair check ((closed_by is null) = (closed_at is null)),
  constraint carried_over_items_closed_state check ((state in ('completed', 'closed')) = (closed_at is not null)),
  constraint carried_over_items_kind_state check (
    (kind = 'information' and state = 'shown') or (kind <> 'information' and state <> 'shown')
  )
);
create index carried_over_items_open on public.carried_over_items (circle_id) where state = 'open';
create index carried_over_items_by_shift on public.carried_over_items (from_shift_id);

create table public.handoff_reads (
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  read_at timestamptz not null default now(),
  primary key (handoff_id, user_id)
);

create table public.handoff_profile_notes (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  "group" public.profile_group not null,
  text text not null check (length(btrim(text)) between 1 and 2000),
  status public.profile_note_status not null,
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  resulting_profile_field_id uuid references public.profile_fields (id) on delete set null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

-- The owner's choice of which sections helpers see (OI-3). No row means not shared.
create table public.circle_handoff_sharing (
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  section public.handoff_section not null,
  shared_with_helpers boolean not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (circle_id, section)
);

-- Links from observations (3.1) to shifts and handoffs, now that both exist.
alter table public.abc_observations
  add constraint abc_observations_shift_fk foreign key (shift_id) references public.shifts (id) on delete set null,
  add constraint abc_observations_handoff_fk foreign key (handoff_id) references public.handoffs (id) on delete set null;
create trigger abc_observations_shift_links before insert or update of shift_id, circle_id on public.abc_observations
  for each row execute function public.shift_links_rules();
create trigger handoffs_shift_links before insert or update of shift_id, circle_id on public.handoffs
  for each row execute function public.shift_links_rules();

-- ---------------------------------------------------------------------------------------------
-- A submitted handoff never changes (R5.11). Drafts change only through save_handoff_draft().
-- ---------------------------------------------------------------------------------------------
create function public.handoffs_freeze()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'A submitted handoff cannot be removed.' using errcode = '42501', hint = 'handoff_submitted';
    end if;
    return old;
  end if;
  if old.status <> 'draft' then
    raise exception 'A submitted handoff cannot be changed. Add an addendum instead.'
      using errcode = '42501', hint = 'handoff_submitted';
  end if;
  return new;
end;
$$;
revoke all on function public.handoffs_freeze() from public, anon, authenticated;
create trigger handoffs_freeze before update or delete on public.handoffs
  for each row execute function public.handoffs_freeze();

-- Provenance and history (1.3): drafts keep their earlier versions.
create trigger handoffs_set_provenance before insert or update on public.handoffs
  for each row execute function public.set_provenance();
create trigger handoffs_capture_version after update or delete on public.handoffs
  for each row execute function public.capture_version();
create trigger handoff_profile_notes_set_provenance before insert or update on public.handoff_profile_notes
  for each row execute function public.set_provenance();

-- ---------------------------------------------------------------------------------------------
-- Who may read a handoff, and how much (OI-3)
-- ---------------------------------------------------------------------------------------------
-- 'full' for owners and family caregivers (submitted handoffs, and their own drafts),
-- 'helper' for a professional helper the handoff is relevant to, null for everyone else.
create function public.handoff_access(p_handoff_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when h.id is null then null
    when h.status = 'draft' then case when h.created_by = (select auth.uid()) and public.is_member(h.circle_id) then 'full' end
    when public.has_role(h.circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then 'full'
    when public.has_role(h.circle_id, array['professional_helper']::public.circle_role[]) and (
      h.created_by = (select auth.uid())
      or h.next_caregiver_id = (select auth.uid())
      or exists (
        -- The shift right after the handoff's shift, if this helper is on it.
        select 1 from public.shifts nxt
        join public.shift_assignments a on a.shift_id = nxt.id and a.user_id = (select auth.uid())
        where nxt.id = (
          select s2.id from public.shifts s2, public.shifts s1
          where s1.id = h.shift_id and s2.circle_id = h.circle_id and s2.starts_at > s1.starts_at
          order by s2.starts_at limit 1
        )
      )
    ) then 'helper'
    else null
  end
  from (select 1) one
  left join public.handoffs h on h.id = p_handoff_id;
$$;

-- Whether the caller may read a handoff at all (true or false, nothing else).
create function public.can_read_handoff(p_handoff_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.handoff_access(p_handoff_id) is not null;
$$;

create function public.handoff_section_shared(p_circle_id uuid, p_section public.handoff_section)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select shared_with_helpers from public.circle_handoff_sharing
                   where circle_id = p_circle_id and section = p_section), false);
$$;

-- The handoff as this person may see it (R5.12). The one read path for helpers.
create function public.read_handoff(p_handoff_id uuid)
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
  v_share_cc boolean; v_share_ex boolean; v_share_oh boolean; v_share_ir boolean;
begin
  if (select auth.uid()) is null or v_access is null then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  select * into v_h from public.handoffs where id = p_handoff_id;
  v_full := v_access = 'full';
  v_share_cc := v_full or public.handoff_section_shared(v_h.circle_id, 'completed_care');
  v_share_ex := v_full or public.handoff_section_shared(v_h.circle_id, 'exceptions');
  v_share_oh := v_full or public.handoff_section_shared(v_h.circle_id, 'observation_highlights');
  v_share_ir := v_full or public.handoff_section_shared(v_h.circle_id, 'incidents_response');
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
    'hidden_sections', to_jsonb(array_remove(array[
      case when not v_share_cc then 'completed_care' end, case when not v_share_ex then 'exceptions' end,
      case when not v_share_oh then 'observation_highlights' end, case when not v_share_ir then 'incidents_response' end
    ], null)),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'task_name', i.task_name, 'status', i.status, 'support_level', i.support_level,
        'is_medication_related', i.is_medication_related,
        'not_done_choices', i.not_done_choices) order by i.task_name)
      from public.handoff_items i where i.handoff_id = v_h.id), '[]'::jsonb),
    -- ABC summaries: all of them when incidents are shared; otherwise only the ones that showed
    -- the urgent safety notice (the safety exception).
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

-- The sections a helper on the next shift will see, for the line on the handoff form.
create function public.handoff_helper_sections(p_circle_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  return to_jsonb(array['coverage', 'next_shift_priorities', 'tasks', 'carried_over']
    || coalesce((select array_agg(section::text order by section) from public.circle_handoff_sharing
                 where circle_id = p_circle_id and shared_with_helpers), '{}'));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Owner: which sections helpers see (OI-3). Audited.
-- ---------------------------------------------------------------------------------------------
create function public.set_handoff_sharing(p_circle_id uuid, p_section public.handoff_section, p_shared boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  insert into public.circle_handoff_sharing (circle_id, section, shared_with_helpers, updated_by)
    values (p_circle_id, p_section, coalesce(p_shared, false), (select auth.uid()))
    on conflict (circle_id, section) do update
      set shared_with_helpers = excluded.shared_with_helpers, updated_by = excluded.updated_by, updated_at = now();
  perform public.write_audit(p_circle_id, 'handoff_sharing_changed', 'circle_handoff_sharing', null,
    jsonb_build_object('section', p_section, 'shared', coalesce(p_shared, false)));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Draft: pre-fill (R5.4) and autosave (R5.13, E-4, E-5)
-- ---------------------------------------------------------------------------------------------
-- What the shift's records say, for the screen to pre-fill the draft. Runs as the caller.
create function public.handoff_prefill(p_shift_id uuid)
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
    'helper_sections', public.handoff_helper_sections(v_s.circle_id)
  );
end;
$$;

create function public.save_handoff_draft(
  p_circle_id uuid,
  p_client_id uuid,
  p_expected_version integer,
  p_shift_id uuid,
  p_coverage_caregiver_id uuid default null,
  p_coverage_date date default null,
  p_coverage_start timestamptz default null,
  p_coverage_end timestamptz default null,
  p_next_caregiver_id uuid default null,
  p_completed_care text default null,
  p_exceptions text default null,
  p_observation_highlights text default null,
  p_incidents_response text default null,
  p_next_shift_priorities text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
begin
  if v_user is null or p_client_id is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- The covering caregiver and the next caregiver must be active members of this circle.
  if (p_coverage_caregiver_id is not null and not exists (
        select 1 from public.memberships m where m.circle_id = p_circle_id
          and m.user_id = p_coverage_caregiver_id and m.removed_at is null))
     or (p_next_caregiver_id is not null and not exists (
        select 1 from public.memberships m where m.circle_id = p_circle_id
          and m.user_id = p_next_caregiver_id and m.removed_at is null)) then
    raise exception 'Choose someone in the care circle.' using errcode = '22023', hint = 'caregiver_not_in_circle';
  end if;
  select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id for update;
  if v_h.id is null then
    if p_expected_version is not null then
      perform public.access_denied('not_member_or_no_handoff');
    end if;
    -- Only someone on the shift, an owner or a family caregiver writes its handoff (review on
    -- #50). Otherwise a helper could write one for any shift and read its ABC summaries back.
    if not exists (select 1 from public.shifts s where s.id = p_shift_id and s.circle_id = p_circle_id)
       or not (public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
               or exists (select 1 from public.shift_assignments a
                          where a.shift_id = p_shift_id and a.user_id = v_user)) then
      perform public.access_denied('not_member_or_no_shift');
    end if;
    begin
      insert into public.handoffs (circle_id, shift_id, client_id, coverage_caregiver_id, coverage_date, coverage_start,
        coverage_end, next_caregiver_id, completed_care, exceptions, observation_highlights, incidents_response,
        next_shift_priorities, source_type)
      values (p_circle_id, p_shift_id, p_client_id, p_coverage_caregiver_id, p_coverage_date, p_coverage_start,
        p_coverage_end, p_next_caregiver_id, p_completed_care, p_exceptions, p_observation_highlights,
        p_incidents_response, p_next_shift_priorities, 'caregiver')
      returning * into v_h;
    exception when unique_violation then
      select * into v_h from public.handoffs where circle_id = p_circle_id and client_id = p_client_id;
    end;
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  -- Only the author edits a draft, and only while still on the shift or an owner or family
  -- caregiver (re-review on #50). A retry without a version changes nothing (E-4).
  if v_h.created_by <> v_user
     or not (public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[])
             or exists (select 1 from public.shift_assignments a
                        where a.shift_id = v_h.shift_id and a.user_id = v_user)) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if p_expected_version is null then
    return jsonb_build_object('id', v_h.id, 'version', v_h.version);
  end if;
  if v_h.status <> 'draft' then
    raise exception 'A submitted handoff cannot be changed. Add an addendum instead.'
      using errcode = '42501', hint = 'handoff_submitted';
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  update public.handoffs set
    coverage_caregiver_id = p_coverage_caregiver_id, coverage_date = p_coverage_date,
    coverage_start = p_coverage_start, coverage_end = p_coverage_end, next_caregiver_id = p_next_caregiver_id,
    completed_care = p_completed_care, exceptions = p_exceptions, observation_highlights = p_observation_highlights,
    incidents_response = p_incidents_response, next_shift_priorities = p_next_shift_priorities,
    version = v_h.version
  where id = v_h.id
  returning * into v_h;
  return jsonb_build_object('id', v_h.id, 'version', v_h.version);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Submit (R5.6 to R5.8): rules, frozen copies, carry-forward, audit.
-- ---------------------------------------------------------------------------------------------
create function public.submit_handoff(
  p_handoff_id uuid,
  p_expected_version integer,
  p_confirm_nothing_in_exceptions boolean default false,
  p_confirm_nothing_in_priorities boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_h public.handoffs%rowtype;
  v_replaced integer;
begin
  select * into v_h from public.handoffs where id = p_handoff_id for update;
  -- The author must still be on the shift, or be an owner or a family caregiver.
  if v_user is null or v_h.id is null or v_h.created_by <> v_user or not public.is_member(v_h.circle_id)
     or not (public.has_role(v_h.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
             or exists (select 1 from public.shift_assignments a
                        where a.shift_id = v_h.shift_id and a.user_id = v_user)) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if v_h.status <> 'draft' then
    raise exception 'This handoff was already submitted.' using errcode = '22023', hint = 'handoff_submitted';
  end if;
  perform public.check_version(p_expected_version, v_h.version);
  -- R5.6: coverage is required; an empty section needs "Nothing to report?" confirmed.
  if v_h.coverage_caregiver_id is null or v_h.coverage_date is null or v_h.coverage_start is null or v_h.coverage_end is null then
    raise exception 'Add who covered the shift and when.' using errcode = '22023', hint = 'coverage_required';
  end if;
  if coalesce(btrim(v_h.exceptions), '') = '' and not coalesce(p_confirm_nothing_in_exceptions, false) then
    raise exception 'Nothing to report under exceptions?' using errcode = '22023', hint = 'confirm_nothing_in_exceptions';
  end if;
  if coalesce(btrim(v_h.next_shift_priorities), '') = '' and not coalesce(p_confirm_nothing_in_priorities, false) then
    raise exception 'Nothing to report for the next shift?' using errcode = '22023', hint = 'confirm_nothing_in_priorities';
  end if;

  -- Frozen task table (R5.7): the latest entry of each task in this shift.
  insert into public.handoff_items (handoff_id, circle_id, task_definition_id, task_name, is_medication_related,
    status, support_level, not_done_choices, note, source_task_entry_id)
  select v_h.id, v_h.circle_id, x.task_definition_id, x.name, x.is_medication_related, x.status, x.support_level,
         x.not_done_choices, x.non_completion_reason, x.id
  from (
    select distinct on (e.task_definition_id) e.*, d.name, d.is_medication_related
    from public.task_entries e join public.task_definitions d on d.id = e.task_definition_id
    where e.shift_id = v_h.shift_id
    order by e.task_definition_id, e.updated_at desc
  ) x;

  -- Frozen ABC summaries of this shift, "to finish" ones included (R14.10).
  insert into public.handoff_observations (handoff_id, circle_id, observation_id, observed_at, tag_keys, behavior,
    outcome, needs_finishing, escalation_shown)
  select v_h.id, v_h.circle_id, o.id, o.observed_at,
         coalesce((select array_agg(t.tag_key order by t.tag_key) from public.abc_observation_tags t where t.abc_id = o.id), '{}'),
         o.behavior, o.outcome, o.needs_finishing, o.escalation_shown
  from public.abc_observations o where o.shift_id = v_h.shift_id;

  -- Carry-forward (R5.8, S-4).
  insert into public.carried_over_items (circle_id, handoff_id, handoff_item_id, task_definition_id, task_name, kind,
    state, reason_choices, from_shift_id)
  select v_h.circle_id, v_h.id, i.id, i.task_definition_id, i.task_name,
         case when i.is_medication_related then 'medication_check'::public.carried_kind
              when i.status = 'declined' then 'information'
              else 'todo' end,
         case when i.status = 'declined' and not i.is_medication_related then 'shown'::public.carried_state else 'open' end,
         i.not_done_choices, v_h.shift_id
  from public.handoff_items i
  where i.handoff_id = v_h.id
    and (i.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined')
         or (i.is_medication_related and i.status <> 'completed'));
  -- A task carried over again replaces its earlier open item, so it is listed once (review on
  -- #50). The earlier item is closed with a fixed reason and counted in the audit entry.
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

  update public.handoffs set status = 'submitted', submitted_at = now(),
    confirmed_nothing_in_exceptions = coalesce(p_confirm_nothing_in_exceptions, false) and coalesce(btrim(v_h.exceptions), '') = '',
    confirmed_nothing_in_priorities = coalesce(p_confirm_nothing_in_priorities, false) and coalesce(btrim(v_h.next_shift_priorities), '') = '',
    version = v_h.version
  where id = v_h.id
  returning * into v_h;
  perform public.write_audit(v_h.circle_id, 'handoff_submitted', 'handoffs', v_h.id,
    jsonb_build_object('items', (select count(*) from public.handoff_items where handoff_id = v_h.id),
                       'carried_over', (select count(*) from public.carried_over_items where handoff_id = v_h.id),
                       'replaced', v_replaced));
  return jsonb_build_object('id', v_h.id, 'version', v_h.version, 'submitted_at', v_h.submitted_at);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- After submit: addendum (R5.11), "I've read this" (R5.9), closing items (R5.10)
-- ---------------------------------------------------------------------------------------------
create function public.add_handoff_addendum(p_handoff_id uuid, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h public.handoffs%rowtype;
  v_id uuid;
begin
  select * into v_h from public.handoffs where id = p_handoff_id;
  if (select auth.uid()) is null or v_h.id is null or not (
    v_h.created_by = (select auth.uid()) and public.is_member(v_h.circle_id)
    or public.has_role(v_h.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
  ) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if v_h.status <> 'submitted' then
    raise exception 'Edit the draft instead.' using errcode = '22023', hint = 'handoff_draft';
  end if;
  insert into public.handoff_addenda (handoff_id, circle_id, author_id, text)
    values (v_h.id, v_h.circle_id, (select auth.uid()), btrim(p_text))
    returning id into v_id;
  return v_id;
end;
$$;

-- Never blocks anything, needs no particular person, and no rule reads it (OD-27).
create function public.mark_handoff_read(p_handoff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h public.handoffs%rowtype;
begin
  select * into v_h from public.handoffs where id = p_handoff_id;
  if (select auth.uid()) is null or v_h.status is distinct from 'submitted' or public.handoff_access(p_handoff_id) is null then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  insert into public.handoff_reads (handoff_id, circle_id, user_id) values (v_h.id, v_h.circle_id, (select auth.uid()))
    on conflict (handoff_id, user_id) do nothing;
  if found then
    perform public.write_audit(v_h.circle_id, 'handoff_read', 'handoffs', v_h.id, '{}'::jsonb);
  end if;
end;
$$;

-- how: 'completed' (it was done) or 'closed' (not done; a short reason is required).
-- Anyone in the circle who did the task may mark it completed. Closing without doing it: the
-- owner or a family caregiver, or a helper for items from a shift they were on (R5.10). A
-- medication check is completed or closed only by the owner, a family caregiver or a member
-- allowed to verify medication.
create function public.close_carried_over_item(p_item_id uuid, p_how text, p_reason text default null)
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
  if v_i.kind = 'medication_check' and not (v_family or exists (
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
-- "Add to profile" from a handoff (R5.14)
-- ---------------------------------------------------------------------------------------------
-- Medication words belong in Care instructions, entered from the care team (R3.8, S-6).
create function public.mentions_medication(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_text, '') ~* '(\m(mg|mcg|ml|doses?|dosage|dosing|tablets?|pills?|capsules?|milligrams?|medicines?|medications?|meds|drugs?|prescriptions?|prescribed|pharmacy|pharmacist|inhalers?)\M|stop taking|[0-9]+\s?(mg|mcg|ml)\M)';
$$;

create function public.write_profile_note_field(p_note public.handoff_profile_notes)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
  v_field uuid;
begin
  select id into v_person from public.person_profiles where circle_id = p_note.circle_id;
  if v_person is null then
    raise exception 'Add the person''s preferred name first.' using errcode = '22023', hint = 'no_profile';
  end if;
  insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text, helper_visible, source_type)
    values (v_person, p_note.circle_id, p_note."group", 'handoff_note:' || p_note.id::text, p_note.text,
            p_note."group" <> 'known_context', 'handoff')
    returning id into v_field;
  return v_field;
end;
$$;

create function public.add_profile_note_from_handoff(p_handoff_id uuid, p_group public.profile_group, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_h public.handoffs%rowtype;
  v_family boolean;
  v_n public.handoff_profile_notes%rowtype;
begin
  select * into v_h from public.handoffs where id = p_handoff_id;
  if (select auth.uid()) is null or v_h.id is null or v_h.created_by <> (select auth.uid())
     or not public.is_member(v_h.circle_id) then
    perform public.access_denied('not_member_or_no_handoff');
  end if;
  if public.mentions_medication(p_text) then
    raise exception 'Medication information belongs in Care instructions, entered from the care team.'
      using errcode = '22023', hint = 'medication_in_note';
  end if;
  v_family := public.has_role(v_h.circle_id, array['owner', 'family_caregiver']::public.circle_role[]);
  insert into public.handoff_profile_notes (circle_id, handoff_id, "group", text, status, source_type)
    values (v_h.circle_id, v_h.id, p_group, btrim(p_text), case when v_family then 'saved'::public.profile_note_status else 'proposed'::public.profile_note_status end, 'handoff')
    returning * into v_n;
  if v_family then
    update public.handoff_profile_notes set resulting_profile_field_id = public.write_profile_note_field(v_n),
      version = v_n.version
      where id = v_n.id returning * into v_n;
  end if;
  perform public.write_audit(v_h.circle_id, 'handoff_profile_note_saved', 'handoff_profile_notes', v_n.id,
    jsonb_build_object('status', v_n.status, 'group', v_n."group"));
  return jsonb_build_object('id', v_n.id, 'status', v_n.status, 'profile_field_id', v_n.resulting_profile_field_id);
end;
$$;

create function public.decide_profile_note(p_note_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n public.handoff_profile_notes%rowtype;
begin
  select * into v_n from public.handoff_profile_notes where id = p_note_id for update;
  if (select auth.uid()) is null or v_n.id is null
     or not public.has_role(v_n.circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family_or_no_note');
  end if;
  if v_n.status <> 'proposed' then
    raise exception 'This note was already decided.' using errcode = '22023', hint = 'note_not_proposed';
  end if;
  if p_decision not in ('confirm', 'decline') then
    raise exception 'Choose confirm or decline.' using errcode = '22023', hint = 'decision_invalid';
  end if;
  if p_decision = 'confirm' then
    update public.handoff_profile_notes set status = 'confirmed', decided_by = (select auth.uid()), decided_at = now(),
      resulting_profile_field_id = public.write_profile_note_field(v_n), version = v_n.version
      where id = v_n.id returning * into v_n;
  else
    update public.handoff_profile_notes set status = 'declined', decided_by = (select auth.uid()), decided_at = now(),
      version = v_n.version
      where id = v_n.id returning * into v_n;
  end if;
  perform public.write_audit(v_n.circle_id, 'handoff_profile_note_decided', 'handoff_profile_notes', v_n.id,
    jsonb_build_object('decision', p_decision));
  return jsonb_build_object('id', v_n.id, 'status', v_n.status, 'profile_field_id', v_n.resulting_profile_field_id);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Names after removal (review on #22): active members still read the display name of anyone
-- who was ever a member of the same circle, so handoffs and history keep their authors (R2.5).
-- ---------------------------------------------------------------------------------------------
create function public.shared_circle_ever(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.circle_id = mine.circle_id
    where mine.user_id = (select auth.uid()) and mine.removed_at is null and theirs.user_id = p_user_id
  );
$$;
drop policy user_profiles_select on public.user_profiles;
create policy user_profiles_select on public.user_profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.shared_circle_ever(id)));

-- The latest submitted handoff of a shift, for any member of its circle. The start panel runs
-- as the caller, and helpers cannot read the handoffs table, so it finds the handoff here and
-- lets read_handoff() decide what this person sees (OI-3).
create function public.submitted_handoff_of_shift(p_shift_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select h.id from public.handoffs h
  where h.shift_id = p_shift_id and h.status = 'submitted' and public.is_member(h.circle_id)
  order by h.submitted_at desc limit 1;
$$;

-- ---------------------------------------------------------------------------------------------
-- The shift start panel (3.6), now with handoffs. Runs as the caller. Sections, in order:
-- carried_over (open to-dos and medication checks from any earlier shift, then the previous
-- shift's declined tasks as information; if the previous shift has no submitted handoff, its
-- unfinished entries as in 3.6), latest_handoff, follow_ups, profile_updates.
-- ---------------------------------------------------------------------------------------------
create or replace function public.shift_start_panel(p_shift_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_s public.shifts%rowtype;
  v_prev public.shifts%rowtype;
  v_handoff uuid;
begin
  select * into v_s from public.shifts where id = p_shift_id;
  if v_s.id is null then
    raise exception 'You don''t have access.' using errcode = '42501', hint = 'not_member_or_no_shift';
  end if;
  select * into v_prev from public.shifts
    where circle_id = v_s.circle_id and starts_at < v_s.starts_at
    order by starts_at desc limit 1;
  v_handoff := case when v_prev.id is not null then public.submitted_handoff_of_shift(v_prev.id) end;

  return jsonb_build_object(
    'shift_id', v_s.id,
    'previous_shift_id', v_prev.id,
    'sections', jsonb_build_array(
      jsonb_build_object('key', 'carried_over', 'items', coalesce((
        select jsonb_agg(x.item order by x.ord, x.at) from (
          -- Items carried forward by a submitted handoff and still open, from any earlier shift.
          select jsonb_build_object('carried_over_item_id', c.id, 'task_name', c.task_name,
                   'kind', case c.kind when 'todo' then 'to_do' else c.kind::text end,
                   'reason_choices', c.reason_choices, 'from_shift_id', c.from_shift_id) as item,
                 case c.kind when 'todo' then 0 when 'medication_check' then 1 else 2 end as ord, c.created_at as at
          from public.carried_over_items c
          where c.circle_id = v_s.circle_id and c.from_shift_id <> v_s.id
            and (c.state = 'open' or (c.state = 'shown' and c.from_shift_id = v_prev.id))
          union all
          -- No submitted handoff for the previous shift: its unfinished entries, as in 3.6.
          select jsonb_build_object('task_entry_id', e.id, 'task_name', d.name, 'status', e.status,
                   'kind', case when e.status = 'declined' and not d.is_medication_related then 'information'
                                when d.is_medication_related then 'medication_check' else 'to_do' end,
                   'reason_choices', e.not_done_choices, 'from_shift_id', e.shift_id),
                 case when d.is_medication_related then 1 when e.status = 'declined' then 2 else 0 end, e.updated_at
          from public.task_entries e join public.task_definitions d on d.id = e.task_definition_id
          where v_prev.id is not null and v_handoff is null and e.shift_id = v_prev.id
            and (e.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined')
                 or (d.is_medication_related and e.status <> 'completed'))
        ) x
      ), '[]'::jsonb)),
      -- read_handoff() applies the reader's rules (OI-3). A helper who is not on this shift gets
      -- no handoff here, rather than an error.
      jsonb_build_object('key', 'latest_handoff', 'handoff',
        case when v_handoff is not null and public.can_read_handoff(v_handoff)
             then public.read_handoff(v_handoff) end),
      jsonb_build_object('key', 'follow_ups', 'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'task_entry_id', e.id, 'task_name', d.name, 'entry_date', e.entry_date, 'status', e.status,
                 'kind', case when e.status = 'declined' or d.is_medication_related then 'information' else 'to_do' end,
                 'recorded_by', e.created_by
               ) order by (e.status = 'declined' or d.is_medication_related), e.entry_date desc)
        from public.task_entries e
        join public.task_definitions d on d.id = e.task_definition_id
        where e.circle_id = v_s.circle_id and e.follow_up_flag
          and e.entry_date between v_s.shift_date - 7 and v_s.shift_date
          and e.shift_id is distinct from v_s.id
          and not (v_prev.id is not null and e.shift_id is not distinct from v_prev.id
                   and e.status in ('postponed', 'not_attempted', 'needs_follow_up', 'declined'))
      ), '[]'::jsonb)),
      jsonb_build_object('key', 'profile_updates', 'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'profile_field_id', f.id, 'group', f."group", 'field_key', f.field_key,
                 'from_handoff', f.source_type = 'handoff',
                 'updated_by', f.updated_by, 'updated_at', f.updated_at
               ) order by (f.source_type = 'handoff') desc, f.updated_at desc)
        from public.profile_fields f
        where f.circle_id = v_s.circle_id
          and f.updated_at >= coalesce(v_prev.starts_at, v_s.starts_at - interval '7 days')
      ), '[]'::jsonb))
    )
  );
end;
$$;

-- History follows each table's read rule. Keeps every earlier rule.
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
    -- Handoffs: earlier versions are draft versions (a submitted handoff never changes), so
    -- only the author reads them, through record_versions_handoff_author below.
    when 'handoffs' then false
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access. Owners and family caregivers read submitted handoffs and their parts; each person
-- reads their own drafts. Helpers read handoffs only through read_handoff(). Every member reads
-- carried-over items (task names and reasons, no free text) and the sharing settings.
-- ---------------------------------------------------------------------------------------------
revoke all on public.handoffs, public.handoff_items, public.handoff_observations, public.handoff_addenda,
  public.carried_over_items, public.handoff_reads, public.handoff_profile_notes, public.circle_handoff_sharing
  from anon, authenticated;
grant select on public.handoffs, public.handoff_items, public.handoff_observations, public.handoff_addenda,
  public.carried_over_items, public.handoff_reads, public.handoff_profile_notes, public.circle_handoff_sharing
  to authenticated;
alter table public.handoffs enable row level security;
alter table public.handoffs force row level security;
alter table public.handoff_items enable row level security;
alter table public.handoff_items force row level security;
alter table public.handoff_observations enable row level security;
alter table public.handoff_observations force row level security;
alter table public.handoff_addenda enable row level security;
alter table public.handoff_addenda force row level security;
alter table public.carried_over_items enable row level security;
alter table public.carried_over_items force row level security;
alter table public.handoff_reads enable row level security;
alter table public.handoff_reads force row level security;
alter table public.handoff_profile_notes enable row level security;
alter table public.handoff_profile_notes force row level security;
alter table public.circle_handoff_sharing enable row level security;
alter table public.circle_handoff_sharing force row level security;

create policy handoffs_select on public.handoffs for select to authenticated using (
  (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
  or (status = 'submitted' and (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[])))
);
create policy handoff_items_select on public.handoff_items for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
);
create policy handoff_observations_select on public.handoff_observations for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
);
create policy handoff_addenda_select on public.handoff_addenda for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
);
create policy handoff_reads_select on public.handoff_reads for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
  or user_id = (select auth.uid())
);
create policy carried_over_items_select on public.carried_over_items for select to authenticated using (
  (select public.is_member(circle_id))
);
create policy handoff_profile_notes_select on public.handoff_profile_notes for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
  or (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
);
create policy circle_handoff_sharing_select on public.circle_handoff_sharing for select to authenticated using (
  (select public.is_member(circle_id))
);
-- Earlier versions of a handoff are its draft versions: only the author reads them (review on
-- #50). can_read_history() returns false for 'handoffs', so this is the only way in.
create policy record_versions_handoff_author on public.record_versions for select to authenticated using (
  table_name = 'handoffs'
  and (select public.is_member(circle_id))
  and exists (select 1 from public.handoffs h where h.id = record_id and h.created_by = (select auth.uid()))
);

-- Internal helpers: not callable through the API.
revoke all on function public.handoff_access(uuid) from public, anon, authenticated;
revoke all on function public.handoff_section_shared(uuid, public.handoff_section) from public, anon, authenticated;
revoke all on function public.write_profile_note_field(public.handoff_profile_notes) from public, anon, authenticated;
revoke all on function public.mentions_medication(text) from public, anon, authenticated;
revoke all on function public.shared_circle_ever(uuid) from public, anon;
grant execute on function public.shared_circle_ever(uuid) to authenticated;
-- The API: signed-in people only.
revoke all on function public.submitted_handoff_of_shift(uuid) from public, anon;
grant execute on function public.submitted_handoff_of_shift(uuid) to authenticated;
revoke all on function public.can_read_handoff(uuid) from public, anon;
grant execute on function public.can_read_handoff(uuid) to authenticated;
revoke all on function public.read_handoff(uuid) from public, anon;
grant execute on function public.read_handoff(uuid) to authenticated;
revoke all on function public.handoff_helper_sections(uuid) from public, anon;
grant execute on function public.handoff_helper_sections(uuid) to authenticated;
revoke all on function public.set_handoff_sharing(uuid, public.handoff_section, boolean) from public, anon;
grant execute on function public.set_handoff_sharing(uuid, public.handoff_section, boolean) to authenticated;
revoke all on function public.handoff_prefill(uuid) from public, anon;
grant execute on function public.handoff_prefill(uuid) to authenticated;
revoke all on function public.save_handoff_draft(uuid, uuid, integer, uuid, uuid, date, timestamptz, timestamptz, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.save_handoff_draft(uuid, uuid, integer, uuid, uuid, date, timestamptz, timestamptz, uuid, text, text, text, text, text) to authenticated;
revoke all on function public.submit_handoff(uuid, integer, boolean, boolean) from public, anon;
grant execute on function public.submit_handoff(uuid, integer, boolean, boolean) to authenticated;
revoke all on function public.add_handoff_addendum(uuid, text) from public, anon;
grant execute on function public.add_handoff_addendum(uuid, text) to authenticated;
revoke all on function public.mark_handoff_read(uuid) from public, anon;
grant execute on function public.mark_handoff_read(uuid) to authenticated;
revoke all on function public.close_carried_over_item(uuid, text, text) from public, anon;
grant execute on function public.close_carried_over_item(uuid, text, text) to authenticated;
revoke all on function public.add_profile_note_from_handoff(uuid, public.profile_group, text) from public, anon;
grant execute on function public.add_profile_note_from_handoff(uuid, public.profile_group, text) to authenticated;
revoke all on function public.decide_profile_note(uuid, text) from public, anon;
grant execute on function public.decide_profile_note(uuid, text) to authenticated;
