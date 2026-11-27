-- Nishita removed the "choices offered" progress tile on 2026-11-25 (#42, design OI-14 closed).
-- Task 2.1 had added the optional `task_entries.choices_offered` column for that tile. Nothing
-- reads or writes it, so it is dropped. Older history snapshots in record_versions keep the key,
-- which the history display ignores (design "History approach").
alter table public.task_entries drop column choices_offered;
