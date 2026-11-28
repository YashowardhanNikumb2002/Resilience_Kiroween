-- Task 3.2: changing the behavior bar is care-plan-like, so it is audited (R14.2, R14.16,
-- review on #46). In its own migration, because PostgreSQL does not allow a new enum value to be
-- used in the same transaction that adds it.
alter type public.audit_action add value if not exists 'bar_buttons_saved';
alter type public.audit_action add value if not exists 'bar_flag_decided';
