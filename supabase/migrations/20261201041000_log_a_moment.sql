-- Task 3.3 (OD-44, R14): Log a moment, database half.
--
-- * scenario_cards.match_tags: the moment buttons (behavior_tags keys) that show a card's tips.
--   Each tag counts as one keyword group in the matcher. It comes from content/library/library.json
--   like match_keywords (Nishita approved the mapping on 2026-11-30, blockers pack 2), so
--   import_library() is replaced to read and compare it. Every key must be on the tag list.
-- * quick_log_observation(): a tap saves at once for any tag on the list, not only the buttons
--   shown first, because every tag stays available under "More" (R14.2). Same arguments and result.
--   An unknown tag gets hint `tag_unknown` (was `tag_not_on_bar`).
-- Push after 20261201040000.
alter table public.scenario_cards add column match_tags text[] not null default '{}';
create function public.scenario_cards_match_tags_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from unnest(new.match_tags) t
             where not exists (select 1 from public.behavior_tags b where b.key = t)) then
    raise exception 'A card can only name tags on the tag list.'
      using errcode = '23514', hint = 'match_tag_unknown';
  end if;
  return new;
end;
$$;
revoke all on function public.scenario_cards_match_tags_rules() from public, anon, authenticated;
create trigger scenario_cards_match_tags before insert or update of match_tags on public.scenario_cards
  for each row execute function public.scenario_cards_match_tags_rules();
-- ---------------------------------------------------------------------------------------------
-- import_library: as in 20261127060000, plus match_tags.
-- ---------------------------------------------------------------------------------------------
create or replace function public.import_library(p_library jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_src jsonb;
  v_card jsonb;
  v_opt jsonb;
  v_rule jsonb;
  v_id uuid;
  v_changed integer := 0;
  v_retired integer := 0;
  v_n integer;
  v_source_slugs text[] := '{}';
  v_card_slugs text[] := '{}';
  v_rule_slugs text[] := '{}';
  v_old jsonb;
  v_new jsonb;
begin
  -- The version goes into the audit entry, so it must be a number, never text (P-4).
  if jsonb_typeof(p_library) <> 'object' or jsonb_typeof(p_library -> 'sources') <> 'array'
     or jsonb_typeof(p_library -> 'scenario_cards') <> 'array'
     or coalesce(jsonb_typeof(p_library -> 'version'), '') <> 'number' then
    raise exception 'The library file needs a version number and "sources" and "scenario_cards" lists.'
      using errcode = '22023', hint = 'library_invalid';
  end if;

  -- 1. Sources.
  for v_src in select * from jsonb_array_elements(p_library -> 'sources') loop
    v_source_slugs := v_source_slugs || (v_src ->> 'slug');
    v_new := jsonb_build_object(
      'title', v_src ->> 'title', 'publisher', v_src ->> 'publisher', 'url_or_citation', v_src ->> 'url_or_citation',
      'published_or_reviewed_on', v_src ->> 'published_or_reviewed_on',
      'paraphrased_summary', v_src ->> 'paraphrased_summary', 'applicability', v_src ->> 'applicability',
      'limitations', v_src ->> 'limitations', 'terms_check_note', v_src ->> 'terms_check_note',
      'reviewer', v_src ->> 'reviewer', 'approved_on', v_src ->> 'approved_on',
      'status', coalesce(v_src ->> 'status', 'draft'));
    select jsonb_build_object(
      'title', s.title, 'publisher', s.publisher, 'url_or_citation', s.url_or_citation,
      'published_or_reviewed_on', s.published_or_reviewed_on::text,
      'paraphrased_summary', s.paraphrased_summary, 'applicability', s.applicability,
      'limitations', s.limitations, 'terms_check_note', s.terms_check_note,
      'reviewer', s.reviewer, 'approved_on', s.approved_on::text, 'status', s.status::text)
      into v_old from public.knowledge_sources s where s.slug = v_src ->> 'slug';
    if v_old is null or v_old is distinct from v_new then
      insert into public.knowledge_sources (slug, title, publisher, url_or_citation, published_or_reviewed_on,
        paraphrased_summary, applicability, limitations, terms_check_note, reviewer, approved_on, status)
      values (v_src ->> 'slug', v_src ->> 'title', v_src ->> 'publisher', v_src ->> 'url_or_citation',
        (v_src ->> 'published_or_reviewed_on')::date, v_src ->> 'paraphrased_summary', v_src ->> 'applicability',
        v_src ->> 'limitations', v_src ->> 'terms_check_note', v_src ->> 'reviewer', (v_src ->> 'approved_on')::date,
        coalesce(v_src ->> 'status', 'draft')::public.library_status)
      on conflict (slug) do update set
        title = excluded.title, publisher = excluded.publisher, url_or_citation = excluded.url_or_citation,
        published_or_reviewed_on = excluded.published_or_reviewed_on,
        paraphrased_summary = excluded.paraphrased_summary, applicability = excluded.applicability,
        limitations = excluded.limitations, terms_check_note = excluded.terms_check_note,
        reviewer = excluded.reviewer, approved_on = excluded.approved_on, status = excluded.status,
        version = public.knowledge_sources.version + 1, updated_at = now();
      v_changed := v_changed + 1;
    end if;
  end loop;

  -- 2. Cards and their options. Options are replaced as a set when anything on the card changes.
  for v_card in select * from jsonb_array_elements(p_library -> 'scenario_cards') loop
    v_card_slugs := v_card_slugs || (v_card ->> 'slug');
    v_new := jsonb_build_object(
      'scenario_key', v_card ->> 'scenario_key', 'title', v_card ->> 'title',
      'plain_explanation', v_card ->> 'plain_explanation', 'uncertainty_statement', v_card ->> 'uncertainty_statement',
      'seek_help_text', v_card ->> 'seek_help_text', 'match_keywords', coalesce(v_card -> 'match_keywords', '[]'::jsonb),
      'match_tags', coalesce(v_card -> 'match_tags', '[]'::jsonb),
      'priority', coalesce((v_card ->> 'priority')::integer, 0), 'status', coalesce(v_card ->> 'status', 'draft'),
      'reviewer', v_card ->> 'reviewer', 'approved_on', v_card ->> 'approved_on',
      'options', coalesce((select jsonb_agg(jsonb_build_object('position', (o ->> 'position')::integer,
                  'option_text', o ->> 'option_text', 'source', o ->> 'source',
                  'preference_template', o ->> 'preference_template') order by (o ->> 'position')::integer)
                from jsonb_array_elements(coalesce(v_card -> 'options', '[]'::jsonb)) o), '[]'::jsonb));
    select jsonb_build_object(
      'scenario_key', c.scenario_key::text, 'title', c.title, 'plain_explanation', c.plain_explanation,
      'uncertainty_statement', c.uncertainty_statement, 'seek_help_text', c.seek_help_text,
      'match_keywords', c.match_keywords, 'match_tags', to_jsonb(c.match_tags), 'priority', c.priority, 'status', c.status::text,
      'reviewer', c.reviewer, 'approved_on', c.approved_on::text,
      'options', coalesce((select jsonb_agg(jsonb_build_object('position', o.position::integer,
                  'option_text', o.option_text, 'source', s.slug, 'preference_template', o.preference_template)
                  order by o.position)
                from public.scenario_card_options o join public.knowledge_sources s on s.id = o.source_id
                where o.card_id = c.id), '[]'::jsonb))
      into v_old from public.scenario_cards c where c.slug = v_card ->> 'slug';
    if v_old is null or v_old is distinct from v_new then
      insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
        seek_help_text, match_keywords, match_tags, priority, status, reviewer, approved_on)
      values ((v_card ->> 'scenario_key')::public.scenario_key, v_card ->> 'slug', v_card ->> 'title',
        v_card ->> 'plain_explanation', v_card ->> 'uncertainty_statement', v_card ->> 'seek_help_text',
        coalesce(v_card -> 'match_keywords', '[]'::jsonb),
        coalesce((select array_agg(t) from jsonb_array_elements_text(coalesce(v_card -> 'match_tags', '[]'::jsonb)) t), '{}'),
        coalesce((v_card ->> 'priority')::integer, 0),
        coalesce(v_card ->> 'status', 'draft')::public.library_status, v_card ->> 'reviewer',
        (v_card ->> 'approved_on')::date)
      on conflict (slug) do update set
        scenario_key = excluded.scenario_key, title = excluded.title, plain_explanation = excluded.plain_explanation,
        uncertainty_statement = excluded.uncertainty_statement, seek_help_text = excluded.seek_help_text,
        match_keywords = excluded.match_keywords, match_tags = excluded.match_tags, priority = excluded.priority, status = excluded.status,
        reviewer = excluded.reviewer, approved_on = excluded.approved_on,
        version = public.scenario_cards.version + 1, updated_at = now()
      returning id into v_id;
      delete from public.scenario_card_options where card_id = v_id;
      for v_opt in select * from jsonb_array_elements(coalesce(v_card -> 'options', '[]'::jsonb)) loop
        if not exists (select 1 from public.knowledge_sources s where s.slug = v_opt ->> 'source') then
          raise exception 'An option on card % names a source that is not in the file.', v_card ->> 'slug'
            using errcode = '22023', hint = 'option_source_unknown';
        end if;
      end loop;
      insert into public.scenario_card_options (card_id, position, option_text, source_id, preference_template)
      select v_id, (o ->> 'position')::smallint, o ->> 'option_text', s.id, o ->> 'preference_template'
        from jsonb_array_elements(coalesce(v_card -> 'options', '[]'::jsonb)) o
        left join public.knowledge_sources s on s.slug = o ->> 'source';
      v_changed := v_changed + 1;
    end if;
  end loop;

  -- 3. Red-flag rules (filled in 4.3). Matched by slug, like the rest.
  for v_rule in select * from jsonb_array_elements(coalesce(p_library -> 'red_flag_rules', '[]'::jsonb)) loop
    v_rule_slugs := v_rule_slugs || (v_rule ->> 'slug');
    insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
    values (v_rule ->> 'slug', v_rule ->> 'category', (v_rule ->> 'kind')::public.red_flag_kind,
      v_rule -> 'pattern_or_params', coalesce(v_rule ->> 'status', 'draft')::public.library_status,
      v_rule ->> 'approved_by', (v_rule ->> 'approved_on')::date)
    on conflict (slug) do update set
      category = excluded.category, kind = excluded.kind, pattern_or_params = excluded.pattern_or_params,
      status = excluded.status, approved_by = excluded.approved_by, approved_on = excluded.approved_on
    where (public.red_flag_rules.category, public.red_flag_rules.kind, public.red_flag_rules.pattern_or_params,
           public.red_flag_rules.status, public.red_flag_rules.approved_by, public.red_flag_rules.approved_on)
      is distinct from (excluded.category, excluded.kind, excluded.pattern_or_params, excluded.status,
                        excluded.approved_by, excluded.approved_on);
    get diagnostics v_n = row_count;
    v_changed := v_changed + v_n;
  end loop;

  -- 4. Anything no longer in the file is retired, never deleted (R7.12). Cards first, so a
  --    retired source never leaves an approved card behind.
  update public.scenario_cards set status = 'retired', version = version + 1, updated_at = now()
   where status <> 'retired' and not (slug = any (v_card_slugs));
  get diagnostics v_n = row_count; v_retired := v_retired + v_n;
  update public.knowledge_sources set status = 'retired', version = version + 1, updated_at = now()
   where status <> 'retired' and not (slug = any (v_source_slugs));
  get diagnostics v_n = row_count; v_retired := v_retired + v_n;
  update public.red_flag_rules set status = 'retired'
   where status <> 'retired' and not (slug = any (v_rule_slugs));
  get diagnostics v_n = row_count; v_retired := v_retired + v_n;

  -- 5. One audit entry per run: counts and the file version, no free text.
  perform public.write_audit(null, 'library_imported', 'knowledge_sources', null,
    jsonb_build_object('file_version', p_library -> 'version', 'changed', v_changed, 'retired', v_retired,
      'sources', jsonb_array_length(p_library -> 'sources'),
      'cards', jsonb_array_length(p_library -> 'scenario_cards'),
      'approved_sources', (select count(*) from public.knowledge_sources where status = 'approved'),
      'approved_cards', (select count(*) from public.scenario_cards where status = 'approved')),
    null);
  return jsonb_build_object('changed', v_changed, 'retired', v_retired);
end;
$$;
revoke all on function public.import_library(jsonb) from public, anon, authenticated;
grant execute on function public.import_library(jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- quick_log_observation: as in 20261127031000, for any tag on the list.
-- ---------------------------------------------------------------------------------------------
create or replace function public.quick_log_observation(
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
  -- Any tag on the list (OD-44, R14.2): the buttons shown first and every tag under "More".
  select b.polarity into v_polarity from public.behavior_tags b where b.key = p_tag_key;
  if v_polarity is null then
    raise exception 'That tag is not on the list.' using errcode = '22023', hint = 'tag_unknown';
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
