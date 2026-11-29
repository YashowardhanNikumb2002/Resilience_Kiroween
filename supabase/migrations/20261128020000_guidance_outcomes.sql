-- Task 4.5: link a guidance tip to an observation ("I tried this", R7.11, R14.8, R6.7, R6.8;
-- design "Turning guidance into an ABC entry without implying cause").
--
-- * link_guidance_tip(): links one observation to the guidance response it came from and, when
--   the caregiver tapped "I tried this", to the tip. It can also set the outcome the caregiver
--   picked for what happened afterwards. It never sets an outcome on its own.
-- * A tip must be an approved library option (Suchith's review of #70). The response's snapshot is
--   written by the caller, so it is not trusted: the option must belong to the response's matched
--   card, the card and the option's source must be approved, and the source must be one the
--   response cited. The tip text and source are copied from that library option, never from the
--   snapshot or the screen. Library options are replaced when content changes (4.2), so
--   `guidance_option_id` has no foreign key; the copy is the record of what the caregiver tried.
--   The copy holds the tip only, never the personal line.
-- * The observation shows the tip under its own read rule, so anyone who may read the observation
--   sees "You tried: <tip>", even without access to the guidance log.
-- * Nothing here counts how often a tip "worked", and no view groups outcomes by tip (design;
--   checked by supabase/rls/guidance-outcomes.test.ts).
-- * Who may link: the person who may edit the observation (owners and family caregivers any,
--   a professional helper their own), and only to a response they may read (their own, or any in
--   the circle for the owner). A missing and a forbidden record get the same answer (E-3).
--
-- Push after #69 (20261128011000).

alter table public.abc_observations
  add column tip_text text check (tip_text is null or length(tip_text) between 1 and 1000),
  add column tip_source_id uuid references public.knowledge_sources (id) on delete set null,
  add constraint abc_observations_guidance_request_fk foreign key (guidance_request_id)
    references public.guidance_requests (id),
  -- A tip comes with the response it was shown in, and its text comes with it.
  add constraint abc_observations_tip_has_request check (guidance_option_id is null or guidance_request_id is not null),
  add constraint abc_observations_tip_text check ((guidance_option_id is null) = (tip_text is null)),
  add constraint abc_observations_tip_source check (tip_source_id is null or guidance_option_id is not null);

-- For every writer: the response belongs to the observation's circle. For a signed-in writer
-- (any function, now or later, review on #70): the response is one they may read, and a tip is the
-- approved library option with its library text and source. The service role (seed) is checked
-- for the circle only.
create function public.abc_observations_guidance_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_g public.guidance_requests%rowtype;
begin
  if new.guidance_request_id is null then
    return new;
  end if;
  select * into v_g from public.guidance_requests g where g.id = new.guidance_request_id;
  if v_g.id is null or v_g.circle_id <> new.circle_id then
    raise exception 'The guidance and the observation must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  if v_user is null then
    return new;
  end if;
  if not (v_g.user_id = v_user or public.has_role(v_g.circle_id, array['owner']::public.circle_role[])) then
    raise exception 'You don''t have access.' using errcode = '42501', hint = 'not_member_or_no_guidance';
  end if;
  if new.guidance_option_id is not null and not exists (
       select 1 from public.scenario_card_options o
         join public.scenario_cards c on c.id = o.card_id and c.status = 'approved'
         join public.knowledge_sources s on s.id = o.source_id and s.status = 'approved'
        where o.id = new.guidance_option_id and o.card_id = v_g.matched_card_id
          and o.source_id = any (v_g.source_ids)
          and o.option_text = new.tip_text and o.source_id is not distinct from new.tip_source_id) then
    raise exception 'That tip is not an approved idea from this guidance.'
      using errcode = '23514', hint = 'tip_not_approved';
  end if;
  return new;
end;
$$;
revoke all on function public.abc_observations_guidance_rules() from public, anon, authenticated;
create trigger abc_observations_guidance_rules
  before insert or update of guidance_request_id, guidance_option_id, tip_text, tip_source_id, circle_id
  on public.abc_observations
  for each row execute function public.abc_observations_guidance_rules();

create function public.link_guidance_tip(
  p_observation_id uuid,
  p_expected_version integer,
  p_guidance_request_id uuid,
  p_guidance_option_id uuid default null,
  p_outcome public.abc_outcome default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_o public.abc_observations%rowtype;
  v_g public.guidance_requests%rowtype;
  v_text text;
  v_source uuid;
begin
  select * into v_o from public.abc_observations where id = p_observation_id for update;
  -- Owners and family caregivers edit any observation; a helper only their own (matrix 1.6).
  if v_user is null or v_o.id is null
     or not public.has_role(v_o.circle_id, array['owner', 'family_caregiver', 'professional_helper']::public.circle_role[])
     or not (public.has_role(v_o.circle_id, array['owner', 'family_caregiver']::public.circle_role[])
             or v_o.created_by = v_user) then
    perform public.access_denied('not_member_or_no_observation');
  end if;
  perform public.check_version(p_expected_version, v_o.version);
  if p_guidance_request_id is null then
    if p_guidance_option_id is not null then
      raise exception 'A tip comes with the guidance it was shown in.' using errcode = '22023', hint = 'tip_without_guidance';
    end if;
    -- Remove the link; the outcome stays unless a new one is chosen.
    update public.abc_observations
       set guidance_request_id = null, guidance_option_id = null, tip_text = null, tip_source_id = null,
           outcome = coalesce(p_outcome, v_o.outcome), version = v_o.version
     where id = v_o.id
     returning * into v_o;
    return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'tip_text', null, 'outcome', v_o.outcome);
  end if;
  -- Only a response this person may read: their own, or any in the circle for the owner.
  select * into v_g from public.guidance_requests
   where id = p_guidance_request_id and circle_id = v_o.circle_id
     and (user_id = v_user or public.has_role(circle_id, array['owner']::public.circle_role[]));
  if v_g.id is null then
    perform public.access_denied('not_member_or_no_guidance');
  end if;
  if p_guidance_option_id is not null then
    -- The tip must be an approved option of the card this response matched, citing a source the
    -- response cited (review on #70). Its text and source come from the library, not the snapshot.
    select o.option_text, o.source_id into v_text, v_source
      from public.scenario_card_options o
      join public.scenario_cards c on c.id = o.card_id and c.status = 'approved'
      join public.knowledge_sources s on s.id = o.source_id and s.status = 'approved'
     where o.id = p_guidance_option_id and o.card_id = v_g.matched_card_id
       and o.source_id = any (v_g.source_ids);
    if v_text is null then
      raise exception 'That tip is not an approved idea from this guidance.'
        using errcode = '22023', hint = 'tip_not_approved';
    end if;
  end if;
  update public.abc_observations
     set guidance_request_id = v_g.id,
         guidance_option_id = p_guidance_option_id,
         tip_text = case when p_guidance_option_id is null then null else v_text end,
         tip_source_id = v_source,
         outcome = coalesce(p_outcome, v_o.outcome),
         version = v_o.version
   where id = v_o.id
   returning * into v_o;
  return jsonb_build_object('id', v_o.id, 'version', v_o.version, 'tip_text', v_o.tip_text, 'outcome', v_o.outcome);
end;
$$;
revoke all on function public.link_guidance_tip(uuid, integer, uuid, uuid, public.abc_outcome) from public, anon;
grant execute on function public.link_guidance_tip(uuid, integer, uuid, uuid, public.abc_outcome) to authenticated;
