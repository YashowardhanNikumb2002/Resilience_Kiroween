-- Task 1.14 (OD-44, R20): the audit action for the owner's access settings. A new enum value cannot
-- be used in the same transaction that adds it, so the function that writes it comes in the next
-- migration.
alter type public.audit_action add value if not exists 'member_access_changed';
