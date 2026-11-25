-- Task 1.3: provenance and edit history (requirements section 4.3, R3.3, R4.11, R6.11, E-5;
-- design "Conventions" and "History approach and trade-off").
--
-- Reusable pieces that every editable table attaches to:
--   * `source_type` enum and the provenance columns: created_by, created_at, source_type,
--     updated_by, updated_at, version.
--   * `set_provenance()` (BEFORE INSERT OR UPDATE): fills authorship from the signed-in user,
--     keeps created_* unchangeable, and checks the version (optimistic locking, E-5).
--   * `capture_version()` (AFTER UPDATE OR DELETE): copies the OLD row into `record_versions`.
--   * `record_versions`: append-only; each table's history is readable only by the people who
--     can read that table (see `can_read_history`). A table not listed there has no readable
--     history, so a new table cannot leak its history by default.
--
-- Attached now to `consents`, the only table on the design's history list that exists yet.
-- Profile fields (1.6), task entries (2.x) and the rest attach the same triggers when they are
-- created.
--
-- Source type (review on PR #21): a signed-in person may not label their own record as coming
-- from a clinician, a clinician recommendation or seed data. Only the service role, or a
-- SECURITY DEFINER writer function that sets `resilience.trusted_source = on` for the
-- transaction, may use those. App users cannot call set_config through the API, because the
-- API exposes only functions in `public`. On update, the source type never changes.
--
-- Every table these triggers attach to needs `id uuid` and `circle_id uuid` columns.
--
-- Optimistic locking: an update must carry the version it was based on, as `version = <seen>`.
-- If the stored version differs, the update fails with hint 'version_conflict'. The trigger then
-- sets version to the stored value + 1. An update that does not mention `version` keeps the
-- stored value and passes the check, so functions that write (task 1.5 and later) must always
-- pass the expected version.

-- `handoff` is used by add_profile_note_from_handoff() in the design, but was missing from the
-- design's list of source types.
create type public.source_type as enum (
  'person',
  'caregiver',
  'shift_record',
  'handoff',
  'clinician_summary',
  'clinician_recommendation',
  'accepted_proposal',
  'seed'
);

-- ---------------------------------------------------------------------------------------------
-- History table
-- ---------------------------------------------------------------------------------------------
create table public.record_versions (
  id bigint generated always as identity primary key,
  circle_id uuid not null,
  table_name text not null,
  record_id uuid not null,
  -- The version the row had BEFORE this change.
  version integer not null,
  -- The whole old row.
  data jsonb not null,
  -- Who made the change. Null when the service role made it (seed, reset, tests).
  changed_by uuid,
  changed_at timestamptz not null default now(),
  change_kind text not null check (change_kind in ('update', 'delete'))
);
create index record_versions_by_record on public.record_versions (circle_id, table_name, record_id, version desc);

create function public.record_versions_is_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Earlier versions cannot be changed or deleted.'
    using errcode = 'P0001', hint = 'history_append_only';
end;
$$;
revoke all on function public.record_versions_is_append_only() from public, anon, authenticated;

create trigger record_versions_no_update_or_delete
  before update or delete on public.record_versions
  for each row execute function public.record_versions_is_append_only();
create trigger record_versions_no_truncate
  before truncate on public.record_versions
  for each statement execute function public.record_versions_is_append_only();

-- ---------------------------------------------------------------------------------------------
-- Provenance and version check
-- ---------------------------------------------------------------------------------------------
create function public.set_provenance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ignore text[] := array['version', 'updated_by', 'updated_at'];
begin
  if tg_op = 'INSERT' then
    if v_user is not null
       and new.source_type in ('clinician_summary', 'clinician_recommendation', 'seed')
       and coalesce(current_setting('resilience.trusted_source', true), '') <> 'on' then
      raise exception 'This source type can only be set by the system.'
        using errcode = '42501', hint = 'source_type_reserved';
    end if;
    -- A signed-in person is always the author. Only the service role (no user) may name one,
    -- for seed data.
    new.created_by := coalesce(v_user, new.created_by);
    new.created_at := now();
    new.updated_by := new.created_by;
    new.updated_at := new.created_at;
    new.version := 1;
    if new.created_by is null then
      raise exception 'Every record needs an author.' using errcode = '23502', hint = 'author_missing';
    end if;
    return new;
  end if;

  if new.version is distinct from old.version then
    raise exception 'This record changed since it was opened.'
      using errcode = 'P0001', hint = 'version_conflict';
  end if;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.source_type := old.source_type;
  -- An update that changes nothing keeps the version, so version numbers have no gaps.
  if (to_jsonb(new) - v_ignore) = (to_jsonb(old) - v_ignore) then
    new.version := old.version;
    new.updated_by := old.updated_by;
    new.updated_at := old.updated_at;
    return new;
  end if;
  -- A signed-in person is always the editor, whatever they send.
  new.updated_by := coalesce(v_user, new.updated_by);
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end;
$$;
revoke all on function public.set_provenance() from public, anon, authenticated;

-- Copies the old row into record_versions. SECURITY DEFINER because no app role may write
-- record_versions directly.
create function public.capture_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_ignore text[] := array['version', 'updated_by', 'updated_at'];
begin
  -- An update that changes nothing but the provenance columns is not a new version.
  if tg_op = 'UPDATE' and (v_old - v_ignore) = (to_jsonb(new) - v_ignore) then
    return null;
  end if;
  insert into public.record_versions (circle_id, table_name, record_id, version, data, changed_by, change_kind)
  values (
    old.circle_id,
    tg_table_name,
    old.id,
    old.version,
    v_old,
    case when tg_op = 'UPDATE' then new.updated_by else (select auth.uid()) end,
    lower(tg_op)
  );
  return null;
end;
$$;
revoke all on function public.capture_version() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Who may read a table's history: the same people who may read the table. Add each table here
-- when it gets history. Unlisted tables: nobody (deny by default).
-- ---------------------------------------------------------------------------------------------
create function public.can_read_history(p_circle_id uuid, p_table_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case p_table_name
    when 'consents' then public.has_role(p_circle_id, array['owner']::public.circle_role[])
    else false
  end;
$$;
revoke all on function public.can_read_history(uuid, text) from public, anon;
grant execute on function public.can_read_history(uuid, text) to authenticated;

revoke all on public.record_versions from anon, authenticated;
grant select on public.record_versions to authenticated;
alter table public.record_versions enable row level security;
alter table public.record_versions force row level security;

create policy record_versions_select on public.record_versions
  for select to authenticated
  using ((select public.can_read_history(circle_id, table_name)));

-- ---------------------------------------------------------------------------------------------
-- Attach to consents
-- ---------------------------------------------------------------------------------------------
alter table public.consents
  add column created_by uuid references auth.users (id),
  add column source_type public.source_type,
  add column updated_by uuid references auth.users (id),
  add column updated_at timestamptz,
  add column version integer;

-- Existing rows (none outside local tests) get the decision-maker as author.
update public.consents
  set created_by = given_by, source_type = 'seed', updated_by = given_by,
      updated_at = created_at, version = 1
  where created_by is null;

alter table public.consents
  alter column created_by set not null,
  alter column source_type set not null,
  alter column updated_by set not null,
  alter column updated_at set not null,
  alter column version set not null;

create trigger consents_set_provenance
  before insert or update on public.consents
  for each row execute function public.set_provenance();
create trigger consents_capture_version
  after update or delete on public.consents
  for each row execute function public.capture_version();
