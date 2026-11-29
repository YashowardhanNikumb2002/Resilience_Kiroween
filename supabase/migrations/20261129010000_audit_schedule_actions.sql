-- Task 3.11 (OD-44): audit actions for the schedule. A new enum value cannot be used in the same
-- transaction that adds it, so the functions that write them come in the next migration.
alter type public.audit_action add value if not exists 'shift_tasks_saved';
alter type public.audit_action add value if not exists 'schedule_suggested';
alter type public.audit_action add value if not exists 'schedule_suggestion_closed';
