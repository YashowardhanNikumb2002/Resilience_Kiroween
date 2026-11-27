-- Task 2.2, after Suchith's review of #45: removing a verified dose is audited under its own
-- action. In its own migration, because PostgreSQL does not allow a new enum value to be used
-- in the same transaction that adds it.
alter type public.audit_action add value if not exists 'medication_verification_removed';
