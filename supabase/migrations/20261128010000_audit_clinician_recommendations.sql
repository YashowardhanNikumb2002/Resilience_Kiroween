-- Task 2.5: adding and deciding a clinician-recommended item are audited (R13.3; design
-- "clinician_recommendations"). In their own migration, because PostgreSQL does not allow a new
-- enum value to be used in the same transaction that adds it.
alter type public.audit_action add value if not exists 'clinician_recommendation_added';
alter type public.audit_action add value if not exists 'clinician_recommendation_decided';
