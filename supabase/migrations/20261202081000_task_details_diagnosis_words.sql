-- Extra details on tasks (proposed task 2.11, R4.18 proposed; review on #115): also refuse a
-- diagnosis or a stage, not only medication words. The details show with the task to every member
-- of the care circle, helpers too, and the product never states or implies a diagnosis or a
-- disease stage (product safety, S-4 and S-13 in requirements section 8.2).
--
-- * mentions_diagnosis(): a short word check, like mentions_medication(). It refuses "diagnosis"
--   and "diagnosed", "prognosis", a numbered stage ("stage 3", "stage II"), a named stage ("late
--   stage", "end-stage", "final stage") and a severity with dementia or Alzheimer's ("moderate
--   dementia"). It does not refuse the word "stage" on its own ("stage the clothes") or "dementia"
--   on its own. The list is a proposal for Yash to review.
-- * task_definitions_details_rules() is redefined from 20261202080000 with this one check added,
--   hint 'diagnosis_words'. It still runs only when the details change.
-- * The intake autosave (check_intake_answers(), in 20261202080000) calls mentions_diagnosis() too,
--   so a diagnosis typed in the intake's first routine is refused at once and not when the intake
--   is sent. That function exists only once this file has run; plpgsql looks it up at call time.
create function public.mentions_diagnosis(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_text, '') ~* '(\m(diagnos\w*|prognos\w*)\M|\mstage\s*([0-9]+|i{1,3}|iv|v|vi{1,2})\M|\m(early|mid|middle|late|final|end)[- ]?stages?\M|\m(mild|moderate|severe|advanced)\s+(dementia|alzheimer\w*)\M)';
$$;
revoke all on function public.mentions_diagnosis(text) from public, anon, authenticated;

create or replace function public.task_definitions_details_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.details is not null and (tg_op = 'INSERT' or new.details is distinct from old.details) then
    if length(new.details) > 2000 then
      raise exception 'Extra details can be up to 2000 characters.' using errcode = '22023', hint = 'task_details_too_long';
    end if;
    if public.mentions_medication(new.details) then
      raise exception 'Medication information belongs in Care instructions, entered from the care team.'
        using errcode = '22023', hint = 'medication_words';
    end if;
    if public.mentions_diagnosis(new.details) then
      raise exception 'A diagnosis or a stage does not belong in the extra details.'
        using errcode = '22023', hint = 'diagnosis_words';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.task_definitions_details_rules() from public, anon, authenticated;
