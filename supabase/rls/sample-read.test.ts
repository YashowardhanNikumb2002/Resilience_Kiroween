/**
 * Task 0.11 done-when: one sample read per person; the non-member and the removed member get
 * no rows.
 *
 * TEMPORARY FIXTURE. There are no app tables yet, so this test creates two small tables and
 * one membership check for the length of the run and drops them afterwards. When task 1.1
 * adds care circles and memberships, point these reads at the real tables and delete the
 * fixture.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { createHarness, type Harness, type Persona } from "./harness";

const FIXTURE_SQL = `
  drop table if exists public.rls_harness_rows, public.rls_harness_members cascade;
  drop function if exists public.rls_harness_is_member();

  create table public.rls_harness_members (
    user_id uuid primary key,
    removed_at timestamptz
  );
  alter table public.rls_harness_members enable row level security;

  create table public.rls_harness_rows (
    id serial primary key,
    body text not null
  );
  alter table public.rls_harness_rows enable row level security;

  -- Same shape as the design's is_member(): reads memberships live, so removal ends access at once.
  create function public.rls_harness_is_member() returns boolean
    language sql stable security definer set search_path = ''
    as $$ select exists (
      select 1 from public.rls_harness_members m
      where m.user_id = (select auth.uid()) and m.removed_at is null
    ) $$;
  revoke all on function public.rls_harness_is_member() from public, anon;
  grant execute on function public.rls_harness_is_member() to authenticated;

  revoke all on public.rls_harness_rows, public.rls_harness_members from anon, authenticated;
  grant select on public.rls_harness_rows to authenticated;
  create policy members_read on public.rls_harness_rows
    for select to authenticated using ((select public.rls_harness_is_member()));

  insert into public.rls_harness_rows (body) values ('Fictional sample row');
  notify pgrst, 'reload schema';
`;

const DROP_SQL = `
  drop table if exists public.rls_harness_rows, public.rls_harness_members cascade;
  drop function if exists public.rls_harness_is_member();
  notify pgrst, 'reload schema';
`;

let harness: Harness;
let db: pg.Client;

async function waitForTable(h: Harness) {
  for (let i = 0; i < 50; i++) {
    const { error } = await h.people.owner.client
      .from("rls_harness_rows")
      .select("id")
      .limit(1);
    if (!error) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("The API did not see the fixture table in time.");
}

beforeAll(async () => {
  harness = await createHarness();
  db = new pg.Client({ connectionString: harness.stack.dbUrl });
  await db.connect();
  await db.query(FIXTURE_SQL);
  const members: Persona[] = [
    "owner",
    "familyCaregiver",
    "professionalHelper",
    "removedMember",
  ];
  for (const p of members) {
    await db.query(
      "insert into public.rls_harness_members (user_id) values ($1)",
      [harness.people[p].userId],
    );
  }
  // Removed while signed in: the session stays, but it must grant nothing (R2.5).
  await db.query(
    "update public.rls_harness_members set removed_at = now() where user_id = $1",
    [harness.people.removedMember.userId],
  );
  await waitForTable(harness);
}, 30_000);

afterAll(async () => {
  await db?.query(DROP_SQL).catch(() => {});
  await db?.end();
  await harness?.cleanup();
});

describe("security-rule harness: sample read (task 0.11)", () => {
  const expected: Record<Persona, number> = {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  };

  for (const [persona, rows] of Object.entries(expected) as [
    Persona,
    number,
  ][]) {
    it(`${persona} reads ${rows} row(s) with a real signed-in token`, async () => {
      const { data, error } = await harness.people[persona].client
        .from("rls_harness_rows")
        .select("id, body");
      expect(error).toBeNull();
      expect(data).toHaveLength(rows);
    });
  }

  it("the signed-in tokens are real and belong to each person", async () => {
    for (const p of Object.values(harness.people)) {
      const { data } = await p.client.auth.getUser();
      expect(data.user?.id).toBe(p.userId);
    }
  });
});
