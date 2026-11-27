-- Task 4.1: the knowledge library and guidance tables (R7.3, R7.5, R7.12, R7.14, P-2, OD-9).
--
-- * knowledge_sources, scenario_cards, scenario_card_options, red_flag_rules: global, not per
--   circle. Signed-in people read only `approved` rows. No app role can write them: content comes
--   from content/library/*.json through the import script (4.2), with the service role, and
--   Nishita approves each entry (OD-9).
-- * A source never comes from a forum or other user-generated content (product safety): a CHECK
--   refuses known forum and social hosts.
-- * A card can be approved only when every option's source is approved, and a source cannot leave
--   `approved` while an approved card depends on it (deferred, so both can change in one
--   transaction).
-- * guidance_requests: one provenance row per guidance response (R7.12, property H). Written only
--   by record_guidance_request(), which checks the caller, reads the circle's consent itself,
--   checks every id it is given, and writes one `guidance_requested` audit entry (ids and counts
--   only, never the question text, P-4).
-- * No AI in P0: response_mode `ai` is refused until the team chooses a provider (OI-6).
--
-- Push to the hosted project after #54 (20261126233000) and #53 (20261126235000).

create type public.library_status as enum ('draft', 'approved', 'retired');
create type public.scenario_key as enum ('outing_conflict', 'declined_task', 'general_safety');
create type public.red_flag_kind as enum ('keyword', 'record', 'answer');
create type public.guidance_input_mode as enum ('free_text', 'scenario_card');
create type public.guidance_response_mode as enum ('card', 'ai', 'fallback_card', 'no_match');

-- ---------------------------------------------------------------------------------------------
-- The library
-- ---------------------------------------------------------------------------------------------
create table public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null check (length(btrim(title)) between 1 and 300),
  publisher text not null check (length(btrim(publisher)) between 1 and 200),
  url_or_citation text not null check (length(btrim(url_or_citation)) between 1 and 1000),
  published_or_reviewed_on date,
  -- In our own words, never copied publisher text (HC-9).
  paraphrased_summary text check (paraphrased_summary is null or length(paraphrased_summary) <= 4000),
  applicability text check (applicability is null or length(applicability) <= 2000),
  limitations text check (limitations is null or length(limitations) <= 2000),
  terms_check_note text check (terms_check_note is null or length(terms_check_note) <= 1000),
  reviewer text,
  approved_on date,
  status public.library_status not null default 'draft',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Approved entries carry everything a caregiver and a reviewer need (R7.3, HC-9).
  constraint knowledge_sources_approved_complete check (
    status <> 'approved' or (
      coalesce(btrim(reviewer), '') <> '' and approved_on is not null
      and coalesce(btrim(paraphrased_summary), '') <> '' and coalesce(btrim(applicability), '') <> ''
      and coalesce(btrim(limitations), '') <> '' and coalesce(btrim(terms_check_note), '') <> ''
    )
  ),
  -- Never a forum or other user-generated content (product safety, "Never" list).
  constraint knowledge_sources_not_forum check (
    url_or_citation !~* '(reddit\.com|alzconnected\.org|facebook\.com|quora\.com|twitter\.com|(^|[/.])x\.com|tiktok\.com|instagram\.com|youtube\.com|medium\.com|(^|[/.])forums?[./]|/forums?(/|$)|/community(/|$))'
  )
);

create table public.scenario_cards (
  id uuid primary key default gen_random_uuid(),
  scenario_key public.scenario_key not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  title text not null check (length(btrim(title)) between 1 and 200),
  plain_explanation text check (plain_explanation is null or length(plain_explanation) <= 2000),
  uncertainty_statement text check (uncertainty_statement is null or length(uncertainty_statement) <= 1000),
  seek_help_text text check (seek_help_text is null or length(seek_help_text) <= 1000),
  -- Groups of keywords: the card matches when every word of any one group is present (4.3).
  match_keywords jsonb not null default '[]'::jsonb check (jsonb_typeof(match_keywords) = 'array'),
  priority integer not null default 0,
  status public.library_status not null default 'draft',
  reviewer text,
  approved_on date,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Approved cards always say how sure we are and when to get help (S-7, R7.2).
  constraint scenario_cards_approved_complete check (
    status <> 'approved' or (
      coalesce(btrim(reviewer), '') <> '' and approved_on is not null
      and coalesce(btrim(plain_explanation), '') <> ''
      and coalesce(btrim(uncertainty_statement), '') <> '' and coalesce(btrim(seek_help_text), '') <> ''
    )
  )
);

create table public.scenario_card_options (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.scenario_cards (id) on delete cascade,
  -- At most three options per card (R7.2).
  position smallint not null check (position between 1 and 3),
  option_text text not null check (length(btrim(option_text)) between 1 and 600),
  -- Every option has a source (R7.5).
  source_id uuid not null references public.knowledge_sources (id),
  -- Placeholders such as {preferred_name}, used only when consent allows (R7.8).
  preference_template text check (preference_template is null or length(preference_template) <= 600),
  unique (card_id, position)
);
create index scenario_card_options_by_source on public.scenario_card_options (source_id);

create table public.red_flag_rules (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  category text not null check (length(btrim(category)) between 1 and 120),
  kind public.red_flag_kind not null,
  pattern_or_params jsonb not null check (jsonb_typeof(pattern_or_params) = 'object'),
  status public.library_status not null default 'draft',
  -- Nishita approves every rule (OI-1).
  approved_by text,
  approved_on date,
  created_at timestamptz not null default now(),
  constraint red_flag_rules_approved_complete check (
    status <> 'approved' or (coalesce(btrim(approved_by), '') <> '' and approved_on is not null)
  )
);

-- A card is approved only with approved sources, and an approved card keeps its sources approved.
-- Deferred to the end of the transaction, so the import can move a card and its source together.
create function public.library_links_rules()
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
  return null;
end;
$$;
revoke all on function public.library_links_rules() from public, anon, authenticated;
create constraint trigger knowledge_sources_links after update of status on public.knowledge_sources
  deferrable initially deferred for each row execute function public.library_links_rules();
create constraint trigger scenario_cards_links after insert or update of status on public.scenario_cards
  deferrable initially deferred for each row execute function public.library_links_rules();
create constraint trigger scenario_card_options_links after insert or update on public.scenario_card_options
  deferrable initially deferred for each row execute function public.library_links_rules();

-- ---------------------------------------------------------------------------------------------
-- Guidance provenance (R7.12)
-- ---------------------------------------------------------------------------------------------
create table public.guidance_requests (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  input_mode public.guidance_input_mode not null,
  -- Patient-related free text: kept here under RLS, never in server logs (P-4).
  question_text text check (question_text is null or length(question_text) <= 2000),
  matched_card_id uuid references public.scenario_cards (id),
  response_mode public.guidance_response_mode not null,
  red_flag_rule_ids uuid[] not null default '{}',
  source_ids uuid[] not null default '{}',
  -- Ids only: [{"table": "profile_fields", "id": "...", "field": "..."}] (R7.8).
  context_refs jsonb not null default '[]'::jsonb check (jsonb_typeof(context_refs) = 'array'),
  consent_in_effect boolean not null,
  output_snapshot jsonb not null check (jsonb_typeof(output_snapshot) = 'object'),
  uncertainty_statement text not null check (length(btrim(uncertainty_statement)) between 1 and 1000),
  disclaimer_version text not null check (length(btrim(disclaimer_version)) between 1 and 40),
  ai_model_id text,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  constraint guidance_requests_card_modes check (
    response_mode not in ('card', 'fallback_card') or matched_card_id is not null
  ),
  constraint guidance_requests_no_ai_model_without_ai check (response_mode = 'ai' or ai_model_id is null)
);
create index guidance_requests_by_circle_time on public.guidance_requests (circle_id, created_at desc);

create function public.record_guidance_request(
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

-- ---------------------------------------------------------------------------------------------
-- Access. Deny by default. The library: read approved rows only, no writes for app roles.
-- Guidance requests: a person reads their own; the owner reads all in the circle; no writes
-- except through record_guidance_request().
-- ---------------------------------------------------------------------------------------------
revoke all on public.knowledge_sources, public.scenario_cards, public.scenario_card_options,
  public.red_flag_rules, public.guidance_requests from anon, authenticated;
grant select on public.knowledge_sources, public.scenario_cards, public.scenario_card_options,
  public.red_flag_rules, public.guidance_requests to authenticated;

alter table public.knowledge_sources enable row level security;
alter table public.knowledge_sources force row level security;
alter table public.scenario_cards enable row level security;
alter table public.scenario_cards force row level security;
alter table public.scenario_card_options enable row level security;
alter table public.scenario_card_options force row level security;
alter table public.red_flag_rules enable row level security;
alter table public.red_flag_rules force row level security;
alter table public.guidance_requests enable row level security;
alter table public.guidance_requests force row level security;

create policy knowledge_sources_select on public.knowledge_sources for select to authenticated
  using (status = 'approved');
create policy scenario_cards_select on public.scenario_cards for select to authenticated
  using (status = 'approved');
create policy scenario_card_options_select on public.scenario_card_options for select to authenticated
  using (exists (select 1 from public.scenario_cards c where c.id = card_id and c.status = 'approved'));
create policy red_flag_rules_select on public.red_flag_rules for select to authenticated
  using (status = 'approved');
create policy guidance_requests_select on public.guidance_requests for select to authenticated using (
  (user_id = (select auth.uid()) and (select public.is_member(circle_id)))
  or (select public.has_role(circle_id, array['owner']::public.circle_role[]))
);

revoke all on function public.record_guidance_request(uuid, public.guidance_input_mode,
  public.guidance_response_mode, jsonb, text, text, text, uuid, uuid[], uuid[], jsonb, integer) from public, anon;
grant execute on function public.record_guidance_request(uuid, public.guidance_input_mode,
  public.guidance_response_mode, jsonb, text, text, text, uuid, uuid[], uuid[], jsonb, integer) to authenticated;
