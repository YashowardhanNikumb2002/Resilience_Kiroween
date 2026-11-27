/**
 * Task 1.1 done-when: with the five-person harness, every access table returns nothing to the
 * non-member and the removed member. Also checks deny-by-default writes, the hidden invite code,
 * and the last-owner rule. The full matrix tests come in task 1.8.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
}, 30_000);

afterAll(async () => {
  await circle?.remove();
  await h?.cleanup();
});

async function rows(persona: Persona, table: string, columns = "*") {
  const { data, error } = await h.people[persona].client
    .from(table)
    .select(columns);
  expect(error).toBeNull();
  return data ?? [];
}

// Rows each person should read from the seeded circle. The removed member's own old membership
// row is hidden from them too.
const EXPECTED: Record<string, Record<Persona, number>> = {
  care_circles: {
    owner: 1,
    familyCaregiver: 1,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  memberships: {
    owner: 4,
    familyCaregiver: 4,
    professionalHelper: 1,
    nonMember: 0,
    removedMember: 0,
  },
  invitations: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
  consents: {
    owner: 1,
    familyCaregiver: 0,
    professionalHelper: 0,
    nonMember: 0,
    removedMember: 0,
  },
};

describe("access tables: who reads what (task 1.1)", () => {
  for (const [table, perPersona] of Object.entries(EXPECTED)) {
    for (const [persona, count] of Object.entries(perPersona) as [
      Persona,
      number,
    ][]) {
      it(`${table}: ${persona} reads ${count} row(s)`, async () => {
        const columns = table === "invitations" ? "id" : "*";
        expect(await rows(persona, table, columns)).toHaveLength(count);
      });
    }
  }

  it("user_profiles: active members see everyone who was ever in their circle; outsiders see only themselves (3.7, review on #22)", async () => {
    const ids = (r: unknown[]) =>
      (r as { id: string }[]).map((x) => x.id).sort();
    const active = [
      h.people.owner,
      h.people.familyCaregiver,
      h.people.professionalHelper,
    ]
      .map((p) => p.userId)
      .sort();
    // A removed member's name stays readable, so their earlier entries keep their author (R2.5).
    const everMembers = [...active, h.people.removedMember.userId].sort();
    for (const persona of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[]) {
      expect(ids(await rows(persona, "user_profiles"))).toEqual(everMembers);
    }
    for (const persona of ["nonMember", "removedMember"] as Persona[]) {
      expect(ids(await rows(persona, "user_profiles"))).toEqual([
        h.people[persona].userId,
      ]);
    }
  });

  it("a direct read of the circle by id looks the same to an outsider as a missing id (E-3)", async () => {
    const client = h.people.nonMember.client;
    const real = await client
      .from("care_circles")
      .select("id")
      .eq("id", circle.circleId);
    const missing = await client
      .from("care_circles")
      .select("id")
      .eq("id", "00000000-0000-4000-8000-000000000000");
    expect(real).toMatchObject({ data: [], error: null });
    expect(missing).toMatchObject({ data: [], error: null });
  });
});

describe("deny by default", () => {
  it("nobody can read the invite code hash, not even the owner", async () => {
    const { error } = await h.people.owner.client
      .from("invitations")
      .select("code_hash");
    expect(error?.code).toBe("42501");
  });

  it("signed-in users cannot write access tables directly, not even the owner", async () => {
    const owner = h.people.owner.client;
    const insert = await owner.from("memberships").insert({
      circle_id: circle.circleId,
      user_id: h.people.nonMember.userId,
      role: "owner",
    });
    expect(insert.error?.code).toBe("42501");
    const update = await owner
      .from("care_circles")
      .update({ name: "Renamed" })
      .eq("id", circle.circleId);
    expect(update.error?.code).toBe("42501");
    const del = await owner
      .from("consents")
      .delete()
      .eq("circle_id", circle.circleId);
    expect(del.error?.code).toBe("42501");
  });

  it("a signed-out visitor cannot read any access table", async () => {
    const anon = anonClient(h.stack);
    for (const table of Object.keys(EXPECTED).concat("user_profiles")) {
      const { data, error } = await anon.from(table).select("id");
      expect(error?.code ?? (data?.length === 0 ? "empty" : "rows")).not.toBe(
        "rows",
      );
    }
  });
});

describe("last-owner rule", () => {
  it("blocks removing or demoting the only active owner", async () => {
    const db = new pg.Client({ connectionString: h.stack.dbUrl });
    await db.connect();
    try {
      for (const change of [
        "set removed_at = now(), removed_by = user_id",
        "set role = 'family_caregiver'",
      ]) {
        await expect(
          db.query(
            `update public.memberships ${change} where circle_id = $1 and role = 'owner'`,
            [circle.circleId],
          ),
        ).rejects.toThrow(/at least one owner/);
      }
      // Moving the only owner's row to another circle would also leave this one without an owner.
      const other = await db.query(
        "insert into public.care_circles (name, time_zone) values ('Other test circle', 'UTC') returning id",
      );
      try {
        await expect(
          db.query(
            "update public.memberships set circle_id = $2 where circle_id = $1 and role = 'owner'",
            [circle.circleId, other.rows[0].id],
          ),
        ).rejects.toThrow(/at least one owner/);
      } finally {
        await db.query("delete from public.care_circles where id = $1", [
          other.rows[0].id,
        ]);
      }
      await expect(
        db.query(
          "delete from public.memberships where circle_id = $1 and role = 'owner'",
          [circle.circleId],
        ),
      ).rejects.toThrow(/at least one owner/);
    } finally {
      await db.end();
    }
  });
});
