-- A medication task never has a due time (S-4; Yash's decision 2026-11-27, review on #53).
--
-- A medication task is a reminder only. A set time reads as a time to give the medicine, and the
-- app never makes or suggests medication timing; that stays with the care plan and the
-- prescriber. The rule is on the table, so it holds for every writer: save_routine_template()
-- (2.2), reset_demo() (the seed), submit_intake() (2.4) and later plan suggestions. The trigger
-- gives the screen a clear hint; the CHECK is the backstop.
--
-- The hosted project had no medication task with a time (read-only check, 2026-11-27), so the
-- CHECK applies cleanly. Push after #67 (20261127073000).
create function public.task_definitions_no_medication_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_medication_related and new.due_time is not null then
    raise exception 'A medication reminder has no set time. Follow the care plan for when to give it.'
      using errcode = '23514', hint = 'medication_time_not_allowed';
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_no_medication_time() from public, anon, authenticated;
create trigger task_definitions_no_medication_time
  before insert or update of due_time, is_medication_related on public.task_definitions
  for each row execute function public.task_definitions_no_medication_time();
alter table public.task_definitions add constraint task_definitions_no_medication_time
  check (not is_medication_related or due_time is null);
