-- Task 1.10, part 1: the audit action for the reset's marker entry. The function itself is in the
-- next migration, because PostgreSQL does not allow a new enum value to be used in the same
-- transaction that adds it.
alter type public.audit_action add value if not exists 'demo_seeded';
