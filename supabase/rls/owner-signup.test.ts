/**
 * Task 1.4b (OD-40, P1, proposed): owner sign-up and create_circle(). Sign-ups go through the
 * real Auth API, so the Before User Created hook runs as it will for a visitor.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
  createHarness,
  serviceClient,
  testPassword,
  type Harness,
} from "./harness";

let h: Harness;
let db: pg.Client;
const made: string[] = [];
const PASSWORD = testPassword();
// The database switch (owner_signup_settings()) is on since 20261203200000 (it was off in
// 20261128030000). These tests make sure it is on, switch it off where a test needs that, and leave
// it on after, as the migrations do. Only this file signs up owners, so nothing else sees it.
async function setOwnerSignup(on: boolean) {
  await db.query(
    `create or replace function public.owner_signup_settings()
     returns table (allow_owner_signup boolean) language sql stable set search_path = ''
     as $$ select ${on} $$`,
  );
}
const email = (tag: string) =>
  `owner-${tag}-${randomBytes(4).toString("hex")}@example.test`;

async function signUpOwner(tag: string, data: Record<string, unknown> = {}) {
  const client = anonClient(h.stack);
  const result = await client.auth.signUp({
    email: email(tag),
    password: PASSWORD,
    options: { data: { signup_kind: "owner", ...data } },
  });
  if (result.data.user?.id) made.push(result.data.user.id);
  return { client, ...result };
}

beforeAll(async () => {
  h = await createHarness();
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  await setOwnerSignup(true);
}, 30_000);

afterAll(async () => {
  const admin = serviceClient(h.stack);
  if (made.length) {
    await admin.from("care_circles").delete().in("created_by", made);
  }
  for (const id of made) await admin.auth.admin.deleteUser(id);
  await setOwnerSignup(true);
  await db?.end();
  await h?.cleanup();
});

describe("owner sign-up (OD-40)", () => {
  it("creates an account with a profile row and no circle, and no access to any record", async () => {
    const { client, data, error } = await signUpOwner("ok", {
      display_name: "Maria Test",
    });
    expect(error).toBeNull();
    expect(data.session).not.toBeNull();
    const profile = await db.query(
      "select display_name from public.user_profiles where id = $1",
      [data.user!.id],
    );
    expect(profile.rows).toEqual([{ display_name: "Maria Test" }]);
    const members = await db.query(
      "select 1 from public.memberships where user_id = $1",
      [data.user!.id],
    );
    expect(members.rows).toHaveLength(0);
    const circles = await client.from("care_circles").select("id");
    expect(circles.data).toEqual([]);
  });

  it("still refuses a sign-up with no invite code and no owner marker", async () => {
    const address = email("none");
    const { error } = await anonClient(h.stack).auth.signUp({
      email: address,
      password: PASSWORD,
    });
    expect(error?.status).toBe(403);
    const { rows } = await db.query(
      "select 1 from auth.users where email = $1",
      [address],
    );
    expect(rows).toHaveLength(0);
  });

  it("the owner marker grants nothing else: another marker value is refused", async () => {
    const { error } = await signUpOwner("other", { signup_kind: "admin" });
    expect(error?.status).toBe(403);
  });
});

describe("the owner sign-up switch (review on #40)", () => {
  it("while the switch is off, owner sign-up is refused", async () => {
    await setOwnerSignup(false);
    try {
      const refused = await signUpOwner("off");
      expect(refused.error?.status).toBe(403);
      const { rows } = await db.query(
        "select 1 from auth.users where email = $1",
        [refused.data.user?.email ?? "none"],
      );
      expect(rows).toHaveLength(0);
    } finally {
      await setOwnerSignup(true);
    }
  });
  it("create_circle() is refused with its own hint while the switch is off", async () => {
    const { client, data } = await signUpOwner("late-off");
    await setOwnerSignup(false);
    try {
      const { error } = await client.rpc("create_circle", {
        p_name: "x",
        p_time_zone: "UTC",
      });
      expect(error?.hint).toBe("owner_signup_off");
    } finally {
      await setOwnerSignup(true);
    }
    const { rows } = await db.query(
      "select 1 from public.care_circles where created_by = $1",
      [data.user!.id],
    );
    expect(rows).toHaveLength(0);
  });
  it("nobody can read the switch directly", async () => {
    const { client } = await signUpOwner("peek");
    const { error } = await client.rpc("owner_signup_settings");
    expect(error).not.toBeNull();
    const anon = await anonClient(h.stack).rpc("owner_signup_settings");
    expect(anon.error).not.toBeNull();
  });
});
describe("create_circle()", () => {
  it("creates the circle, the owner membership and an audit entry in one call", async () => {
    const { client, data } = await signUpOwner("circle");
    const userId = data.user!.id;
    const made1 = await client.rpc("create_circle", {
      p_name: "My care circle",
      p_time_zone: "America/New_York",
    });
    expect(made1.error).toBeNull();
    const circleId = made1.data as string;
    const row = await db.query(
      "select m.role, m.can_verify_medication, c.created_by, c.is_demo from public.memberships m join public.care_circles c on c.id = m.circle_id where m.circle_id = $1",
      [circleId],
    );
    expect(row.rows).toEqual([
      {
        role: "owner",
        can_verify_medication: true,
        created_by: userId,
        is_demo: true,
      },
    ]);
    // The new owner reads the circle and the audit entry. The entry holds no circle name.
    const seen = await client.from("care_circles").select("id");
    expect(seen.data).toEqual([{ id: circleId }]);
    const audit = await client
      .from("audit_log")
      .select("action, actor_id, metadata")
      .eq("circle_id", circleId);
    expect(audit.data).toEqual([
      {
        action: "circle_created",
        actor_id: userId,
        metadata: { time_zone: "America/New_York" },
      },
    ]);
  });

  it("allows one circle per account", async () => {
    const { client } = await signUpOwner("twice");
    const args = { p_name: "First", p_time_zone: "UTC" };
    expect((await client.rpc("create_circle", args)).error).toBeNull();
    const second = await client.rpc("create_circle", args);
    expect(second.error?.hint).toBe("circle_limit");
  });

  it("two calls at the same moment make one circle, and the rest get circle_limit", async () => {
    const { client, data } = await signUpOwner("race");
    const args = { p_name: "Race", p_time_zone: "UTC" };
    const results = await Promise.all(
      Array.from({ length: 6 }, () => client.rpc("create_circle", args)),
    );
    expect(results.filter((r) => !r.error)).toHaveLength(1);
    for (const r of results.filter((r) => r.error)) {
      expect(r.error?.hint).toBe("circle_limit");
    }
    const { rows } = await db.query(
      "select 1 from public.care_circles where created_by = $1",
      [data.user!.id],
    );
    expect(rows).toHaveLength(1);
  });
  it("refuses an empty or long name and an unknown time zone, and creates nothing", async () => {
    const { client, data } = await signUpOwner("bad");
    const bad = [
      { p_name: "   ", p_time_zone: "UTC", hint: "circle_name_invalid" },
      {
        p_name: "x".repeat(81),
        p_time_zone: "UTC",
        hint: "circle_name_invalid",
      },
      { p_name: "Ok", p_time_zone: "Mars/Base", hint: "time_zone_invalid" },
    ];
    for (const { hint, ...args } of bad) {
      expect((await client.rpc("create_circle", args)).error?.hint).toBe(hint);
    }
    const { rows } = await db.query(
      "select 1 from public.care_circles where created_by = $1",
      [data.user!.id],
    );
    expect(rows).toHaveLength(0);
  });

  it("is refused for a signed-out visitor", async () => {
    const { error } = await anonClient(h.stack).rpc("create_circle", {
      p_name: "x",
      p_time_zone: "UTC",
    });
    expect(error).not.toBeNull();
  });

  it("a client cannot insert circle or membership rows directly", async () => {
    const { client, data } = await signUpOwner("direct");
    const circle = await client
      .from("care_circles")
      .insert({ name: "x", time_zone: "UTC", created_by: data.user!.id });
    expect(circle.error).not.toBeNull();
    const membership = await client.from("memberships").insert({
      circle_id: crypto.randomUUID(),
      user_id: data.user!.id,
      role: "owner",
    });
    expect(membership.error).not.toBeNull();
  });

  it("an owner of one circle cannot see another new owner's circle", async () => {
    const a = await signUpOwner("a");
    const b = await signUpOwner("b");
    const args = { p_name: "Mine", p_time_zone: "UTC" };
    const circleA = (await a.client.rpc("create_circle", args)).data as string;
    await b.client.rpc("create_circle", args);
    const seen = await b.client.from("care_circles").select("id");
    expect(seen.data?.map((r) => r.id)).not.toContain(circleA);
    expect(seen.data).toHaveLength(1);
  });
});
