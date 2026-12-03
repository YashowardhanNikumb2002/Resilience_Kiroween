-- Task 1.13 (OD-44, R15.8): the audit action for the end of the owner's first-time setup. A new
-- enum value cannot be used in the same transaction that adds it, so the function that writes it
-- comes in the next migration.
alter type public.audit_action add value if not exists 'owner_setup_finished';
