-- Clinician-recommended items (task 2.5) and extra details on tasks (proposed task 2.11, R4.18
-- proposed; review on #115): refuse a diagnosis or a stage in an item's details when the item is
-- added or edited, not only when it is confirmed.
--
-- Why: confirming an item copies its details into a new task (decide_clinician_recommendation()).
-- The task's own check (20261201076000) refuses a diagnosis or a stage, but adding an item checked
-- only medication words. So "moderate dementia" was accepted as an item and then refused at
-- Confirm, and the owner could not edit the details there. Refusing at the start keeps Confirm
-- from failing on this rule and tells the writer while they can still fix the text (S-4, S-13).
--
-- How: a small trigger on the table, so it covers every writer and no function is copied again
-- (#131). It uses the same mentions_diagnosis() word check as the task trigger, so the two rules
-- cannot differ. It runs only when the details change, so a row already stored is not blocked from
-- an unrelated update. The hint is the same one the routine editor uses (diagnosis_words).
create function public.clinician_recommendations_details_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.details is not null and (tg_op = 'INSERT' or new.details is distinct from old.details) then
    if public.mentions_diagnosis(new.details) then
      raise exception 'A diagnosis or a stage does not belong in the details.'
        using errcode = '22023', hint = 'diagnosis_words';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.clinician_recommendations_details_rules() from public, anon, authenticated;
create trigger clinician_recommendations_details_rules before insert or update on public.clinician_recommendations
  for each row execute function public.clinician_recommendations_details_rules();
