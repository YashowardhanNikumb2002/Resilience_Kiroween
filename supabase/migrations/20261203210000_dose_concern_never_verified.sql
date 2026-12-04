-- Task 2.10 (R4.13, S-4): an entry that records a dose concern (unsure, missed or given twice)
-- is never a verified dose. Until now a caller could send both, and the entry would count as a
-- dose given. This trigger refuses the pair for every writer. It runs only when the concern or the
-- entry type is new or changed, so a row saved earlier is not blocked by an unrelated update.
create function public.task_entries_dose_concern_rule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.medication_concern and new.med_entry_type = 'administration_verified'
     and (tg_op = 'INSERT'
          or old.medication_concern is distinct from new.medication_concern
          or old.med_entry_type is distinct from new.med_entry_type) then
    raise exception 'An entry with a dose concern cannot also be recorded as a verified dose.'
      using errcode = '23514', hint = 'dose_concern_not_verified';
  end if;
  return new;
end;
$$;
revoke all on function public.task_entries_dose_concern_rule() from public, anon, authenticated;
create trigger task_entries_tz_dose_concern
  before insert or update on public.task_entries
  for each row execute function public.task_entries_dose_concern_rule();
