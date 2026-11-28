-- Follow-ups from Suchith's reviews of the merged #55 (4.1) and #56 (5.1), 2026-11-27.
--
-- * record_guidance_request(): the disclaimer version must be the approved one (2026-11-25); a
--   response with a matched red flag must record that the urgent notice came first
--   (`output_snapshot.escalation_first`); a card response cites only that card's sources; a
--   missing snapshot or uncertainty line gets a clear hint instead of a raw error.
-- * Library: an approved card needs at least one option (except the "no approved match" card); an
--   approved source needs its review date; a web address must be https; more social and forum
--   hosts are refused. Nishita's approval stays the real control.
-- * Progress: "latest entry per task and day" breaks ties by id, so it never picks at random; the
--   helper summary also counts handoffs read.
--
-- Functions and the view are copied from their current definitions with only these changes.
-- Push order on the hosted project: after #59 (20261127031000) and #53 (20261127040000).


-- ---------------------------------------------------------------------------------------------
-- Library constraints
-- ---------------------------------------------------------------------------------------------
alter table public.knowledge_sources drop constraint knowledge_sources_not_forum;
alter table public.knowledge_sources add constraint knowledge_sources_not_forum check (
  url_or_citation !~* '(reddit\.com|alzconnected\.org|facebook\.com|quora\.com|twitter\.com|(^|[/.])x\.com|tiktok\.com|instagram\.com|youtube\.com|medium\.com|linkedin\.com|pinterest\.|substack\.com|healthunlocked\.com|tumblr\.com|discord\.(com|gg)|whatsapp\.com|telegram\.(org|me)|(^|[/.])forums?[./]|/forums?(/|$)|/community(/|$)|/groups?(/|$))'
);
-- A web address must be https; a printed citation is fine (review on #55). Anything that looks like
-- a link counts as one: "://", a leading "//", or a scheme such as "mailto:" or "javascript:"
-- (a word and a colon with no space after it; "Bathing: tips" stays a citation). Review on #61.
alter table public.knowledge_sources add constraint knowledge_sources_https check (
  not (url_or_citation ~ '://' or url_or_citation ~ '^\s*//' or url_or_citation ~* '^\s*[a-z][a-z0-9+.-]*:\S')
  or url_or_citation ~* '^https://'
);
alter table public.knowledge_sources drop constraint knowledge_sources_approved_complete;
alter table public.knowledge_sources add constraint knowledge_sources_approved_complete check (
  status <> 'approved' or (
    coalesce(btrim(reviewer), '') <> '' and approved_on is not null and published_or_reviewed_on is not null
    and coalesce(btrim(paraphrased_summary), '') <> '' and coalesce(btrim(applicability), '') <> ''
    and coalesce(btrim(limitations), '') <> '' and coalesce(btrim(terms_check_note), '') <> ''
  )
);

create or replace function public.library_links_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.scenario_cards c
    join public.scenario_card_options o on o.card_id = c.id
    join public.knowledge_sources s on s.id = o.source_id
    where c.status = 'approved' and s.status <> 'approved'
  ) then
    raise exception 'An approved card can only use approved sources.'
      using errcode = '23514', hint = 'card_source_not_approved';
  end if;
  -- An approved card offers at least one option; the "no approved match" card (general_safety)
  -- shows safety information only (review on #55).
  if exists (
    select 1 from public.scenario_cards c
    where c.status = 'approved' and c.scenario_key <> 'general_safety'
      and not exists (select 1 from public.scenario_card_options o where o.card_id = c.id)
  ) then
    raise exception 'An approved card needs at least one option.'
      using errcode = '23514', hint = 'card_without_options';
  end if;
  return null;
end;
$$;
-- Deleting an option is checked too, so removing the last option of an approved card is refused
-- (review on #61). The function checks the whole table, so it needs no NEW row.
drop trigger scenario_card_options_links on public.scenario_card_options;
create constraint trigger scenario_card_options_links after insert or update or delete on public.scenario_card_options
  deferrable initially deferred for each row execute function public.library_links_rules();

create or replace function public.record_guidance_request(
  p_circle_id uuid,
  p_input_mode public.guidance_input_mode,
  p_response_mode public.guidance_response_mode,
  p_output_snapshot jsonb,
  p_uncertainty_statement text,
  p_disclaimer_version text,
  p_question_text text default null,
  p_matched_card_id uuid default null,
  p_red_flag_rule_ids uuid[] default '{}',
  p_source_ids uuid[] default '{}',
  p_context_refs jsonb default '[]'::jsonb,
  p_latency_ms integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_consent boolean;
  v_helper boolean;
  v_refs jsonb := coalesce(p_context_refs, '[]'::jsonb);
  v_rules uuid[] := coalesce(p_red_flag_rule_ids, '{}');
  v_sources uuid[] := coalesce(p_source_ids, '{}');
  v_id uuid;
begin
  -- Caregivers in this circle ask for guidance (matrix: owner, family caregiver, helper).
  if v_user is null or not public.has_role(p_circle_id,
       array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[]) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  -- No AI in P0: the provider is not chosen (OI-6).
  if p_response_mode = 'ai' then
    raise exception 'AI guidance is not turned on.' using errcode = '22023', hint = 'ai_not_enabled';
  end if;
  -- The disclaimer shown must be the approved one (review on #55). Add a version here in the same
  -- pull request that changes `guidanceDisclaimer` in src/content/standard-texts.ts.
  if p_disclaimer_version is distinct from '2026-11-25' then
    raise exception 'Unknown disclaimer version.' using errcode = '22023', hint = 'disclaimer_unknown';
  end if;
  if p_output_snapshot is null or jsonb_typeof(p_output_snapshot) <> 'object'
     or coalesce(btrim(p_uncertainty_statement), '') = '' then
    raise exception 'A response records what was shown and its uncertainty line.'
      using errcode = '22023', hint = 'response_incomplete';
  end if;
  -- When a red-flag rule matched, the escalation notice was shown first (S-3, property K). The
  -- notice text is `escalationEmergency` and `escalationUrgent` in src/content/standard-texts.ts.
  if cardinality(coalesce(p_red_flag_rule_ids, '{}')) > 0
     and coalesce(p_output_snapshot ->> 'escalation_first', '') <> 'true' then
    raise exception 'A red flag matched, so the urgent notice must be shown first.'
      using errcode = '22023', hint = 'escalation_not_first';
  end if;
  if p_input_mode = 'free_text' and coalesce(btrim(p_question_text), '') = '' then
    raise exception 'Describe what is happening.' using errcode = '22023', hint = 'question_required';
  end if;
  -- Everything shown must come from the approved library (R7.5, P-2).
  if p_matched_card_id is not null and not exists (
       select 1 from public.scenario_cards where id = p_matched_card_id and status = 'approved') then
    raise exception 'Guidance can only come from approved cards.' using errcode = '22023', hint = 'card_not_approved';
  end if;
  if exists (select 1 from unnest(v_sources) x
             where not exists (select 1 from public.knowledge_sources s where s.id = x and s.status = 'approved')) then
    raise exception 'Guidance can only cite approved sources.' using errcode = '22023', hint = 'source_not_approved';
  end if;
  -- A card response cites only the sources of that card's options (review on #55).
  if p_matched_card_id is not null and exists (
       select 1 from unnest(v_sources) x
       where not exists (select 1 from public.scenario_card_options o where o.card_id = p_matched_card_id and o.source_id = x)) then
    raise exception 'The sources must belong to the card shown.' using errcode = '22023', hint = 'source_not_on_card';
  end if;
  if exists (select 1 from unnest(v_rules) x
             where not exists (select 1 from public.red_flag_rules r where r.id = x and r.status = 'approved')) then
    raise exception 'Unknown safety rule.' using errcode = '22023', hint = 'rule_not_approved';
  end if;
  -- Consent is read here, never taken from the caller (R2.6, R7.8).
  v_consent := coalesce((
    select c.purpose_personalized_guidance from public.consents c
    where c.circle_id = p_circle_id and c.revoked_at is null
    order by c.created_at desc limit 1), false);
  -- Context: only confirmed profile fields the owner marked for guidance, in this circle, that
  -- this person may see; none at all without consent (R7.8, design "Context used and consent").
  if jsonb_typeof(v_refs) <> 'array' then
    raise exception 'Context must be a list.' using errcode = '22023', hint = 'context_invalid';
  end if;
  if jsonb_array_length(v_refs) > 0 and not v_consent then
    raise exception 'Personal details are not used for guidance in this circle.'
      using errcode = '22023', hint = 'context_without_consent';
  end if;
  v_helper := public.has_role(p_circle_id, array['professional_helper']::public.circle_role[]);
  if exists (
    select 1 from jsonb_array_elements(v_refs) r
    where jsonb_typeof(r) <> 'object'
       or r ->> 'table' is distinct from 'profile_fields'
       or (r ->> 'id') !~ '^[0-9a-f-]{36}$'
       or not exists (
         select 1 from public.profile_fields f
         where f.id = (r ->> 'id')::uuid and f.circle_id = p_circle_id
           and f.review_status = 'confirmed' and f.usable_for_guidance
           and (not v_helper or f.helper_visible))
  ) then
    raise exception 'Context can only use confirmed profile details marked for guidance.'
      using errcode = '22023', hint = 'context_not_allowed';
  end if;
  insert into public.guidance_requests (
    circle_id, user_id, input_mode, question_text, matched_card_id, response_mode, red_flag_rule_ids,
    source_ids, context_refs, consent_in_effect, output_snapshot, uncertainty_statement,
    disclaimer_version, latency_ms
  ) values (
    p_circle_id, v_user, p_input_mode, nullif(btrim(p_question_text), ''), p_matched_card_id,
    p_response_mode, v_rules, v_sources, v_refs, v_consent, p_output_snapshot,
    btrim(p_uncertainty_statement), btrim(p_disclaimer_version), p_latency_ms
  ) returning id into v_id;
  -- Ids and counts only, never the question (P-4).
  perform public.write_audit(p_circle_id, 'guidance_requested', 'guidance_requests', v_id,
    jsonb_build_object('input_mode', p_input_mode, 'response_mode', p_response_mode,
                       'red_flags', cardinality(v_rules), 'sources', cardinality(v_sources),
                       'context', jsonb_array_length(v_refs), 'consent', v_consent));
  return v_id;
end;
$$;

create or replace view public.progress_task_support_v with (security_invoker = true) as
  select distinct on (e.task_definition_id, e.entry_date)
         e.circle_id, e.task_definition_id, d.name as task_name, d.is_medication_related,
         e.entry_date, e.support_level, e.id as task_entry_id, e.created_by as recorded_by,
         e.updated_at as recorded_at
    from public.task_entries e
    join public.task_definitions d on d.id = e.task_definition_id
   where e.status = 'completed' and e.support_level is not null
     and public.has_role(e.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
   order by e.task_definition_id, e.entry_date, e.updated_at desc, e.id desc;

create or replace function public.progress_summary_counts(p_circle_id uuid, p_from date, p_to date)
returns table (on_date date, measure text, entries integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member_or_no_circle');
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then
    raise exception 'Choose a period of up to 93 days.' using errcode = '22023', hint = 'period_invalid';
  end if;
  return query
  select x.on_date, x.measure, count(*)::integer
    from (
      select e.entry_date as on_date, 'tasks_' || e.status::text as measure
        from public.task_entries e
       where e.circle_id = p_circle_id
      union all
      select (o.observed_at at time zone c.time_zone)::date, 'comfort_observations'
        from public.abc_observations o join public.care_circles c on c.id = o.circle_id
       where o.circle_id = p_circle_id and (o.outcome = 'more_comfortable' or exists (
             select 1 from public.abc_observation_tags t
             join public.behavior_tags b on b.key = t.tag_key
             where t.abc_id = o.id and b.polarity in ('positive', 'neutral')))
      union all
      select (h.submitted_at at time zone c.time_zone)::date, 'handoffs_submitted'
        from public.handoffs h join public.care_circles c on c.id = h.circle_id
       where h.circle_id = p_circle_id and h.status = 'submitted'
      union all
      select (r.read_at at time zone c.time_zone)::date, 'handoffs_read'
        from public.handoff_reads r join public.care_circles c on c.id = r.circle_id
       where r.circle_id = p_circle_id
      union all
      select (i.closed_at at time zone c.time_zone)::date, 'carried_over_closed'
        from public.carried_over_items i join public.care_circles c on c.id = i.circle_id
       where i.circle_id = p_circle_id and i.state in ('completed', 'closed')
    ) x
   where x.on_date between p_from and p_to
   group by x.on_date, x.measure
   order by x.on_date, x.measure;
end;
$$;
