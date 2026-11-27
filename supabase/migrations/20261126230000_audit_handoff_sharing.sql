-- Task 3.7: the owner's choice of which handoff sections helpers see (OI-3) is audited. In its
-- own migration, because PostgreSQL does not allow a new enum value to be used in the same
-- transaction that adds it.
alter type public.audit_action add value if not exists 'handoff_sharing_changed';
