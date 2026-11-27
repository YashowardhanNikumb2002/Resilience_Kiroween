-- Task 3.1: the observation and behavior bar tables (R6.1, R6.2, R6.4, R6.8, R14.3, R14.4;
-- design "abc_observations", "behavior_tags", "abc_cause_checks", "circle_bar_buttons",
-- "bar_tag_hints", "review_flags").
--
-- * behavior_tags: the fixed tag list from R6.4 and R14.18. Keys and polarity only. The labels
--   live in BEHAVIOR_TAGS in src/content/standard-texts.ts (Nishita's wording, OI-13), so wording
--   has one home; a test checks that keys and polarity agree.
-- * abc_observations: one record of what happened. A one-tap save from the behavior bar may
--   have no text yet; a form save must describe what happened:
--   CHECK `source = 'bar' or behavior ~ '[^[:space:]]'` (R6.2, R14.3). btrim() would only strip
--   spaces, so a newline or a tab alone would have counted as a description.
-- * abc_observation_tags, abc_cause_checks ("Things I checked"; no cause or function column,
--   R6.7, R14.12), circle_bar_buttons, bar_tag_hints (Nishita's lookup rows, empty for now),
--   review_flags (Pattern noticed cards; P0 kinds bar_add and bar_hide).
--
-- Reads (matrix 1.6): owners and family caregivers read the circle's observations, tags and
-- checks; a professional helper reads only their own (design good_moments_v: "a professional
-- helper reads only their own rows"). Every member reads the circle's bar. Only the owner reads
-- review flags. Every signed-in person reads the tag list. No API writes in this task: the
-- writer functions come in 3.2 (quick log, bar buttons) and with the ABC form.
-- Links to shifts, handoffs and guidance get their foreign keys when those tables exist
-- (3.6, 3.7, 4.1).

create type public.tag_polarity as enum ('concern', 'positive', 'neutral');
create type public.abc_source as enum ('form', 'bar');
create type public.abc_outcome as enum ('more_comfortable', 'still_distressed', 'declined_help', 'needs_follow_up');
create type public.cause_check_area as enum ('body', 'needs', 'surroundings', 'approach');
create type public.review_flag_kind as enum ('support_pattern', 'bar_add', 'bar_hide');

-- ---------------------------------------------------------------------------------------------
-- Tag list (seed)
-- ---------------------------------------------------------------------------------------------
create table public.behavior_tags (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,40}$'),
  polarity public.tag_polarity not null,
  sort_order integer not null,
  -- Part of the default bar for a new circle (R14.18: five concern and three positive tags).
  on_default_bar boolean not null default false
);
insert into public.behavior_tags (key, polarity, sort_order, on_default_bar) values
  ('agitation',                  'concern',  10, true),
  ('repeated_questions',         'concern',  20, true),
  ('wandering_or_exit_seeking',  'concern',  30, true),
  ('distress_during_hygiene',    'concern',  40, true),
  ('sleep_or_late_day_changes',  'concern',  50, true),
  ('communication_frustration',  'concern',  60, false),
  ('medication_declined',        'concern',  70, false),
  ('changes_around_meals_or_activities', 'concern', 80, false),
  ('successful_reassurance',     'positive', 110, true),
  ('enjoyable_activity',         'positive', 120, true),
  ('felt_close',                 'positive', 130, true),
  ('shared_a_laugh',             'positive', 140, false);

-- ---------------------------------------------------------------------------------------------
-- Observations
-- ---------------------------------------------------------------------------------------------
create table public.abc_observations (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  -- Set by the screen; a retried save with the same client_id is the same record (E-4).
  client_id uuid not null,
  observed_at timestamptz not null default now(),
  source public.abc_source not null,
  antecedent text check (length(antecedent) <= 2000),
  behavior text not null default '' check (length(behavior) <= 2000),
  consequence text check (length(consequence) <= 2000),
  needs_finishing boolean not null default false,
  outcome public.abc_outcome,
  escalation_shown boolean not null default false,
  -- Links (R6.8). Foreign keys for shifts, handoffs and guidance come with those tables.
  task_entry_id uuid references public.task_entries (id) on delete set null,
  shift_id uuid,
  handoff_id uuid,
  guidance_request_id uuid,
  guidance_option_id uuid,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (circle_id, client_id),
  -- R6.2 and R14.3: only a one-tap bar save may have no description yet.
  constraint abc_observations_behavior_required_for_form
    check (source = 'bar' or behavior ~ '[^[:space:]]')
);
create index abc_observations_by_circle_time on public.abc_observations (circle_id, observed_at desc);
create index abc_observations_by_task_entry on public.abc_observations (task_entry_id);
create index abc_observations_by_handoff on public.abc_observations (handoff_id);

create table public.abc_observation_tags (
  abc_id uuid not null references public.abc_observations (id) on delete cascade,
  tag_key text not null references public.behavior_tags (key),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (abc_id, tag_key)
);
create index abc_observation_tags_by_tag on public.abc_observation_tags (circle_id, tag_key);

create table public.abc_cause_checks (
  id uuid primary key default gen_random_uuid(),
  observation_id uuid not null references public.abc_observations (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  area public.cause_check_area not null,
  -- From a fixed list in src/content (Nishita's items), or 'other'.
  item_key text not null check (item_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  note text check (length(note) <= 500),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (observation_id, area, item_key)
);

-- ---------------------------------------------------------------------------------------------
-- Behavior bar
-- ---------------------------------------------------------------------------------------------
create table public.circle_bar_buttons (
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  tag_key text not null references public.behavior_tags (key),
  sort_order integer not null,
  created_at timestamptz not null default now(),
  primary key (circle_id, tag_key)
);

-- Nishita's lookup rows (R14.15, OD-35): an intake situation suggests a bar tag. Empty until
-- she writes them (task 7.2).
create table public.bar_tag_hints (
  situation_key text not null check (situation_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  tag_key text not null references public.behavior_tags (key),
  reason_text text not null check (length(btrim(reason_text)) between 1 and 200),
  sort_order integer not null default 0,
  primary key (situation_key, tag_key)
);

-- Pattern noticed cards (R8.8 for support_pattern in P1; R14.16 for the bar kinds).
create table public.review_flags (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  kind public.review_flag_kind not null,
  task_definition_id uuid references public.task_definitions (id) on delete cascade,
  tag_key text references public.behavior_tags (key),
  window_days integer not null check (window_days between 1 and 365),
  threshold integer not null check (threshold >= 0),
  -- The entries behind the card, so it always shows what it is based on.
  evidence uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  dismissed_by uuid references auth.users (id),
  dismissed_at timestamptz,
  accepted_by uuid references auth.users (id),
  accepted_at timestamptz,
  constraint review_flags_target check (
    (kind = 'support_pattern' and task_definition_id is not null and tag_key is null)
    or (kind in ('bar_add', 'bar_hide') and tag_key is not null and task_definition_id is null)
  ),
  constraint review_flags_dismissed_pair check ((dismissed_by is null) = (dismissed_at is null)),
  constraint review_flags_accepted_pair check ((accepted_by is null) = (accepted_at is null)),
  constraint review_flags_one_decision check (dismissed_at is null or accepted_at is null)
);
-- One open card per circle, kind and tag (or task).
create unique index review_flags_one_open on public.review_flags
  (circle_id, kind, coalesce(tag_key, ''), coalesce(task_definition_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where dismissed_at is null and accepted_at is null;

-- ---------------------------------------------------------------------------------------------
-- Same-circle rules (lookups, so triggers)
-- ---------------------------------------------------------------------------------------------
create function public.observation_links_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'abc_observations' then
    if new.task_entry_id is not null and not exists (
      select 1 from public.task_entries e where e.id = new.task_entry_id and e.circle_id = new.circle_id
    ) then
      raise exception 'The observation and its task must be in the same care circle.'
        using errcode = '23514', hint = 'circle_mismatch';
    end if;
  elsif tg_table_name = 'abc_observation_tags' then
    if not exists (select 1 from public.abc_observations o where o.id = new.abc_id and o.circle_id = new.circle_id) then
      raise exception 'The tag and its observation must be in the same care circle.'
        using errcode = '23514', hint = 'circle_mismatch';
    end if;
  elsif tg_table_name = 'abc_cause_checks' then
    if not exists (select 1 from public.abc_observations o where o.id = new.observation_id and o.circle_id = new.circle_id) then
      raise exception 'The check and its observation must be in the same care circle.'
        using errcode = '23514', hint = 'circle_mismatch';
    end if;
  elsif tg_table_name = 'review_flags' then
    if new.task_definition_id is not null and not exists (
      select 1 from public.task_definitions d where d.id = new.task_definition_id and d.circle_id = new.circle_id
    ) then
      raise exception 'The card and its task must be in the same care circle.'
        using errcode = '23514', hint = 'circle_mismatch';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.observation_links_rules() from public, anon, authenticated;
create trigger abc_observations_links before insert or update of task_entry_id, circle_id on public.abc_observations
  for each row execute function public.observation_links_rules();
create trigger abc_observation_tags_links before insert or update on public.abc_observation_tags
  for each row execute function public.observation_links_rules();
create trigger abc_cause_checks_links before insert or update of observation_id, circle_id on public.abc_cause_checks
  for each row execute function public.observation_links_rules();
create trigger review_flags_links before insert or update of task_definition_id, circle_id on public.review_flags
  for each row execute function public.observation_links_rules();

-- ---------------------------------------------------------------------------------------------
-- Provenance and history (task 1.3, R6.11). History follows the read rule: owners and family
-- caregivers read observation history; helpers read none, because an older version of another
-- caregiver's record is not theirs to read.
-- ---------------------------------------------------------------------------------------------
create trigger abc_observations_set_provenance before insert or update on public.abc_observations
  for each row execute function public.set_provenance();
create trigger abc_observations_capture_version after update or delete on public.abc_observations
  for each row execute function public.capture_version();
create trigger abc_cause_checks_set_provenance before insert or update on public.abc_cause_checks
  for each row execute function public.set_provenance();
create trigger abc_cause_checks_capture_version after update or delete on public.abc_cause_checks
  for each row execute function public.capture_version();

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
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access: reads only; no direct writes for anyone (3.2 and the ABC form add writer functions).
-- ---------------------------------------------------------------------------------------------
revoke all on public.behavior_tags, public.abc_observations, public.abc_observation_tags,
  public.abc_cause_checks, public.circle_bar_buttons, public.bar_tag_hints, public.review_flags
  from anon, authenticated;
grant select on public.behavior_tags, public.abc_observations, public.abc_observation_tags,
  public.abc_cause_checks, public.circle_bar_buttons, public.bar_tag_hints, public.review_flags
  to authenticated;

alter table public.behavior_tags enable row level security;
alter table public.behavior_tags force row level security;
alter table public.abc_observations enable row level security;
alter table public.abc_observations force row level security;
alter table public.abc_observation_tags enable row level security;
alter table public.abc_observation_tags force row level security;
alter table public.abc_cause_checks enable row level security;
alter table public.abc_cause_checks force row level security;
alter table public.circle_bar_buttons enable row level security;
alter table public.circle_bar_buttons force row level security;
alter table public.bar_tag_hints enable row level security;
alter table public.bar_tag_hints force row level security;
alter table public.review_flags enable row level security;
alter table public.review_flags force row level security;

-- The tag list and the hint rows are the same for everyone, and hold no circle data.
create policy behavior_tags_select on public.behavior_tags for select to authenticated using (true);
create policy bar_tag_hints_select on public.bar_tag_hints for select to authenticated using (true);

create policy abc_observations_select on public.abc_observations for select to authenticated using (
  (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
  or (created_by = (select auth.uid()) and (select public.is_member(circle_id)))
);
create policy abc_observation_tags_select on public.abc_observation_tags for select to authenticated using (
  exists (select 1 from public.abc_observations o where o.id = abc_id)
);
create policy abc_cause_checks_select on public.abc_cause_checks for select to authenticated using (
  exists (select 1 from public.abc_observations o where o.id = observation_id)
);
create policy circle_bar_buttons_select on public.circle_bar_buttons for select to authenticated using (
  (select public.is_member(circle_id))
);
create policy review_flags_select on public.review_flags for select to authenticated using (
  (select public.has_role(circle_id, array['owner']::public.circle_role[]))
);
