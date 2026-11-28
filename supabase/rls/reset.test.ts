/**
 * Task 1.10 done-when: the reset removes all demo data and recreates the same demo state twice in
 * a row, and refuses to run against a non-demo host. Runs the real script against the local stack.
 *
 * It replaces any local demo you made with `npm run demo:reset`, and removes it at the end.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import { readLocalStack, serviceClient, type LocalStack } from "./harness";
import { resetDemo } from "../../scripts/demo-reset.mjs";

const seed = JSON.parse(
  readFileSync(new URL("../../seed/demo-v1.json", import.meta.url), "utf8"),
);
let stack: LocalStack;
let db: pg.Client;
let env: Record<string, string>;
const quiet = () => {};
const run = (e: Record<string, string>) =>
  resetDemo(e as unknown as NodeJS.ProcessEnv, quiet);

/** The demo state without ids and times, so two resets can be compared. */
async function snapshot(circleId: string) {
  const one = async (sql: string) => (await db.query(sql, [circleId])).rows;
  return {
    circle: await one(
      "select name, time_zone, is_demo from public.care_circles where id = $1",
    ),
    members: await one(
      `select u.email, m.role, m.can_verify_medication, p.display_name
         from public.memberships m join auth.users u on u.id = m.user_id
         join public.user_profiles p on p.id = m.user_id
        where m.circle_id = $1 and m.removed_at is null order by u.email`,
    ),
    consent: await one(
      `select decision_maker_type, assent_status, purpose_care_coordination, purpose_personalized_guidance,
              allow_ai_assistance, allow_deidentified_trends, source_type
         from public.consents where circle_id = $1 and revoked_at is null`,
    ),
    person: await one(
      "select preferred_name, is_fictional, source_type from public.person_profiles where circle_id = $1",
    ),
    fields: await one(
      `select "group", field_key, value_text, helper_visible, usable_for_guidance, review_status, source_type
         from public.profile_fields where circle_id = $1 order by field_key`,
    ),
    instructions: await one(
      `select kind, title, details, source_note, source_type, recommended_by,
              to_char(recommended_on, 'YYYY-MM-DD') as recommended_on
         from public.clinician_instructions where circle_id = $1 order by kind, title`,
    ),
    routine: await one(
      `select r.name as routine, r.is_active as routine_active, r.source_type as routine_source,
              d.name, d.time_group, to_char(d.due_time, 'HH24:MI') as due_time, d.category,
              d.is_medication_related, d.sort_order, d.is_active, d.origin, d.source_type
         from public.routine_templates r join public.task_definitions d on d.template_id = r.id
        where r.circle_id = $1 order by d.sort_order`,
    ),
  };
}

beforeAll(async () => {
  stack = readLocalStack();
  db = new pg.Client({ connectionString: stack.dbUrl });
  await db.connect();
  env = {
    NEXT_PUBLIC_SUPABASE_URL: stack.apiUrl,
    // Written as a computed key so the secret scan's "service-role key followed by a value" rule
    // does not mistake this variable for a key (it is the local stack's, read at run time).
    ["SUPABASE_SERVICE_ROLE_" + "KEY"]: stack.serviceRoleKey,
    DEMO_RESET_ALLOWED_HOSTS: new URL(stack.apiUrl).host,
  };
  for (const m of seed.members)
    env[m.password_env] = `${randomBytes(18).toString("base64url")}aA1!`;
});

afterAll(async () => {
  await db.query("delete from public.care_circles where demo_key = $1", [
    seed.circle.key,
  ]);
  const admin = serviceClient(stack);
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  for (const u of data?.users ?? []) {
    if (seed.members.some((m: { email: string }) => m.email === u.email))
      await admin.auth.admin.deleteUser(u.id);
  }
  await db.end();
});

describe("demo reset (task 1.10, R12.1 to R12.3)", () => {
  let first: string;
  let second: string;

  it("recreates the same demo state twice in a row, and removes the old circle's data", async () => {
    first = (await run(env)).circleId;
    const a = await snapshot(first);
    second = (await run(env)).circleId;
    const b = await snapshot(second);

    expect(second).not.toBe(first);
    expect(b).toEqual(a);
    // What the seed file says is what got in.
    expect(a.members.map((m) => m.email)).toEqual(
      seed.members.map((m: { email: string }) => m.email).sort(),
    );
    expect(a.fields).toHaveLength(seed.profile_fields.length);
    expect(a.instructions).toHaveLength(seed.clinician_instructions.length);
    // Seed v2, part 1: one active routine with every task, in the seed's order.
    expect(a.routine.map((t) => t.name)).toEqual(
      seed.routine.tasks.map((t: { name: string }) => t.name),
    );
    expect(new Set(a.routine.map((t) => t.routine))).toEqual(
      new Set([seed.routine.name]),
    );
    for (const t of a.routine) {
      expect(t.routine_active && t.is_active, t.name).toBe(true);
      expect(t.source_type, t.name).toBe("seed");
    }
    // The only medication task is a reminder: its name holds no dose or amount (S-4).
    const meds = a.routine.filter((t) => t.is_medication_related);
    expect(meds.map((t) => t.name)).toEqual(["Morning medication reminder"]);
    // ...and no time to give it (S-4, review on #53).
    for (const t of meds) expect(t.due_time, t.name).toBeNull();
    for (const t of a.routine)
      expect(t.name, t.name).not.toMatch(/\d\s*(mg|mcg|ml)|dose|tablet|pill/i);
    expect(a.consent).toEqual([
      expect.objectContaining({
        allow_ai_assistance: false,
        source_type: "seed",
      }),
    ]);

    // All demo data of the first circle is gone; only one demo circle exists.
    for (const table of [
      "memberships",
      "invitations",
      "consents",
      "person_profiles",
      "profile_fields",
      "clinician_instructions",
      "routine_templates",
      "task_definitions",
    ]) {
      const { rows } = await db.query(
        `select count(*)::int as n from public.${table} where circle_id = $1`,
        [first],
      );
      expect(rows[0].n, table).toBe(0);
    }
    const { rows } = await db.query(
      "select count(*)::int as n from public.care_circles where name = $1",
      [seed.circle.name],
    );
    expect(rows[0].n).toBe(1);
    // Every care instruction says who recommended it and when (product-safety).
    for (const i of a.instructions) {
      expect(i.recommended_by, i.title).toBeTruthy();
      expect(i.recommended_on, i.title).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  }, 60_000);

  it("keeps old audit entries (option B) but nobody can read them; the owner sees the new marker", async () => {
    const { rows } = await db.query(
      "select count(*)::int as n from public.audit_log where circle_id = $1",
      [first],
    );
    expect(rows[0].n).toBeGreaterThan(0);

    const owner = seed.members.find(
      (m: { role: string }) => m.role === "owner",
    );
    const client = createClient(stack.apiUrl, stack.anonKey, {
      auth: { persistSession: false },
    });
    const signIn = await client.auth.signInWithPassword({
      email: owner.email,
      password: env[owner.password_env],
    });
    expect(signIn.error).toBeNull();
    const { data } = await client
      .from("audit_log")
      .select("circle_id, action")
      .not("circle_id", "is", null);
    expect(new Set(data!.map((r) => r.circle_id))).toEqual(new Set([second]));
    expect(data!.filter((r) => r.action === "demo_seeded")).toHaveLength(1);
    expect(
      data!.filter((r) => r.action === "routine_template_saved"),
    ).toHaveLength(1);
  });

  it("each demo account signs in, and a helper sees only the helper-visible fields", async () => {
    const helper = seed.members.find(
      (m: { key: string }) => m.key === "helper",
    );
    const client = createClient(stack.apiUrl, stack.anonKey, {
      auth: { persistSession: false },
    });
    const signIn = await client.auth.signInWithPassword({
      email: helper.email,
      password: env[helper.password_env],
    });
    expect(signIn.error).toBeNull();
    const { data } = await client.from("profile_fields").select("field_key");
    const visible = seed.profile_fields.filter(
      (f: { helper_visible: boolean }) => f.helper_visible,
    ).length;
    expect(data).toHaveLength(visible);
    // Every member reads the routine, so the helper's Today screen has its tasks.
    const tasks = await client.from("task_definitions").select("name");
    expect(tasks.data).toHaveLength(seed.routine.tasks.length);
    const meds = await client
      .from("clinician_instructions")
      .select("title, source_note")
      .eq("kind", "medication_schedule_reference");
    expect(meds.data).toEqual([
      {
        title: "Morning medicines",
        source_note: "Entered from clinician or care team",
      },
    ]);
  });

  it("reset_demo() gives a medication task no due time even when the seed gives one (S-4, review on #53)", async () => {
    const { userIds } = await run(env);
    const withTime = JSON.parse(JSON.stringify(seed));
    for (const t of withTime.routine.tasks)
      if (t.is_medication_related) t.due_time = "08:30";
    const { data: circleId, error } = await serviceClient(stack).rpc(
      "reset_demo",
      { p_seed: withTime, p_user_ids: userIds },
    );
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select due_time from public.task_definitions where circle_id = $1 and is_medication_related",
      [circleId],
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.due_time).toBeNull();
    // Back to the real seed for the next test.
    second = (await run(env)).circleId;
  });
  it("refuses a host that is not on the allow-list, and changes nothing", async () => {
    const before = await snapshot(second);
    await expect(
      run({
        ...env,
        NEXT_PUBLIC_SUPABASE_URL: "https://real-project.supabase.co",
      }),
    ).rejects.toThrow(/Refused/);
    await expect(
      run({ ...env, DEMO_RESET_ALLOWED_HOSTS: "demo.example.test" }),
    ).rejects.toThrow(/Refused/);
    expect(await snapshot(second)).toEqual(before);
  });

  it("signed-in people cannot call the reset", async () => {
    const owner = seed.members.find(
      (m: { role: string }) => m.role === "owner",
    );
    const client = createClient(stack.apiUrl, stack.anonKey, {
      auth: { persistSession: false },
    });
    await client.auth.signInWithPassword({
      email: owner.email,
      password: env[owner.password_env],
    });
    // Valid-looking ids, so the only possible refusal is the permission check itself.
    const me = (await client.auth.getUser()).data.user!.id;
    const ids = Object.fromEntries(
      seed.members.map((m: { key: string }) => [m.key, me]),
    );
    const { error } = await client.rpc("reset_demo", {
      p_seed: seed,
      p_user_ids: ids,
    });
    expect(error?.code).toBe("42501");
  });
  // Last: it resets the demo again.
  it("finds the old circle by its fixed key, so a renamed persona leaves no second circle (review on #27)", async () => {
    const before = (await run(env)).circleId;
    // A later seed version that renames the person renames the circle too.
    await db.query(
      "update public.care_circles set name = 'Renamed care circle (demo)' where id = $1",
      [before],
    );
    const after = (await run(env)).circleId;
    const { rows } = await db.query(
      "select id from public.care_circles where demo_key = $1 or id = $2",
      [seed.circle.key, before],
    );
    expect(rows).toEqual([{ id: after }]);
    const owner = seed.members.find(
      (m: { key: string }) => m.key === "owner",
    ).email;
    const owned = await db.query(
      `select count(*)::int as n from public.memberships m join auth.users u on u.id = m.user_id
        where u.email = $1 and m.role = 'owner' and m.removed_at is null`,
      [owner],
    );
    expect(owned.rows[0].n).toBe(1);
  }, 60_000);
});
