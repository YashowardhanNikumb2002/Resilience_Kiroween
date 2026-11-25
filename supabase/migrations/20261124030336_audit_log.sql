-- Task 1.2: append-only audit log (requirements R2.8, R2.9, NFR-8; design "Audit").
--
-- * Entries come only from triggers and SECURITY DEFINER functions. No app role can insert,
--   update or delete rows, and a trigger rejects UPDATE, DELETE and TRUNCATE for every role,
--   including the service role and `postgres`. Limit (review on PR #16): a database superuser
--   can still disable or drop the trigger or the table. On the hosted project only Supabase holds
--   that role, so this protects against the app and our own scripts, not against the platform.
-- * `metadata` holds ids, enum values and field names only, never free text (P-4).
-- * No foreign keys: an entry outlives the circle, user or record it describes.
-- * The demo-reset exception (OI-9, still open) is not built here. It comes with `reset_demo()`.
--
-- Covered now: sign_in, member_invited, invite_accepted, member_removed, role_changed,
-- consent_changed. The other actions are in the enum already and get their triggers or function
-- calls with the tables they belong to (see tasks.md, task 1.2).

create type public.audit_action as enum (
  'sign_in',
  'member_invited',
  'invite_accepted',
  'member_removed',
  'role_changed',
  'consent_changed',
  'profile_edited',
  'clinician_instruction_edited',
  'medication_administration_verified',
  'handoff_submitted',
  'handoff_read',
  'carried_over_closed',
  'handoff_profile_note_saved',
  'handoff_profile_note_decided',
  'guidance_requested',
  'suggestion_accepted',
  'suggestion_rejected',
  'routine_template_saved',
  'doctor_visit_confirmed'
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  -- Null for events that belong to no circle (sign-in).
  circle_id uuid,
  -- Null when the change was made by the service role (seed, reset, tests), not a signed-in person.
  actor_id uuid,
  action public.audit_action not null,
  record_table text,
  record_id uuid,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);
create index audit_log_by_circle_time on public.audit_log (circle_id, occurred_at desc);
create index audit_log_by_circle_action on public.audit_log (circle_id, action);
create index audit_log_by_actor on public.audit_log (actor_id, occurred_at desc)
  where circle_id is null;

-- ---------------------------------------------------------------------------------------------
-- Append-only, for every role.
-- ---------------------------------------------------------------------------------------------
create function public.audit_log_is_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Audit entries cannot be changed or deleted.'
    using errcode = 'P0001', hint = 'audit_append_only';
end;
$$;
revoke all on function public.audit_log_is_append_only() from public, anon, authenticated;

create trigger audit_log_no_update_or_delete
  before update or delete on public.audit_log
  for each row execute function public.audit_log_is_append_only();
create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_is_append_only();

-- ---------------------------------------------------------------------------------------------
-- The only writer. Called by the triggers below and by later SECURITY DEFINER functions.
-- No app role may call it directly, so a client can never choose what an entry says.
-- ---------------------------------------------------------------------------------------------
create function public.write_audit(
  p_circle_id uuid,
  p_action public.audit_action,
  p_record_table text,
  p_record_id uuid,
  p_metadata jsonb default '{}'::jsonb,
  p_actor_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (circle_id, actor_id, action, record_table, record_id, metadata)
  values (
    p_circle_id,
    coalesce(p_actor_id, (select auth.uid())),
    p_action,
    p_record_table,
    p_record_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
$$;
revoke all on function public.write_audit(uuid, public.audit_action, text, uuid, jsonb, uuid)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Triggers on the access tables (task 1.1).
-- ---------------------------------------------------------------------------------------------
create function public.audit_invitations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit(new.circle_id, 'member_invited', 'invitations', new.id,
      jsonb_build_object('role', new.role), new.invited_by);
  elsif old.accepted_at is null and new.accepted_at is not null then
    perform public.write_audit(new.circle_id, 'invite_accepted', 'invitations', new.id,
      jsonb_build_object('role', new.role, 'accepted_by', new.accepted_by), new.accepted_by);
  end if;
  return null;
end;
$$;

create function public.audit_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Two separate checks, so one update that removes a member and changes the role writes both
  -- entries (review on PR #16).
  if old.removed_at is null and new.removed_at is not null then
    perform public.write_audit(new.circle_id, 'member_removed', 'memberships', new.id,
      jsonb_build_object('user_id', new.user_id, 'role', new.role), new.removed_by);
  end if;
  if old.role is distinct from new.role then
    perform public.write_audit(new.circle_id, 'role_changed', 'memberships', new.id,
      jsonb_build_object('user_id', new.user_id, 'from', old.role, 'to', new.role));
  end if;
  return null;
end;
$$;

create function public.audit_consents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.write_audit(new.circle_id, 'consent_changed', 'consents', new.id,
      jsonb_build_object(
        'change', 'recorded',
        'purpose_care_coordination', new.purpose_care_coordination,
        'purpose_personalized_guidance', new.purpose_personalized_guidance,
        'allow_ai_assistance', new.allow_ai_assistance,
        'allow_deidentified_trends', new.allow_deidentified_trends),
      new.given_by);
  elsif old.revoked_at is null and new.revoked_at is not null then
    perform public.write_audit(new.circle_id, 'consent_changed', 'consents', new.id,
      jsonb_build_object('change', 'revoked'));
  end if;
  return null;
end;
$$;

-- A new row in auth.sessions is a sign-in. No IP address or browser details are copied.
-- This runs inside the sign-in itself, so a failure here must never block someone from signing
-- in (review on PR #16). If the entry cannot be written, the sign-in goes ahead without it, and
-- a warning with only the error code goes to the database log, so the gap leaves a trace
-- (decided by Yash 2026-11-24, option A).
create function public.audit_sign_in()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform public.write_audit(null, 'sign_in', 'auth.sessions', new.id, '{}'::jsonb, new.user_id);
  exception when others then
    raise warning 'sign_in audit entry not written (sqlstate %)', sqlstate;
  end;
  return null;
end;
$$;

revoke all on function public.audit_invitations() from public, anon, authenticated;
revoke all on function public.audit_memberships() from public, anon, authenticated;
revoke all on function public.audit_consents() from public, anon, authenticated;
revoke all on function public.audit_sign_in() from public, anon, authenticated;

create trigger audit_invitations
  after insert or update of accepted_at on public.invitations
  for each row execute function public.audit_invitations();
create trigger audit_memberships
  after update of role, removed_at on public.memberships
  for each row execute function public.audit_memberships();
create trigger audit_consents
  after insert or update of revoked_at on public.consents
  for each row execute function public.audit_consents();
create trigger audit_sign_in
  after insert on auth.sessions
  for each row execute function public.audit_sign_in();

-- ---------------------------------------------------------------------------------------------
-- Read access (R2.9): the owner reads the circle's log. A person reads their own sign-ins.
-- ---------------------------------------------------------------------------------------------
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

alter table public.audit_log enable row level security;
alter table public.audit_log force row level security;

create policy audit_log_select on public.audit_log
  for select to authenticated
  using (
    (circle_id is not null
      and (select public.has_role(circle_id, array['owner']::public.circle_role[])))
    or (circle_id is null and actor_id = (select auth.uid()))
  );
