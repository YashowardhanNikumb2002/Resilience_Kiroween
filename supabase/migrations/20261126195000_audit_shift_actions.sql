-- Task 3.6, after Suchith's review of #47: saving and starting a shift are audited. In their own
-- migration, because PostgreSQL does not allow a new enum value to be used in the same
-- transaction that adds it.
alter type public.audit_action add value if not exists 'shift_saved';
alter type public.audit_action add value if not exists 'shift_started';
