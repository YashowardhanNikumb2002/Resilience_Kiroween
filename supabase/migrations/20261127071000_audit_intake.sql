-- Task 2.4: submitting the intake and confirming its draft fields are audited (R2.8, R15.2).
-- In its own migration, because PostgreSQL does not allow a new enum value to be used in the
-- same transaction that adds it.
alter type public.audit_action add value if not exists 'intake_submitted';
alter type public.audit_action add value if not exists 'intake_fields_confirmed';
