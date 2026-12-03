-- Task 3.12 (OD-44, database half): "Prepare for the next caregiver" and the "Who is with me
-- next" card (R16).
--
-- * memberships: preferred_name, relationship_to_person and photo_placeholder_key (R16.3, R16.4).
--   Each caregiver edits only their own through save_my_member_card(). The preferred name falls
--   back to the sign-up display name. No email address is ever part of the card (Property Z).
--   Photos are fictional placeholders only (P-1): the column holds a key, never a file or a link.
-- * shift_prep_tasks: at most one optional row per shift (R16.1). The owner adds or removes it
--   (set_shift_prep). The owner, or a caregiver assigned to that shift, marks it done or "not
--   needed today", edits the friendly line and changes the lead time (update_shift_prep, R16.2,
--   R16.4, R16.5). A caregiver who is not on the shift cannot touch it. A pending task never
--   blocks a handoff (R14.10 principle), because nothing in the handoff functions refers to it.
-- * next_caregiver_card(): who works next, from the schedule, or the handoff's choice when one
--   is set (R16.3). It is a SECURITY DEFINER function, not the security_invoker view the design
--   first named: under row-level security a helper reads only their own membership row, so a view
--   would show a helper nothing. The function checks that the caller is in the circle, and
--   returns only the name, the relationship and the photo key.
-- * The friendly line is patient-adjacent free text. It never goes into the audit metadata or the
--   logs (P-4).
-- Push after 20261201011000 (task 1.14). Needs 20261201020000 (the audit actions) first.
alter table public.memberships
  add column preferred_name text
    check (preferred_name is null or length(btrim(preferred_name)) between 1 and 60),
  add column relationship_to_person text
    check (relationship_to_person is null or length(btrim(relationship_to_person)) between 1 and 60),
  add column photo_placeholder_key text
    check (photo_placeholder_key is null or photo_placeholder_key ~ '^[a-z0-9-]{1,40}$');
create type public.shift_prep_status as enum ('pending', 'done', 'not_needed');
create table public.shift_prep_tasks (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.care_circles (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  lead_minutes integer not null default 10 check (lead_minutes between 1 and 60),
  status public.shift_prep_status not null default 'pending',
  friendly_line text check (friendly_line is null or length(btrim(friendly_line)) between 1 and 200),
  completed_by uuid references auth.users (id),
  completed_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  source_type public.source_type not null,
  updated_by uuid not null references auth.users (id),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  unique (shift_id),
  constraint shift_prep_tasks_completed_pair check (
    (status = 'pending') = (completed_by is null and completed_at is null)
  )
);
create trigger shift_prep_tasks_set_provenance before insert or update on public.shift_prep_tasks
  for each row execute function public.set_provenance();
-- The shift belongs to the same circle as the row.
create function public.shift_prep_tasks_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.shifts s where s.id = new.shift_id and s.circle_id = new.circle_id) then
    raise exception 'The shift must be in the same care circle.'
      using errcode = '23514', hint = 'circle_mismatch';
  end if;
  return new;
end;
$$;
revoke all on function public.shift_prep_tasks_rules() from public, anon, authenticated;
create trigger shift_prep_tasks_links before insert or update on public.shift_prep_tasks
  for each row execute function public.shift_prep_tasks_rules();
-- ---------------------------------------------------------------------------------------------
-- save_my_member_card: a caregiver edits their own card. A blank value clears it.
-- ---------------------------------------------------------------------------------------------
create function public.save_my_member_card(
  p_circle_id uuid,
  p_preferred_name text,
  p_relationship_to_person text,
  p_photo_placeholder_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_name text := nullif(btrim(coalesce(p_preferred_name, '')), '');
  v_rel text := nullif(btrim(coalesce(p_relationship_to_person, '')), '');
  v_key text := nullif(btrim(coalesce(p_photo_placeholder_key, '')), '');
  v_id uuid;
begin
  if v_user is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member');
  end if;
  if length(coalesce(v_name, '')) > 60 or length(coalesce(v_rel, '')) > 60 then
    raise exception 'Use up to 60 characters for the name and for the relationship.'
      using errcode = '22023', hint = 'text_invalid';
  end if;
  if v_key is not null and v_key !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'Choose one of the pictures in the list.' using errcode = '22023', hint = 'photo_invalid';
  end if;
  update public.memberships
     set preferred_name = v_name, relationship_to_person = v_rel, photo_placeholder_key = v_key
   where circle_id = p_circle_id and user_id = v_user and removed_at is null
   returning id into v_id;
  -- Ids only (P-4 habit): the names themselves stay out of the audit metadata.
  perform public.write_audit(p_circle_id, 'member_card_saved', 'memberships', v_id,
    jsonb_build_object('has_name', v_name is not null, 'has_relationship', v_rel is not null,
                       'has_photo', v_key is not null));
  return jsonb_build_object('id', v_id);
end;
$$;
revoke all on function public.save_my_member_card(uuid, text, text, text) from public, anon;
grant execute on function public.save_my_member_card(uuid, text, text, text) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- set_shift_prep: the owner adds the task to a shift, or removes it (R16.1).
-- Adding it to a shift that already has one only changes the lead time.
-- ---------------------------------------------------------------------------------------------
create function public.set_shift_prep(
  p_circle_id uuid,
  p_shift_id uuid,
  p_enabled boolean,
  p_lead_minutes integer default 10
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_version integer;
begin
  if v_user is null or not public.has_role(p_circle_id, array['owner']::public.circle_role[]) then
    perform public.access_denied('not_owner');
  end if;
  if not exists (select 1 from public.shifts s where s.id = p_shift_id and s.circle_id = p_circle_id) then
    perform public.access_denied('no_shift');
  end if;
  if p_enabled is null then
    raise exception 'Choose whether the task is on or off.' using errcode = '22023', hint = 'enabled_missing';
  end if;
  if p_enabled then
    if p_lead_minutes is null or p_lead_minutes not between 1 and 60 then
      raise exception 'Choose a lead time between 1 and 60 minutes.' using errcode = '22023', hint = 'lead_invalid';
    end if;
    insert into public.shift_prep_tasks as t (circle_id, shift_id, lead_minutes, source_type)
      values (p_circle_id, p_shift_id, p_lead_minutes, 'caregiver')
      on conflict (shift_id) do update set lead_minutes = excluded.lead_minutes, version = t.version
      returning t.id, t.version into v_id, v_version;
    perform public.write_audit(p_circle_id, 'shift_prep_set', 'shift_prep_tasks', v_id,
      jsonb_build_object('enabled', true, 'lead_minutes', p_lead_minutes, 'shift_id', p_shift_id));
    return jsonb_build_object('id', v_id, 'version', v_version);
  end if;
  delete from public.shift_prep_tasks where shift_id = p_shift_id and circle_id = p_circle_id
    returning id into v_id;
  if v_id is not null then
    perform public.write_audit(p_circle_id, 'shift_prep_set', 'shift_prep_tasks', v_id,
      jsonb_build_object('enabled', false, 'shift_id', p_shift_id));
  end if;
  return jsonb_build_object('removed', v_id is not null);
end;
$$;
revoke all on function public.set_shift_prep(uuid, uuid, boolean, integer) from public, anon;
grant execute on function public.set_shift_prep(uuid, uuid, boolean, integer) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- update_shift_prep: mark it done or "not needed today", edit the friendly line, change the lead
-- time (R16.2, R16.4, R16.5). The owner, or a caregiver assigned to the shift. The whole state is
-- sent each time and checked against the version, like the other saves.
-- ---------------------------------------------------------------------------------------------
create function public.update_shift_prep(
  p_circle_id uuid,
  p_shift_id uuid,
  p_expected_version integer,
  p_status public.shift_prep_status,
  p_friendly_line text,
  p_lead_minutes integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_p public.shift_prep_tasks%rowtype;
  v_line text := nullif(btrim(coalesce(p_friendly_line, '')), '');
begin
  if v_user is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member');
  end if;
  if not (
    public.has_role(p_circle_id, array['owner']::public.circle_role[])
    or exists (select 1 from public.shift_assignments a
                where a.shift_id = p_shift_id and a.circle_id = p_circle_id and a.user_id = v_user)
  ) then
    perform public.access_denied('not_on_shift');
  end if;
  if p_status is null then
    raise exception 'Choose pending, done or not needed.' using errcode = '22023', hint = 'status_missing';
  end if;
  if length(coalesce(v_line, '')) > 200 then
    raise exception 'Write a short line, up to 200 characters.' using errcode = '22023', hint = 'line_invalid';
  end if;
  if p_lead_minutes is null or p_lead_minutes not between 1 and 60 then
    raise exception 'Choose a lead time between 1 and 60 minutes.' using errcode = '22023', hint = 'lead_invalid';
  end if;
  select * into v_p from public.shift_prep_tasks
   where shift_id = p_shift_id and circle_id = p_circle_id for update;
  if v_p.id is null then
    raise exception 'This shift has no preparation task.' using errcode = '22023', hint = 'no_prep';
  end if;
  perform public.check_version(p_expected_version, v_p.version);
  update public.shift_prep_tasks
     set status = p_status,
         friendly_line = v_line,
         lead_minutes = p_lead_minutes,
         completed_by = case when p_status = 'pending' then null
                             when v_p.status = p_status then v_p.completed_by else v_user end,
         completed_at = case when p_status = 'pending' then null
                             when v_p.status = p_status then v_p.completed_at else now() end,
         version = v_p.version
   where id = v_p.id
   returning * into v_p;
  -- No text in the audit entry (P-4): only that the line was changed.
  perform public.write_audit(p_circle_id, 'shift_prep_updated', 'shift_prep_tasks', v_p.id,
    jsonb_build_object('status', v_p.status, 'lead_minutes', v_p.lead_minutes, 'version', v_p.version));
  return jsonb_build_object('id', v_p.id, 'version', v_p.version, 'status', v_p.status);
end;
$$;
revoke all on function public.update_shift_prep(uuid, uuid, integer, public.shift_prep_status, text, integer) from public, anon;
grant execute on function public.update_shift_prep(uuid, uuid, integer, public.shift_prep_status, text, integer) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- next_caregiver_card: who works next (R16.3, R16.7). The handoff's choice wins when one is set
-- and that person is still in the circle. Otherwise it is the earliest later shift with someone
-- who is not on this shift. Returns found = false when no one is assigned yet.
-- ---------------------------------------------------------------------------------------------
create function public.next_caregiver_card(p_circle_id uuid, p_shift_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_s public.shifts%rowtype;
  v_next uuid;
  v_start timestamptz;
  v_shift uuid;
  v_source text;
  v_m public.memberships%rowtype;
begin
  if v_user is null or not public.is_member(p_circle_id) then
    perform public.access_denied('not_member');
  end if;
  select * into v_s from public.shifts where id = p_shift_id and circle_id = p_circle_id;
  if v_s.id is null then
    perform public.access_denied('no_shift');
  end if;
  select h.next_caregiver_id into v_next
    from public.handoffs h
   where h.shift_id = p_shift_id and h.circle_id = p_circle_id and h.next_caregiver_id is not null
     and exists (select 1 from public.memberships m
                  where m.circle_id = p_circle_id and m.user_id = h.next_caregiver_id and m.removed_at is null)
   order by h.created_at desc limit 1;
  if v_next is not null then
    v_source := 'handoff';
    select s2.id, s2.starts_at into v_shift, v_start
      from public.shifts s2 join public.shift_assignments a on a.shift_id = s2.id
     where s2.circle_id = p_circle_id and s2.starts_at > v_s.starts_at and a.user_id = v_next
     order by s2.starts_at, s2.id limit 1;
  else
    v_source := 'schedule';
    select a.user_id, s2.id, s2.starts_at into v_next, v_shift, v_start
      from public.shifts s2 join public.shift_assignments a on a.shift_id = s2.id
     where s2.circle_id = p_circle_id and s2.starts_at > v_s.starts_at
       and not exists (select 1 from public.shift_assignments c
                        where c.shift_id = p_shift_id and c.user_id = a.user_id)
       and exists (select 1 from public.memberships m
                    where m.circle_id = p_circle_id and m.user_id = a.user_id and m.removed_at is null)
     order by s2.starts_at, s2.id, a.user_id limit 1;
  end if;
  if v_next is null then
    return jsonb_build_object('found', false);
  end if;
  select * into v_m from public.memberships m
   where m.circle_id = p_circle_id and m.user_id = v_next and m.removed_at is null;
  return jsonb_build_object(
    'found', true,
    'source', v_source,
    'next_shift_id', v_shift,
    'starts_at', v_start,
    'preferred_name', coalesce(v_m.preferred_name,
      (select up.display_name from public.user_profiles up where up.id = v_next)),
    'relationship_to_person', v_m.relationship_to_person,
    'photo_placeholder_key', v_m.photo_placeholder_key
  );
end;
$$;
revoke all on function public.next_caregiver_card(uuid, uuid) from public, anon;
grant execute on function public.next_caregiver_card(uuid, uuid) to authenticated;
-- ---------------------------------------------------------------------------------------------
-- Access. Deny by default; every circle member reads (R16, design); writes only through the
-- functions above.
-- ---------------------------------------------------------------------------------------------
revoke all on public.shift_prep_tasks from anon, authenticated;
grant select on public.shift_prep_tasks to authenticated;
alter table public.shift_prep_tasks enable row level security;
alter table public.shift_prep_tasks force row level security;
create policy shift_prep_tasks_select on public.shift_prep_tasks for select to authenticated using (
  (select public.is_member(circle_id))
);
