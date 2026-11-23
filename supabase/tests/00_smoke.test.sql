-- Placeholder test so `npm run db:test` has something to run. Task 0.11 replaces it with the
-- five-person security-rule tests (owner, family caregiver, helper, non-member, removed member).
begin;
select plan(1);
select ok(true, 'the local database answers');
select * from finish();
rollback;
