-- Task 1.1: access tables and rules (requirements R2.1 to R2.6, E-3; design "Authorization model"
-- and "Identity and access").
--
-- Deny by default:
--   * Supabase grants anon and authenticated full rights on every new table and function in
--     `public` by default. This migration turns that default off, so every later table starts
--     with no rights and each grant is written out on purpose.
--   * Row-level security is enabled and forced on every table.
--   * The app roles get SELECT only. Writes (invite, accept, remove, change role, save consent)
--     come in task 1.5 as SECURITY DEFINER functions that also write the audit log (task 1.2).
--     Until then, only the service role (seed and tests) can write.
--
-- Not in this task: audit triggers (1.2), provenance columns and version history (1.3),
-- `can_verify_med()` and onboarding (later tasks), P1 member card columns (R16).

-- ---------------------------------------------------------------------------------------------
-- Default privileges: nothing for the app roles unless granted below or in a later migration.
-- ---------------------------------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
-- PostgreSQL also gives PUBLIC execute on every new function through a database-wide default that
-- the per-schema line above cannot remove (found in review on PR #22, confirmed with a probe). This
-- line removes it for functions created by `postgres`, which is who runs our migrations. Each
-- function below still grants execute to `authenticated` on purpose.
alter default privileges for role postgres revoke execute on functions from public;

-- ---------------------------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------------------------
create type public.circle_role as enum ('owner', 'family_caregiver', 'professional_helper', 'clinician');
create type public.decision_maker_type as enum ('person', 'legal_decision_maker');
create type public.assent_status as enum ('given', 'declined', 'not_feasible', 'not_asked');

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

-- One row per sign-in user. Display names are fictional (R12.1).
create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.care_circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  time_zone text not null,
  -- Fictional data only while this is a demo (R12.1, OD-15). Removing this CHECK is a deliberate change.
  is_demo boolean not null default true check (is_demo),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  user_id uuid not null references auth.users (id),
  role public.circle_role not null,
  -- The owner's grant for helpers. Always true for owners and family caregivers (gap G7).
  can_verify_medication boolean not null default false,
  -- The owner can mark themselves away, which lets a family caregiver approve a plan (OD-33).
  is_away boolean not null default false,
  invited_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references auth.users (id),
  constraint memberships_med_grant check (
    role not in ('owner', 'family_caregiver') or can_verify_medication
  ),
  constraint memberships_removed_pair check ((removed_at is null) = (removed_by is null))
);
-- One active membership per user and circle. Removed rows stay for attribution.
create unique index memberships_one_active on public.memberships (circle_id, user_id)
  where removed_at is null;
-- Policy lookups (`is_member`, `has_role`) start from the user.
create index memberships_active_by_user on public.memberships (user_id, circle_id)
  where removed_at is null;

-- One-time invite links. No email column, and the app sends no email (OD-28).
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  role public.circle_role not null,
  -- Only a hash of the random code is stored. The code itself is shown once to the owner.
  code_hash text not null unique,
  invited_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_by uuid references auth.users (id),
  accepted_at timestamptz,
  constraint invitations_expiry_after_creation check (expires_at > created_at),
  constraint invitations_accepted_pair check ((accepted_by is null) = (accepted_at is null))
);
create index invitations_by_circle on public.invitations (circle_id, created_at desc);

-- Consent record (OD-29). AI assistance and de-identified trends are separate opt-ins, off by default.
-- The current consent is the latest row with `revoked_at is null`. Older rows stay as history.
create table public.consents (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  given_by uuid not null references auth.users (id),
  decision_maker_type public.decision_maker_type not null,
  assent_status public.assent_status not null,
  consent_date date not null,
  purpose_care_coordination boolean not null,
  purpose_personalized_guidance boolean not null,
  allow_ai_assistance boolean not null default false,
  allow_deidentified_trends boolean not null default false,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index consents_by_circle on public.consents (circle_id, consent_date desc);

-- ---------------------------------------------------------------------------------------------
-- Helper functions. SECURITY DEFINER with an empty search_path. They read `memberships` as its
-- owner, which bypasses row-level security, so policies that call them cannot recurse.
-- Every call looks up memberships live, so removal ends access on the next query (R2.5).
-- ---------------------------------------------------------------------------------------------
create function public.is_member(p_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.circle_id = p_circle_id
      and m.user_id = (select auth.uid())
      and m.removed_at is null
  );
$$;

create function public.has_role(p_circle_id uuid, p_roles public.circle_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.circle_id = p_circle_id
      and m.user_id = (select auth.uid())
      and m.removed_at is null
      and m.role = any (p_roles)
  );
$$;

-- True when the signed-in user and `p_user_id` are active members of at least one shared circle.
-- Used so members can see each other's display names and nothing else.
create function public.shares_circle_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.circle_id = mine.circle_id
    where mine.user_id = (select auth.uid())
      and mine.removed_at is null
      and theirs.user_id = p_user_id
      and theirs.removed_at is null
  );
$$;

revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.has_role(uuid, public.circle_role[]) from public, anon;
revoke all on function public.shares_circle_with(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.circle_role[]) to authenticated;
grant execute on function public.shares_circle_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Last-owner rule: a circle always keeps at least one active owner.
-- ---------------------------------------------------------------------------------------------
create function public.memberships_keep_an_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role <> 'owner' or old.removed_at is not null then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.role = 'owner' and new.removed_at is null
     and new.circle_id = old.circle_id then
    return new;
  end if;
  -- Lock the circle so two owners cannot remove each other at the same moment. If the circle is
  -- gone, this delete is the cascade from deleting the whole circle (service role only), so allow it.
  perform 1 from public.care_circles c where c.id = old.circle_id for update;
  if not found then
    return old;
  end if;
  if not exists (
    select 1 from public.memberships m
    where m.circle_id = old.circle_id
      and m.id <> old.id
      and m.role = 'owner'
      and m.removed_at is null
  ) then
    raise exception 'A care circle needs at least one owner. Add another owner first.'
      using errcode = 'P0001', hint = 'last_owner';
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.memberships_keep_an_owner() from public, anon, authenticated;

create trigger memberships_keep_an_owner
  before update of role, removed_at, circle_id or delete on public.memberships
  for each row execute function public.memberships_keep_an_owner();

-- ---------------------------------------------------------------------------------------------
-- Grants (explicit) and row-level security
-- ---------------------------------------------------------------------------------------------
revoke all on public.user_profiles, public.care_circles, public.memberships,
  public.invitations, public.consents from anon, authenticated;

grant select on public.user_profiles, public.care_circles, public.memberships,
  public.consents to authenticated;
-- The code hash is never readable by app users, not even the owner.
grant select (id, circle_id, role, invited_by, created_at, expires_at, accepted_by, accepted_at)
  on public.invitations to authenticated;

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;
alter table public.care_circles enable row level security;
alter table public.care_circles force row level security;
alter table public.memberships enable row level security;
alter table public.memberships force row level security;
alter table public.invitations enable row level security;
alter table public.invitations force row level security;
alter table public.consents enable row level security;
alter table public.consents force row level security;

-- Own profile, plus display names of people in a shared circle.
create policy user_profiles_select on public.user_profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.shares_circle_with(id)));

create policy care_circles_select on public.care_circles
  for select to authenticated
  using ((select public.is_member(id)));

-- Owner and family caregivers see the member list. A helper sees only their own active membership.
-- A removed member sees nothing, including their own old row.
create policy memberships_select on public.memberships
  for select to authenticated
  using (
    (select public.has_role(circle_id, array['owner', 'family_caregiver']::public.circle_role[]))
    or (user_id = (select auth.uid()) and removed_at is null)
  );

create policy invitations_select on public.invitations
  for select to authenticated
  using ((select public.has_role(circle_id, array['owner']::public.circle_role[])));

-- Owner only for now (matrix row "Invite, remove, roles, consent"). Guidance needs the current
-- consent flags for every member; that comes as a narrow function with the guidance task.
create policy consents_select on public.consents
  for select to authenticated
  using ((select public.has_role(circle_id, array['owner']::public.circle_role[])));
