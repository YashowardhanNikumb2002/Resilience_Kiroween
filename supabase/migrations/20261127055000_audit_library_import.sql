-- Task 4.2: each library import is audited (review on #55: "the service role can edit approved
-- rows with no audit"). In its own migration, because PostgreSQL does not allow a new enum value
-- to be used in the same transaction that adds it.
alter type public.audit_action add value if not exists 'library_imported';
