-- Task 3.3 (OD-44, R14.17): the "Did it help?" choices are calmer, about the same, more upset and
-- not sure. "Calmer" is stored as the existing `more_comfortable`, so the progress views that count
-- it stay as they are. The other three are new. A new enum value cannot be used in the same
-- transaction that adds it, so nothing here uses them.
alter type public.abc_outcome add value if not exists 'about_the_same';
alter type public.abc_outcome add value if not exists 'more_upset';
alter type public.abc_outcome add value if not exists 'not_sure';
