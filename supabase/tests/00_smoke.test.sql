-- Smoke test: the local database answers. The five-person security-rule tests are Node tests in
-- supabase/rls (`npm run db:test:rls`), because they sign in through the real Auth API.
begin;
select plan(1);
select ok(true, 'the local database answers');
select * from finish();
rollback;
