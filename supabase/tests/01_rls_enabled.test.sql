-- Fails if any table in the app schema has row-level security turned off (task 0.11, R-3).
-- Checks `public`. Add any new app schema to the list.
begin;
select plan(1);
select is(
  (select coalesce(string_agg(c.relname, ', ' order by c.relname), '')
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public') and c.relkind in ('r', 'p') and not c.relrowsecurity),
  '',
  'every table in public has row-level security on'
);
select * from finish();
rollback;
