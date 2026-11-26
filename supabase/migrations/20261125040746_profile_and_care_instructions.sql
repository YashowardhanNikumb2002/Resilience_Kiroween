-- Task 1.6: the person's profile and care instructions (requirements R3.1 to R3.6, R3.8, S-10;
-- design "Person and instructions", "Limited helper visibility", "Clinician instructions are
-- protected").
--
-- * person_profiles: one per circle, preferred name first, fictional only. No risk score exists.
-- * profile_fields: one row per field, so each change has its own author, time and source (R3.3).
--   Helpers read a field only when the owner marked it helper-visible AND it is confirmed.
-- * clinician_instructions ("Entered from clinician or care team"): a separate table. Only the
--   owner writes it, only through save_clinician_instruction(). There is no write policy, and no
--   AI or suggestion path may call that function (R3.5, S-10; checked by
--   scripts/care-instructions-guard.test.mjs).
--
-- Choices made in this task (in tasks.md, for Yash to confirm):
--   * new fields in "Known context" start hidden from helpers; other groups start visible;
--   * the medication schedule reference cannot be entered from the app in P0 (seed only, OD-35);
--   * no separate column-limited helper view: see tasks.md.
-- Text values never go into audit metadata (P-4); only keys, groups, kinds and column names do.

create type public.profile_group as enum (
  'identity_connection', 'daily_support', 'known_context', 'strengths_goals'
);
create type public.review_status as enum ('draft_from_intake', 'confirmed');
create type public.instruction_kind as enum (
  'medication_schedule_reference', 'appointment', 'dietary', 'care_contact'
);

-- ---------------------------------------------------------------------------------------------
-- Tables (provenance columns as in task 1.3)
-- ---------------------------------------------------------------------------------------------
create table public.person_profiles (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null unique references public.care_circles (id) on delete cascade,
  preferred_name text not null check (length(btrim(preferred_name)) between 1 and 60),
  -- Fictional data only (R12.1). Removing this CHECK is a deliberate change.
  is_fictional boolean not null default true check (is_fictional),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create table public.profile_fields (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.person_profiles (id) on delete cascade,
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  "group" public.profile_group not null,
  -- A key such as `what_matters_to_me` or `handoff_note:<id>`, never free text.
  field_key text not null check (field_key ~ '^[a-z][a-z0-9_:-]{0,79}$'),
  value_text text not null check (length(value_text) <= 2000),
  helper_visible boolean not null,
  usable_for_guidance boolean not null default false,
  review_status public.review_status not null default 'confirmed',
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (person_id, field_key)
);
create index profile_fields_by_circle on public.profile_fields (circle_id, "group");

create table public.clinician_instructions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  kind public.instruction_kind not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  -- Shown as written. Never parsed, and holds no dose logic (R13.5, S-4).
  details text not null check (length(details) <= 2000),
  source_note text not null default 'Entered from clinician or care team',
  -- Who recommended it and when, shown with the item (product-safety: a clinician-entered
  -- medication reference is labeled with who recommended it and when; R13.4 "Recommended by
  -- <clinician>, <date>"). Suchith's review of #27.
  recommended_by text not null check (length(btrim(recommended_by)) between 1 and 120),
  recommended_on date not null,
  confirmed_by uuid not null references auth.users (id),
  confirmed_at timestamptz not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);
create index clinician_instructions_by_circle on public.clinician_instructions (circle_id, kind);

-- A profile field belongs to the same circle as its person.
create function public.profile_fields_same_circle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.person_profiles p
                 where p.id = new.person_id and p.circle_id = new.circle_id) then
    raise exception 'The field and the person must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.profile_fields_same_circle() from public, anon, authenticated;
create trigger profile_fields_same_circle
  before insert or update of person_id, circle_id on public.profile_fields
  for each row execute function public.profile_fields_same_circle();

-- Provenance and history (task 1.3).
create trigger person_profiles_set_provenance before insert or update on public.person_profiles
  for each row execute function public.set_provenance();
create trigger person_profiles_capture_version after update or delete on public.person_profiles
  for each row execute function public.capture_version();
create trigger profile_fields_set_provenance before insert or update on public.profile_fields
  for each row execute function public.set_provenance();
create trigger profile_fields_capture_version after update or delete on public.profile_fields
  for each row execute function public.capture_version();
create trigger clinician_instructions_set_provenance before insert or update on public.clinician_instructions
  for each row execute function public.set_provenance();
create trigger clinician_instructions_capture_version after update or delete on public.clinician_instructions
  for each row execute function public.capture_version();

-- History follows each table's read rule. Helpers do not read profile history: an old version
-- may have been helper-visible when the current one is not, or the reverse.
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
    else false
  end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Audit (R2.8): profile_edited and clinician_instruction_edited. Keys and column names only.
-- ---------------------------------------------------------------------------------------------
create function public.audit_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
  v_meta jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into v_changed
      from jsonb_each(to_jsonb(new)) n
      where key not in ('version', 'updated_by', 'updated_at')
        and n.value is distinct from (to_jsonb(old) -> key);
    if cardinality(v_changed) = 0 then
      return null;
    end if;
  end if;
  v_meta := jsonb_build_object('change', lower(tg_op), 'columns', to_jsonb(coalesce(v_changed, '{}')));
  if tg_table_name = 'profile_fields' then
    v_meta := v_meta || jsonb_build_object('field_key', new.field_key, 'group', new."group");
  end if;
  if tg_table_name = 'clinician_instructions' then
    perform public.write_audit(new.circle_id, 'clinician_instruction_edited', tg_table_name, new.id,
      v_meta || jsonb_build_object('kind', new.kind));
  else
    perform public.write_audit(new.circle_id, 'profile_edited', tg_table_name, new.id, v_meta);
  end if;
  return null;
end;
$$;
revoke all on function public.audit_profile() from public, anon, authenticated;

create trigger person_profiles_audit after insert or update on public.person_profiles
  for each row execute function public.audit_profile();
create trigger profile_fields_audit after insert or update on public.profile_fields
  for each row execute function public.audit_profile();
create trigger clinician_instructions_audit after insert or update on public.clinician_instructions
  for each row execute function public.audit_profile();

-- ---------------------------------------------------------------------------------------------
-- Read access (matrix 1.6)
-- ---------------------------------------------------------------------------------------------
revoke all on public.person_profiles, public.profile_fields, public.clinician_instructions
  from anon, authenticated;
grant select on public.person_profiles, public.profile_fields, public.clinician_instructions
  to authenticated;
alter table public.person_profiles enable row level security;
alter table public.person_profiles force row level security;
alter table public.profile_fields enable row level security;
alter table public.profile_fields force row level security;
alter table public.clinician_instructions enable row level security;
alter table public.clinician_instructions force row level security;

-- Everyone in the circle sees the preferred name first (R3.2).
create policy person_profiles_select on public.person_profiles
  for select to authenticated using ((select public.is_member(circle_id)));

create policy profile_fields_select on public.profile_fields
  for select to authenticated using (
    (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
    or (helper_visible and review_status = 'confirmed'
        and (select public.has_role(circle_id, array['professional_helper']::public.circle_role[])))
  );

create policy clinician_instructions_select on public.clinician_instructions
  for select to authenticated using ((select public.is_member(circle_id)));

-- ---------------------------------------------------------------------------------------------
-- Write functions. Each takes the version the caller saw (null for a new record) (E-5).
-- ---------------------------------------------------------------------------------------------
create function public.check_version(p_expected integer, p_stored integer)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_expected is distinct from p_stored then
    raise exception 'This record changed since it was opened.'
      using errcode = 'P0001', hint = 'version_conflict';
  end if;
end;
$$;
revoke all on function public.check_version(integer, integer) from public, anon, authenticated;

-- Owner or family caregiver. Creating the profile is owner-only.
create function public.save_person_profile(
  p_circle_id uuid, p_preferred_name text, p_expected_version integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.person_profiles%rowtype;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  select * into v_p from public.person_profiles where circle_id = p_circle_id for update;
  if v_p.id is null then
    if not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
      perform public.access_denied('not_owner');
    end if;
    perform public.check_version(p_expected_version, null);
    insert into public.person_profiles (circle_id, preferred_name, source_type)
      values (p_circle_id, btrim(p_preferred_name), 'caregiver') returning * into v_p;
    return v_p.id;
  end if;
  perform public.check_version(p_expected_version, v_p.version);
  update public.person_profiles set preferred_name = btrim(p_preferred_name), version = v_p.version
    where id = v_p.id;
  return v_p.id;
end;
$$;

-- Owner or family caregiver adds or edits one field. A new field is confirmed (entered by a
-- named person, not by the intake), not used for guidance until the owner says so, and hidden
-- from helpers if it is in "Known context".
create function public.save_profile_field(
  p_circle_id uuid,
  p_group public.profile_group,
  p_field_key text,
  p_value_text text,
  p_expected_version integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
  v_f public.profile_fields%rowtype;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner', 'family_caregiver']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_family');
  end if;
  select id into v_person from public.person_profiles where circle_id = p_circle_id;
  if v_person is null then
    raise exception 'Add the person''s preferred name first.' using errcode = '22023', hint = 'no_profile';
  end if;
  select * into v_f from public.profile_fields
    where person_id = v_person and field_key = p_field_key for update;
  if v_f.id is null then
    perform public.check_version(p_expected_version, null);
    insert into public.profile_fields
      (person_id, circle_id, "group", field_key, value_text, helper_visible, source_type)
    values
      (v_person, p_circle_id, p_group, p_field_key, p_value_text, p_group <> 'known_context', 'caregiver')
    returning * into v_f;
    return v_f.id;
  end if;
  perform public.check_version(p_expected_version, v_f.version);
  -- A field moved into "Known context" is hidden from helpers again until the owner shares it,
  -- the same as a new Known context field (review on #24).
  update public.profile_fields
    set "group" = p_group, value_text = p_value_text,
        helper_visible = case when p_group = 'known_context' and v_f."group" <> 'known_context'
                              then false else v_f.helper_visible end,
        version = v_f.version
    where id = v_f.id;
  return v_f.id;
end;
$$;

-- Owner only: who may see a field, and whether guidance may use it.
create function public.set_profile_field_sharing(
  p_field_id uuid, p_helper_visible boolean, p_usable_for_guidance boolean, p_expected_version integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_f public.profile_fields%rowtype;
begin
  select * into v_f from public.profile_fields where id = p_field_id for update;
  if v_f.id is null or not public.has_role(v_f.circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner_or_no_field');
  end if;
  perform public.check_version(p_expected_version, v_f.version);
  update public.profile_fields
    set helper_visible = p_helper_visible, usable_for_guidance = p_usable_for_guidance,
        version = v_f.version
    where id = v_f.id;
end;
$$;

-- Owner only. The one write path for "Entered from clinician or care team" (R3.5, S-10).
-- Records who confirmed it and when. The medication schedule reference is seed-only in P0.
create function public.save_clinician_instruction(
  p_circle_id uuid,
  p_instruction_id uuid,
  p_kind public.instruction_kind,
  p_title text,
  p_details text,
  p_recommended_by text,
  p_recommended_on date,
  p_expected_version integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_i public.clinician_instructions%rowtype;
begin
  if (select auth.uid()) is null
     or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if p_recommended_by is null or btrim(p_recommended_by) = '' or p_recommended_on is null then
    raise exception 'Add who recommended this and when.'
      using errcode = '22023', hint = 'recommender_missing';
  end if;
  if p_recommended_on > (now() at time zone 'utc')::date + 1 then
    raise exception 'The recommendation date cannot be in the future.'
      using errcode = '22023', hint = 'recommended_on_future';
  end if;
  if p_kind = 'medication_schedule_reference' then
    raise exception 'Medication references cannot be added in this version.'
      using errcode = '22023', hint = 'medication_entry_off';
  end if;
  if p_instruction_id is null then
    perform public.check_version(p_expected_version, null);
    -- The trusted-source flag covers only this one insert (review on PR #21).
    perform set_config('resilience.trusted_source', 'on', true);
    insert into public.clinician_instructions
      (circle_id, kind, title, details, recommended_by, recommended_on, confirmed_by, confirmed_at, source_type)
    values
      (p_circle_id, p_kind, btrim(p_title), p_details, btrim(p_recommended_by), p_recommended_on,
       (select auth.uid()), now(), 'clinician_summary')
    returning * into v_i;
    perform set_config('resilience.trusted_source', 'off', true);
    return v_i.id;
  end if;
  select * into v_i from public.clinician_instructions
    where id = p_instruction_id and circle_id = p_circle_id for update;
  if v_i.id is null then
    perform public.access_denied('no_instruction');
  end if;
  if v_i.kind = 'medication_schedule_reference' then
    raise exception 'Medication references cannot be changed in this version.'
      using errcode = '22023', hint = 'medication_entry_off';
  end if;
  perform public.check_version(p_expected_version, v_i.version);
  update public.clinician_instructions
    set kind = p_kind, title = btrim(p_title), details = p_details,
        recommended_by = btrim(p_recommended_by), recommended_on = p_recommended_on,
        confirmed_by = (select auth.uid()), confirmed_at = now(), version = v_i.version
    where id = v_i.id;
  return v_i.id;
end;
$$;

revoke all on function public.save_person_profile(uuid, text, integer) from public, anon;
revoke all on function public.save_profile_field(uuid, public.profile_group, text, text, integer) from public, anon;
revoke all on function public.set_profile_field_sharing(uuid, boolean, boolean, integer) from public, anon;
revoke all on function public.save_clinician_instruction(uuid, uuid, public.instruction_kind, text, text, text, date, integer) from public, anon;
grant execute on function public.save_person_profile(uuid, text, integer) to authenticated;
grant execute on function public.save_profile_field(uuid, public.profile_group, text, text, integer) to authenticated;
grant execute on function public.set_profile_field_sharing(uuid, boolean, boolean, integer) to authenticated;
grant execute on function public.save_clinician_instruction(uuid, uuid, public.instruction_kind, text, text, text, date, integer) to authenticated;
