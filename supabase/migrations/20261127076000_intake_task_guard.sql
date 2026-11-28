-- Only the owner turns on, or moves an active task into, the routine an intake made, until the
-- owner has activated it (R15.2). Replaces task_definitions_intake_owner from
-- 20261127072000_intake.sql, which watched only `is_active`: a task already active elsewhere could
-- be moved into the draft by changing `template_id`. No writer does that today, but the rule is on
-- the table so it holds for every later one (follow-up from Suchith's re-review of #66).
--
-- The rule: a task in an intake draft that is not active yet may be active only if the owner put
-- it there. The service role (no signed-in person, the seed) is not limited. Once the owner has
-- activated the routine, family caregivers edit it as any other routine.
--
-- Dated before Suchith's #48 and #49 (20261127080000), so it does not change their push order.
create or replace function public.task_definitions_intake_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_active
     and (tg_op = 'INSERT' or not old.is_active or old.template_id is distinct from new.template_id)
     and (select auth.uid()) is not null
     and exists (select 1 from public.intake_forms f
                   join public.routine_templates r on r.id = f.draft_routine_id
                  where f.draft_routine_id = new.template_id and not r.is_active)
     and not public.has_role(new.circle_id, array['owner']::public.circle_role[]) then
    raise exception 'Only the owner can turn on the routine from the intake.'
      using errcode = '42501', hint = 'owner_must_activate';
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_intake_owner() from public, anon, authenticated;
drop trigger task_definitions_intake_owner on public.task_definitions;
create trigger task_definitions_intake_owner before insert or update of is_active, template_id
  on public.task_definitions
  for each row execute function public.task_definitions_intake_owner();
