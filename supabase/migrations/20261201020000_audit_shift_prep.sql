-- Task 3.12 (OD-44, R16): audit actions for the handoff preparation task and the caregiver's own
-- card. A new enum value cannot be used in the same transaction that adds it, so the functions
-- that write them come in the next migration.
alter type public.audit_action add value if not exists 'shift_prep_set';
alter type public.audit_action add value if not exists 'shift_prep_updated';
alter type public.audit_action add value if not exists 'member_card_saved';
