-- add_clinician_recommendation() also refuses medication words in the clinician's name (review on
-- #114). The name ("Recommended by ...") is shown on the task in Tasks to every member, helpers
-- too, like the title, but only the title and details were checked. The check and its message and
-- hint (medication_words) are the same as for the title. Everything else is unchanged from
-- 20261128011000. Signature unchanged, so the grants stay; they are re-issued below to be explicit.
create or replace function public.add_clinician_recommendation(
  p_circle_id uuid,
  p_client_id uuid,
  p_kind public.recommendation_kind,
  p_title text,
  p_details text,
  p_clinician_name text,
  p_recommended_on date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_r public.clinician_recommendations%rowtype;
  v_today date;
begin
  -- R13.1: owners and family caregivers add items; professional helpers do not.
  if v_user is null or p_client_id is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  -- A retry with the same client_id returns the same item, only to its author (E-4). The screen
  -- sends a new client_id for each new item: a retry with changed text still returns the first one.
  select * into v_r from public.clinician_recommendations where circle_id = p_circle_id and client_id = p_client_id;
  if v_r.id is not null then
    if v_r.created_by <> v_user then
      perform public.access_denied('not_owner_or_family');
    end if;
    return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
  end if;
  if p_kind is null then
    raise exception 'Choose what kind of item this is.' using errcode = '22023', hint = 'kind_required';
  end if;
  if p_kind = 'medication_schedule_reference'
     and not (select s.allow_medication_entry from public.feature_settings() s) then
    raise exception 'Medication references cannot be added in this version.'
      using errcode = '22023', hint = 'medication_entry_off';
  end if;
  if coalesce(btrim(p_title), '') = '' or length(btrim(p_title)) > 120 then
    raise exception 'Add a short name for this item, up to 120 characters.' using errcode = '22023', hint = 'title_required';
  end if;
  if length(coalesce(p_details, '')) > 2000 then
    raise exception 'Details can be up to 2000 characters.' using errcode = '22023', hint = 'details_too_long';
  end if;
  if coalesce(btrim(p_clinician_name), '') = '' or length(btrim(p_clinician_name)) > 120 or p_recommended_on is null then
    raise exception 'Add who recommended this and when.' using errcode = '22023', hint = 'recommender_missing';
  end if;
  select (now() at time zone c.time_zone)::date into v_today from public.care_circles c where c.id = p_circle_id;
  if p_recommended_on > v_today then
    raise exception 'The recommendation date cannot be in the future.' using errcode = '22023', hint = 'recommended_on_future';
  end if;
  -- An activity, exercise, routine change or respite item holds no medication information; that
  -- belongs in Care instructions (S-4, R13.5).
  -- The clinician's name is shown on Tasks to every member, so it is checked too (review on #114).
  if public.mentions_medication(p_title) or public.mentions_medication(p_details)
     or public.mentions_medication(p_clinician_name) then
    raise exception 'Medication information belongs in Care instructions, entered from the care team.'
      using errcode = '22023', hint = 'medication_words';
  end if;
  -- The trusted-source flag covers only this one insert (as in save_clinician_instruction).
  perform set_config('resilience.trusted_source', 'on', true);
  begin
    insert into public.clinician_recommendations (circle_id, client_id, kind, title, details, clinician_name,
      recommended_on, source_type)
    values (p_circle_id, p_client_id, p_kind, btrim(p_title), nullif(btrim(p_details), ''), btrim(p_clinician_name),
      p_recommended_on, 'clinician_recommendation')
    returning * into v_r;
  exception when unique_violation then
    -- Two saves with the same client_id at once (review on #69): the other one won, so return it,
    -- to its author only, as a retry does.
    perform set_config('resilience.trusted_source', 'off', true);
    select * into v_r from public.clinician_recommendations where circle_id = p_circle_id and client_id = p_client_id;
    if v_r.id is null or v_r.created_by <> v_user then
      perform public.access_denied('not_owner_or_family');
    end if;
    return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
  end;
  perform set_config('resilience.trusted_source', 'off', true);
  perform public.write_audit(p_circle_id, 'clinician_recommendation_added', 'clinician_recommendations', v_r.id,
    jsonb_build_object('kind', v_r.kind));
  return jsonb_build_object('id', v_r.id, 'version', v_r.version, 'status', v_r.status);
end;
$$;


revoke all on function public.add_clinician_recommendation(uuid, uuid, public.recommendation_kind, text, text, text, date)
  from public, anon;
grant execute on function public.add_clinician_recommendation(uuid, uuid, public.recommendation_kind, text, text, text, date)
  to authenticated;
