-- Task 3.2: the behavior bar functions and the ABC form writer (R14.1 to R14.3, R14.11, R14.14 to
-- R14.16, R6.1 to R6.10; design "Observations", "circle_bar_buttons", "bar_tag_hints", "Live
-- updates"; Suchith's reviews of #46).
--
-- * bar_rules(): the numbers in one place. At most 8 buttons and at least 3 positive ones
--   (R14.1, R14.15, R14.18 and Nishita's persona bar; the spec said 2 in places until #59, so
--   this is the one line to change if she decides otherwise). Add card at 4 logs in 7 days, hide card after 30 days without a
--   log, a dismissed card stays away for 14 days (R14.16, OD-35: proposals Nishita may change).
-- * quick_log_observation(): one tap from the bar saves an observation before the "right now"
--   screen opens (R14.3). Concern tags are "to finish"; positive tags are a Good moment, with an
--   optional "What helped?" note and no safety step (R14.11).
-- * save_abc_observation(): the ABC form and "Save for later" (R6.1, R6.2, R14.9). Creates or
--   edits one observation with its tags and "Things I checked". Tags change only here, and every
--   change bumps the observation's version: `tag_keys` keeps a copy of the tag list on the row,
--   so the edit history shows each tag change (the tag table has no history; review on #46).
-- * escalation_shown is decided on the server: it becomes true when the caregiver answers yes
--   to "Is anyone in danger?" and never goes back to false. 4.3 adds the red-flag rules to it.
-- * save_bar_buttons(): owner only, the limits above, one `bar_buttons_saved` audit entry (the
--   audit entry is the record of who changed the bar; the table has only created_at). A deferred
--   constraint trigger repeats the limits as a backstop.
-- * Every new circle starts with the default bar (`behavior_tags.on_default_bar`); existing
--   circles with no bar get it too.
-- * suggest_bar_tags(): the intake's bar step (R14.15). Only the situations the owner checked
--   and Nishita's lookup rows; it predicts nothing from the profile or condition, keeps the
--   positive minimum, and saves nothing. The intake tables come in 2.4, so the screen passes the
--   checked situation keys for now.
-- * evaluate_bar_flags() and decide_bar_flag(): the "Pattern noticed" cards (R14.16). Nothing on
--   the bar changes until the owner accepts a card, and accepting goes through the same limits and
--   audit as save_bar_buttons(). Hiding a button deletes no observation.
-- * bar_tag_hints: Nishita's 9 approved rows from 7.2 (#57, 2026-11-27). The tenth row ("Upset by
--   new people") waits for her OK.
--
-- Push to the hosted project after #56 (20261127020000).

-- ---------------------------------------------------------------------------------------------
-- The numbers
-- ---------------------------------------------------------------------------------------------
create function public.bar_rules()
returns table (max_buttons integer, min_positive integer, add_count integer, add_days integer,
               hide_days integer, snooze_days integer)
language sql
immutable
set search_path = ''
as $$ select 8, 3, 4, 7, 30, 14 $$;
grant execute on function public.bar_rules() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Observation rules that functions alone cannot guarantee
-- ---------------------------------------------------------------------------------------------
alter table public.abc_observations add column tag_keys text[] not null default '{}';

-- An observation stays in its circle, and once the urgent notice was shown it stays recorded.
create function public.abc_observations_fixed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.circle_id is distinct from old.circle_id then
    raise exception 'An observation stays in its care circle.' using errcode = '23514', hint = 'circle_fixed';
  end if;
  if old.escalation_shown and not new.escalation_shown then
    raise exception 'The urgent notice was shown for this record, and that stays recorded.'
      using errcode = '23514', hint = 'escalation_kept';
  end if;
  return new;
end;
$$;
revoke all on function public.abc_observations_fixed() from public, anon, authenticated;
create trigger abc_observations_fixed before update on public.abc_observations
  for each row execute function public.abc_observations_fixed();

-- A card's evidence points only at observations in the same circle (review on #46).
create function public.review_flags_evidence_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(new.evidence) x
             where not exists (select 1 from public.abc_observations o where o.id = x and o.circle_id = new.circle_id)) then
    raise exception 'A card can only point at observations in its care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.review_flags_evidence_rules() from public, anon, authenticated;
create trigger review_flags_evidence before insert or update of evidence, circle_id on public.review_flags
  for each row execute function public.review_flags_evidence_rules();

-- ---------------------------------------------------------------------------------------------
-- The bar: limits, the backstop, the default set
-- ---------------------------------------------------------------------------------------------
-- Checks a proposed bar against the limits. Raises with a clear hint, or returns nothing.
create function public.check_bar(p_tag_keys text[])
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  r record;
  v_n integer := cardinality(coalesce(p_tag_keys, '{}'));
begin
  select * into r from public.bar_rules();
  if v_n <> (select count(distinct x) from unnest(coalesce(p_tag_keys, '{}')) x) then
    raise exception 'Choose each button once.' using errcode = '22023', hint = 'bar_repeated_tag';
  end if;
  if exists (select 1 from unnest(coalesce(p_tag_keys, '{}')) x
             where not exists (select 1 from public.behavior_tags b where b.key = x)) then
    raise exception 'That button is not on the list.' using errcode = '22023', hint = 'bar_unknown_tag';
  end if;
  if v_n > r.max_buttons then
    raise exception 'The bar holds up to % buttons.', r.max_buttons using errcode = '22023', hint = 'bar_too_many';
  end if;
  if (select count(*) from unnest(coalesce(p_tag_keys, '{}')) x
        join public.behavior_tags b on b.key = x where b.polarity = 'positive') < r.min_positive then
    raise exception 'Keep at least % buttons for good moments.', r.min_positive
      using errcode = '22023', hint = 'bar_needs_positive';
  end if;
end;
$$;
revoke all on function public.check_bar(text[]) from public, anon, authenticated;

-- Backstop (design): whatever writes the table, a circle ends each transaction with no bar or a
-- bar inside the limits.
create function public.circle_bar_buttons_backstop()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle uuid := coalesce(new.circle_id, old.circle_id);
  v_tags text[];
begin
  select coalesce(array_agg(tag_key), '{}') into v_tags from public.circle_bar_buttons where circle_id = v_circle;
  if cardinality(v_tags) > 0 then
    perform public.check_bar(v_tags);
  end if;
  return null;
end;
$$;
revoke all on function public.circle_bar_buttons_backstop() from public, anon, authenticated;
create constraint trigger circle_bar_buttons_backstop after insert or update or delete on public.circle_bar_buttons
  deferrable initially deferred for each row execute function public.circle_bar_buttons_backstop();

-- Every new circle starts with the default bar (review on #46).
create function public.fill_default_bar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.circle_bar_buttons (circle_id, tag_key, sort_order)
  select new.id, b.key, row_number() over (order by b.sort_order)
    from public.behavior_tags b where b.on_default_bar;
  return null;
end;
$$;
revoke all on function public.fill_default_bar() from public, anon, authenticated;
create trigger care_circles_default_bar after insert on public.care_circles
  for each row execute function public.fill_default_bar();

insert into public.circle_bar_buttons (circle_id, tag_key, sort_order)
select c.id, b.key, row_number() over (partition by c.id order by b.sort_order)
  from public.care_circles c cross join public.behavior_tags b
 where b.on_default_bar
   and not exists (select 1 from public.circle_bar_buttons x where x.circle_id = c.id);

-- Writes a bar that passed the limits. Buttons that stay keep their created_at, so "not logged in
-- 30 days" counts from when a button was added. Internal: called by the two owner functions.
create function public.apply_bar(p_circle_id uuid, p_tag_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_bar(p_tag_keys);
  delete from public.circle_bar_buttons where circle_id = p_circle_id and not (tag_key = any (p_tag_keys));
  insert into public.circle_bar_buttons (circle_id, tag_key, sort_order)
  select p_circle_id, x.tag, x.ord from unnest(p_tag_keys) with ordinality as x(tag, ord)
  on conflict (circle_id, tag_key) do update set sort_order = excluded.sort_order;
end;
$$;
revoke all on function public.apply_bar(uuid, text[]) from public, anon, authenticated;

create function public.save_bar_buttons(p_circle_id uuid, p_tag_keys text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before text[];
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_circle');
  end if;
  select coalesce(array_agg(tag_key order by sort_order), '{}') into v_before
    from public.circle_bar_buttons where circle_id = p_circle_id;
  perform public.apply_bar(p_circle_id, coalesce(p_tag_keys, '{}'));
  -- Tag keys are fixed codes, not free text, so they can go in the entry (P-4). Saving the same
  -- buttons in the same order changes nothing and writes no entry (review on #59).
  if v_before is distinct from coalesce(p_tag_keys, '{}') then
    perform public.write_audit(p_circle_id, 'bar_buttons_saved', 'care_circles', p_circle_id,
      jsonb_build_object('tags', to_jsonb(p_tag_keys), 'before', to_jsonb(v_before), 'via', 'settings'));
  end if;
  return jsonb_build_object('tags', to_jsonb(coalesce(p_tag_keys, '{}')),
                            'changed', v_before is distinct from coalesce(p_tag_keys, '{}'));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- The intake's bar step (R14.15)
-- ---------------------------------------------------------------------------------------------
insert into public.bar_tag_hints (situation_key, tag_key, reason_text, sort_order) values
  ('asks_same_question', 'repeated_questions', 'Suggested because you told us the same questions come up again and again', 10),
  ('bath_time_hard', 'distress_during_hygiene', 'Suggested because you told us bath time is hard', 20),
  ('restless_late_day', 'sleep_or_late_day_changes', 'Suggested because you told us late afternoons and evenings are hard', 30),
  ('wants_to_go_out', 'wandering_or_exit_seeking', 'Suggested because you told us they want to go out at risky times', 40),
  ('hard_to_hear', 'communication_frustration', 'Suggested because you told us it is hard to hear each other', 50),
  ('trouble_sleeping', 'sleep_or_late_day_changes', 'Suggested because you told us sleep is hard', 60),
  ('meals_hard', 'changes_around_meals_or_activities', 'Suggested because you told us meals can be hard', 70),
  ('medication_hard', 'medication_declined', 'Suggested because you told us medication time can be hard', 80),
  ('dressing_hard', 'distress_during_hygiene', 'Suggested because you told us getting dressed is hard', 90);

-- Returns the suggested bar without saving it: the matched concern tags with their reasons
-- (shown as a Suggestion), the default positive tags, then default concern tags to fill the bar.
create function public.suggest_bar_tags(p_circle_id uuid, p_situation_keys text[])
returns table (tag_key text, polarity public.tag_polarity, reasons text[], basis text, sort_order integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  r record;
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_circle');
  end if;
  if exists (select 1 from unnest(coalesce(p_situation_keys, '{}')) x
             where not exists (select 1 from public.bar_tag_hints h where h.situation_key = x)) then
    raise exception 'Unknown situation.' using errcode = '22023', hint = 'situation_unknown';
  end if;
  select * into r from public.bar_rules();
  return query
  with matched as (
    select h.tag_key, array_agg(h.reason_text order by h.sort_order) as reasons, min(h.sort_order) as ord
      from public.bar_tag_hints h
      join public.behavior_tags b on b.key = h.tag_key and b.polarity <> 'positive'
     where h.situation_key = any (coalesce(p_situation_keys, '{}'))
     group by h.tag_key
     order by min(h.sort_order)
     limit r.max_buttons - r.min_positive
  ), positives as (
    select b.key as tag_key, b.sort_order from public.behavior_tags b
     where b.polarity = 'positive' and b.on_default_bar order by b.sort_order limit r.min_positive
  ), fill as (
    select b.key as tag_key, b.sort_order from public.behavior_tags b
     where b.polarity <> 'positive' and b.on_default_bar
       and b.key not in (select m.tag_key from matched m)
     order by b.sort_order
     limit greatest(0, r.max_buttons - r.min_positive - (select count(*) from matched))
  ), all_rows as (
    select m.tag_key, m.reasons, 'situation'::text as basis, 1 as grp, m.ord as ord from matched m
    union all select f.tag_key, '{}'::text[], 'default', 2, f.sort_order from fill f
    union all select p.tag_key, '{}'::text[], 'default', 3, p.sort_order from positives p
  )
  select a.tag_key, b.polarity, a.reasons, a.basis, (row_number() over (order by a.grp, a.ord))::integer
    from all_rows a join public.behavior_tags b on b.key = a.tag_key
   order by 5;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Observations: the one-tap save and the ABC form
-- ---------------------------------------------------------------------------------------------
create function public.quick_log_observation(
  p_circle_id uuid,
  p_client_id uuid,
  p_tag_key text,
  p_shift_id uuid default null,
  p_task_entry_id uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_polarity public.tag_polarity;
  v_o public.abc_observations%rowtype;
begin
  if v_user is null or p_client_id is null or not public.has_role(p_circle_id,
       array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[]) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- A retry with the same client_id returns the same record, only to its author (E-4).
  select * into v_o from public.abc_observations where circle_id = p_circle_id and client_id = p_client_id;
  if v_o.id is not null then
    if v_o.created_by <> v_user then
      perform public.access_denied('not_member_or_no_observation');
    end if;
    return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'needs_finishing', v_o.needs_finishing,
                              'escalation_shown', v_o.escalation_shown);
  end if;
  -- Only buttons on this circle's bar.
  select b.polarity into v_polarity from public.circle_bar_buttons c
    join public.behavior_tags b on b.key = c.tag_key
   where c.circle_id = p_circle_id and c.tag_key = p_tag_key;
  if v_polarity is null then
    raise exception 'That button is not on this bar.' using errcode = '22023', hint = 'tag_not_on_bar';
  end if;
  if p_note is not null and (v_polarity <> 'positive' or length(p_note) > 500) then
    raise exception 'A note here is only for a good moment, up to 500 characters.'
      using errcode = '22023', hint = 'note_not_allowed';
  end if;
  insert into public.abc_observations (circle_id, client_id, source, needs_finishing, consequence,
    shift_id, task_entry_id, tag_keys, source_type)
  values (p_circle_id, p_client_id, 'bar', v_polarity <> 'positive', nullif(btrim(p_note), ''),
    p_shift_id, p_task_entry_id, array[p_tag_key], 'caregiver')
  returning * into v_o;
  insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values (v_o.id, p_tag_key, p_circle_id);
  return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'needs_finishing', v_o.needs_finishing,
                            'escalation_shown', v_o.escalation_shown);
end;
$$;

-- p_cause_checks: [{"area": "surroundings", "item_key": "too_noisy", "note": "TV on"}].
create function public.save_abc_observation(
  p_circle_id uuid,
  p_client_id uuid,
  p_expected_version integer,
  p_behavior text,
  p_tag_keys text[] default '{}',
  p_antecedent text default null,
  p_consequence text default null,
  p_outcome public.abc_outcome default null,
  p_observed_at timestamptz default null,
  p_cause_checks jsonb default '[]'::jsonb,
  p_shift_id uuid default null,
  p_task_entry_id uuid default null,
  p_safety_answer_yes boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_o public.abc_observations%rowtype;
  v_tags text[] := coalesce((select array_agg(distinct x order by x) from unnest(coalesce(p_tag_keys, '{}')) x), '{}');
  v_checks jsonb := coalesce(p_cause_checks, '[]'::jsonb);
  v_family boolean;
begin
  if v_user is null or p_client_id is null or not public.has_role(p_circle_id,
       array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[]) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  if exists (select 1 from unnest(v_tags) x where not exists (select 1 from public.behavior_tags b where b.key = x)) then
    raise exception 'That tag is not on the list.' using errcode = '22023', hint = 'tag_unknown';
  end if;
  -- The case keeps jsonb_array_elements away from a value that is not an array (SQL does not
  -- promise to check the left side of an "or" first).
  if (case when jsonb_typeof(v_checks) <> 'array' then true
          else exists (
            select 1 from jsonb_array_elements(v_checks) c
             where jsonb_typeof(c) <> 'object'
                or c ->> 'area' is null
                or c ->> 'area' not in ('body', 'needs', 'surroundings', 'approach')
                or coalesce(c ->> 'item_key', '') !~ '^[a-z][a-z0-9_]{1,40}$'
                or length(coalesce(c ->> 'note', '')) > 500)
     end) then
    raise exception 'Check the list of things you checked.' using errcode = '22023', hint = 'cause_checks_invalid';
  end if;
  if p_observed_at is not null and p_observed_at > now() + interval '5 minutes' then
    raise exception 'The time cannot be in the future.' using errcode = '22023', hint = 'observed_in_future';
  end if;
  v_family := public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]);
  select * into v_o from public.abc_observations where circle_id = p_circle_id and client_id = p_client_id for update;
  if v_o.id is null then
    if p_expected_version is not null then
      perform public.access_denied('not_member_or_no_observation');
    end if;
    -- R6.2: "What happened" is the one required field of the form.
    if coalesce(btrim(p_behavior), '') = '' then
      raise exception 'Describe what you saw or heard.' using errcode = '22023', hint = 'behavior_required';
    end if;
    insert into public.abc_observations (circle_id, client_id, observed_at, source, antecedent, behavior,
      consequence, outcome, shift_id, task_entry_id, escalation_shown, tag_keys, source_type)
    values (p_circle_id, p_client_id, coalesce(p_observed_at, now()), 'form', nullif(btrim(p_antecedent), ''),
      coalesce(btrim(p_behavior), ''), nullif(btrim(p_consequence), ''), p_outcome, p_shift_id, p_task_entry_id,
      coalesce(p_safety_answer_yes, false), v_tags, 'caregiver')
    returning * into v_o;
  else
    -- Owners and family caregivers edit any observation; a helper only their own (matrix 1.6).
    if not (v_family or v_o.created_by = v_user) then
      perform public.access_denied('not_member_or_no_observation');
    end if;
    -- A retry without a version changes nothing (E-4), and returns only to the author.
    if p_expected_version is null then
      if v_o.created_by <> v_user then
        perform public.access_denied('not_member_or_no_observation');
      end if;
      return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'needs_finishing', v_o.needs_finishing,
                                'escalation_shown', v_o.escalation_shown);
    end if;
    perform public.check_version(p_expected_version, v_o.version);
    -- A form record needs "What happened" (R6.2). A bar record finishes once it has a description;
    -- without one it stays "to finish" ("Save for later", R14.4, R14.9, R14.10).
    if v_o.source = 'form' and coalesce(btrim(p_behavior), '') = '' then
      raise exception 'Describe what you saw or heard.' using errcode = '22023', hint = 'behavior_required';
    end if;
    update public.abc_observations set
      observed_at = coalesce(p_observed_at, v_o.observed_at),
      antecedent = nullif(btrim(p_antecedent), ''),
      behavior = coalesce(btrim(p_behavior), ''),
      -- "What helped?" stays when the form leaves it out (null); an empty string clears it.
      consequence = case when p_consequence is null then v_o.consequence
                         else nullif(btrim(p_consequence), '') end,
      outcome = p_outcome,
      shift_id = p_shift_id,
      task_entry_id = p_task_entry_id,
      -- With no description, a record is "to finish" unless every tag on it is positive: a good
      -- moment saved from the bar has no description on purpose and is never unfinished work
      -- (review on #59). A record with no tags and no description is still "to finish".
      needs_finishing = coalesce(btrim(p_behavior), '') = ''
        and (cardinality(v_tags) = 0 or exists (
              select 1 from unnest(v_tags) x join public.behavior_tags b on b.key = x
               where b.polarity <> 'positive')),
      source = case when coalesce(btrim(p_behavior), '') <> '' then 'form'::public.abc_source else v_o.source end,
      escalation_shown = v_o.escalation_shown or coalesce(p_safety_answer_yes, false),
      tag_keys = v_tags,
      version = v_o.version
    where id = v_o.id
    returning * into v_o;
  end if;
  -- The tag rows follow the copy on the observation.
  delete from public.abc_observation_tags where abc_id = v_o.id and not (tag_key = any (v_tags));
  insert into public.abc_observation_tags (abc_id, tag_key, circle_id)
  select v_o.id, x, p_circle_id from unnest(v_tags) x
  on conflict do nothing;
  -- "Things I checked": the saved set is the list sent (each check keeps its own history).
  delete from public.abc_cause_checks k
   where k.observation_id = v_o.id
     and not exists (select 1 from jsonb_array_elements(v_checks) c
                     where c ->> 'area' = k.area::text and c ->> 'item_key' = k.item_key);
  insert into public.abc_cause_checks (observation_id, circle_id, area, item_key, note, source_type)
  select v_o.id, p_circle_id, (c ->> 'area')::public.cause_check_area, c ->> 'item_key',
         nullif(btrim(c ->> 'note'), ''), 'caregiver'
    from jsonb_array_elements(v_checks) c
  on conflict (observation_id, area, item_key) do update set note = excluded.note
    where public.abc_cause_checks.note is distinct from excluded.note;
  return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'needs_finishing', v_o.needs_finishing,
                            'escalation_shown', v_o.escalation_shown);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- "Pattern noticed" cards for the bar (R14.16)
-- ---------------------------------------------------------------------------------------------
-- Runs when the owner opens Today. Creates a card only when the rule holds, at most one open card
-- per tag, and not within the snooze after a dismissal. Returns the open bar cards.
create function public.evaluate_bar_flags(p_circle_id uuid)
returns setof public.review_flags
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  if (select auth.uid()) is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_circle');
  end if;
  select * into r from public.bar_rules();
  -- Add: a tag not on the bar logged at least add_count times in add_days. The card appears even
  -- when the bar is full (R14.16; the default bar already has 8 buttons): accepting it then says
  -- "The bar is full" and the owner swaps a button in settings. "on conflict do nothing": two
  -- owner tabs opening Today at once both try to insert, and the one-open-card index keeps one.
  insert into public.review_flags (circle_id, kind, tag_key, window_days, threshold, evidence)
  select p_circle_id, 'bar_add', t.tag_key, r.add_days, r.add_count, array_agg(o.id order by o.observed_at)
    from public.abc_observation_tags t
    join public.abc_observations o on o.id = t.abc_id
   where t.circle_id = p_circle_id
     and o.observed_at >= now() - make_interval(days => r.add_days)
     and not exists (select 1 from public.circle_bar_buttons c where c.circle_id = p_circle_id and c.tag_key = t.tag_key)
     and not exists (select 1 from public.review_flags f
                     where f.circle_id = p_circle_id and f.kind = 'bar_add' and f.tag_key = t.tag_key
                       and ((f.dismissed_at is null and f.accepted_at is null)
                            or f.dismissed_at >= now() - make_interval(days => r.snooze_days)))
   group by t.tag_key
  having count(*) >= r.add_count
  on conflict do nothing;
  -- Hide: a button on the bar for at least hide_days with no log in hide_days. A positive button is
  -- not offered for hiding when the bar has only the minimum of positive buttons.
  insert into public.review_flags (circle_id, kind, tag_key, window_days, threshold, evidence)
  select p_circle_id, 'bar_hide', c.tag_key, r.hide_days, 0, '{}'
    from public.circle_bar_buttons c
    join public.behavior_tags b on b.key = c.tag_key
   where c.circle_id = p_circle_id
     and c.created_at <= now() - make_interval(days => r.hide_days)
     and not exists (select 1 from public.abc_observation_tags t
                     join public.abc_observations o on o.id = t.abc_id
                     where t.circle_id = p_circle_id and t.tag_key = c.tag_key
                       and o.observed_at >= now() - make_interval(days => r.hide_days))
     and (b.polarity <> 'positive' or (
           select count(*) from public.circle_bar_buttons c2 join public.behavior_tags b2 on b2.key = c2.tag_key
            where c2.circle_id = p_circle_id and b2.polarity = 'positive') > r.min_positive)
     and not exists (select 1 from public.review_flags f
                     where f.circle_id = p_circle_id and f.kind = 'bar_hide' and f.tag_key = c.tag_key
                       and ((f.dismissed_at is null and f.accepted_at is null)
                            or f.dismissed_at >= now() - make_interval(days => r.snooze_days)))
  on conflict do nothing;
  return query
  select * from public.review_flags f
   where f.circle_id = p_circle_id and f.kind in ('bar_add', 'bar_hide')
     and f.dismissed_at is null and f.accepted_at is null
   order by f.created_at;
end;
$$;

-- The owner accepts or dismisses a card. Accepting changes the bar through the same limits, with a
-- bar_buttons_saved entry; every decision writes a bar_flag_decided entry.
create function public.decide_bar_flag(p_flag_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.review_flags%rowtype;
  v_before text[];
  v_after text[];
  v_done boolean := false;
begin
  select * into v_f from public.review_flags where id = p_flag_id and kind in ('bar_add', 'bar_hide') for update;
  if (select auth.uid()) is null or v_f.id is null
     or not public.has_role(v_f.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_card');
  end if;
  if p_decision not in ('accept', 'dismiss') then
    raise exception 'Choose add, hide or not now.' using errcode = '22023', hint = 'decision_invalid';
  end if;
  if v_f.dismissed_at is not null or v_f.accepted_at is not null then
    raise exception 'This card was already decided.' using errcode = '22023', hint = 'card_decided';
  end if;
  if p_decision = 'accept' then
    select coalesce(array_agg(tag_key order by sort_order), '{}') into v_before
      from public.circle_bar_buttons where circle_id = v_f.circle_id;
    -- The owner may already have made this change in settings while the card was open. Then
    -- accepting changes nothing on the bar and writes no bar_buttons_saved entry (review on #59).
    v_done := (v_f.kind = 'bar_add' and v_f.tag_key = any (v_before))
           or (v_f.kind = 'bar_hide' and not (v_f.tag_key = any (v_before)));
    if not v_done then
      v_after := case when v_f.kind = 'bar_add' then v_before || v_f.tag_key
                      else array_remove(v_before, v_f.tag_key) end;
      if v_f.kind = 'bar_add' and cardinality(v_after) > (select max_buttons from public.bar_rules()) then
        raise exception 'The bar is full. Remove a button in settings first.' using errcode = '22023', hint = 'bar_full';
      end if;
      perform public.apply_bar(v_f.circle_id, v_after);
      perform public.write_audit(v_f.circle_id, 'bar_buttons_saved', 'care_circles', v_f.circle_id,
        jsonb_build_object('tags', to_jsonb(v_after), 'before', to_jsonb(v_before), 'via', 'card', 'card_id', v_f.id));
    end if;
    update public.review_flags set accepted_by = (select auth.uid()), accepted_at = now() where id = v_f.id;
  else
    update public.review_flags set dismissed_by = (select auth.uid()), dismissed_at = now() where id = v_f.id;
  end if;
  perform public.write_audit(v_f.circle_id, 'bar_flag_decided', 'review_flags', v_f.id,
    jsonb_build_object('kind', v_f.kind, 'tag', v_f.tag_key, 'decision', p_decision, 'already_done', v_done));
  return jsonb_build_object('id', v_f.id, 'decision', p_decision, 'already_done', v_done);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Access: signed-in people only; each function checks the role inside.
-- ---------------------------------------------------------------------------------------------
revoke all on function public.save_bar_buttons(uuid, text[]) from public, anon;
revoke all on function public.suggest_bar_tags(uuid, text[]) from public, anon;
revoke all on function public.quick_log_observation(uuid, uuid, text, uuid, uuid, text) from public, anon;
revoke all on function public.save_abc_observation(uuid, uuid, integer, text, text[], text, text,
  public.abc_outcome, timestamptz, jsonb, uuid, uuid, boolean) from public, anon;
revoke all on function public.evaluate_bar_flags(uuid) from public, anon;
revoke all on function public.decide_bar_flag(uuid, text) from public, anon;
grant execute on function public.save_bar_buttons(uuid, text[]) to authenticated;
grant execute on function public.suggest_bar_tags(uuid, text[]) to authenticated;
grant execute on function public.quick_log_observation(uuid, uuid, text, uuid, uuid, text) to authenticated;
grant execute on function public.save_abc_observation(uuid, uuid, integer, text, text[], text, text,
  public.abc_outcome, timestamptz, jsonb, uuid, uuid, boolean) to authenticated;
grant execute on function public.evaluate_bar_flags(uuid) to authenticated;
grant execute on function public.decide_bar_flag(uuid, text) to authenticated;
revoke all on function public.bar_rules() from public, anon;
grant execute on function public.bar_rules() to authenticated;
