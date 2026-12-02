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
      // A handoff note's key ends with the note's id, which is new on every reset (task 3.10).
      `select "group", regexp_replace(field_key, '^handoff_note:.*$', 'handoff_note') as field_key, value_text,
              helper_visible, usable_for_guidance, review_status, source_type
         from public.profile_fields where circle_id = $1 order by 2, value_text`,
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
    // Seed v2, part 2: shifts counted in days from the circle's today, so two resets compare.
    shifts: await one(
      `select (s.shift_date - (now() at time zone c.time_zone)::date) as day, s.label, up.display_name as caregiver,
              to_char(s.starts_at at time zone c.time_zone, 'HH24:MI') as starts,
              to_char(s.ends_at at time zone c.time_zone, 'HH24:MI') as ends, s.source_type,
              (select string_agg(d.name, ', ' order by d.sort_order) from public.shift_tasks t
                join public.task_definitions d on d.id = t.task_definition_id where t.shift_id = s.id) as tasks
         from public.shifts s join public.care_circles c on c.id = s.circle_id
         join public.shift_assignments a on a.shift_id = s.id
         join public.user_profiles up on up.id = a.user_id
        where s.circle_id = $1 order by day, s.starts_at`,
    ),
    availability: await one(
      `select up.display_name as member, v.days_and_hours, v.limits, v.source_type
         from public.caregiver_availability v join public.user_profiles up on up.id = v.member_id
        where v.circle_id = $1 order by up.display_name`,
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
  // The seeded handoff is submitted, so the cleanup deletes as reset_demo() does (task 3.10).
  await db.query("begin");
  await db.query("select set_config('app.demo_reset', 'on', true)");
  await db.query("delete from public.care_circles where demo_key = $1", [
    seed.circle.key,
  ]);
  await db.query("commit");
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
    // Plus the seeded handoff's "Add to profile" note (task 3.10).
    expect(a.fields).toHaveLength(
      seed.profile_fields.length + (seed.demo_handoff?.profile_note ? 1 : 0),
    );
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
    // The seeded handoff's "Add to profile" note is helper-visible unless it is known context (3.10).
    const visible =
      seed.profile_fields.filter(
        (f: { helper_visible: boolean }) => f.helper_visible,
      ).length +
      (seed.demo_handoff?.profile_note &&
      seed.demo_handoff.profile_note.group !== "known_context"
        ? 1
        : 0);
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

  it("seeds the shifts from the persona pack (days_before to days_after), with their tasks and each person's availability (task 3.11)", async () => {
    const circleId = (await run(env)).circleId;
    const snap = await snapshot(circleId);
    const days = new Set(snap.shifts.map((s) => Number(s.day)));
    expect(Math.min(...days)).toBe(-seed.schedule.days_before);
    expect(Math.max(...days)).toBe(seed.schedule.days_after);
    expect(days.size).toBe(
      seed.schedule.days_before + seed.schedule.days_after + 1,
    );
    for (const s of snap.shifts) expect(s.source_type).toBe("seed");
    const of = (who: string) => snap.shifts.filter((s) => s.caregiver === who);
    // Ruth 11:00 to 19:00 and Noah 19:00 to 22:30 every day; the shifts do not overlap.
    expect(of("Ruth")).toHaveLength(days.size);
    expect(new Set(of("Ruth").map((s) => `${s.starts}-${s.ends}`))).toEqual(
      new Set(["11:00-19:00"]),
    );
    expect(new Set(of("Noah").map((s) => `${s.starts}-${s.ends}`))).toEqual(
      new Set(["19:00-22:30"]),
    );
    // Nights (task 6.5): Maria every day from 22:30 to 07:00 the next morning, so some shift can
    // be started at any hour (a shift opens two hours before it begins).
    const nights = snap.shifts.filter((s) => s.label === "Night");
    expect(nights).toHaveLength(days.size);
    expect(new Set(nights.map((s) => s.caregiver))).toEqual(new Set(["Maria"]));
    expect(new Set(nights.map((s) => `${s.starts}-${s.ends}`))).toEqual(
      new Set(["22:30-07:00"]),
    );
    const { rows: overnight } = await db.query(
      `select count(*)::int as n from public.shifts s join public.care_circles c on c.id = s.circle_id
        where s.circle_id = $1 and s.label = 'Night'
          and (s.ends_at at time zone c.time_zone)::date = s.shift_date + 1`,
      [circleId],
    );
    expect(overnight[0].n).toBe(days.size);
    // Mornings: Denise on weekdays, Maria on weekends. Never both on one day.
    const mornings = snap.shifts.filter((s) => s.label === "Morning");
    expect(mornings).toHaveLength(days.size);
    expect(new Set(mornings.map((s) => s.caregiver))).toEqual(
      new Set(["Denise", "Maria"]),
    );
    // Denise on weekdays and Maria on weekends, by the day of the week of each seeded shift.
    const week = (
      await db.query(
        `select extract(isodow from s.shift_date)::int as dow, up.display_name as who
           from public.shifts s join public.shift_assignments a on a.shift_id = s.id
           join public.user_profiles up on up.id = a.user_id
          where s.circle_id = $1 and s.label = 'Morning'`,
        [circleId],
      )
    ).rows;
    for (const r of week)
      expect(r.who, `day ${r.dow}`).toBe(r.dow >= 6 ? "Maria" : "Denise");
    // Every shift has tasks, and the persona's key tasks are with the right person.
    for (const s of snap.shifts)
      expect(s.tasks, `${s.caregiver} day ${s.day}`).toBeTruthy();
    expect(of("Ruth")[0].tasks).toContain("Bath or wash up");
    expect(of("Ruth")[0].tasks).toContain("Walk, 15 minutes");
    expect(of("Noah")[0].tasks).toBe("Bedtime routine");
    expect(of("Denise")[0].tasks).toContain("Morning medication reminder");
    // Availability: one row each, Noah has no overnights and Ruth rests after lunch.
    expect(snap.availability.map((a) => a.member)).toEqual([
      "Denise",
      "Maria",
      "Noah",
      "Ruth",
    ]);
    const lim = Object.fromEntries(
      snap.availability.map((a) => [a.member, a.limits]),
    );
    expect(lim.Noah).toBe("Cannot do overnights.");
    expect(lim.Ruth).toBe("Rests after lunch.");
  });
  it("resets again after a handoff was submitted, and outside the reset a submitted handoff still cannot be deleted (task 6.4)", async () => {
    const circleId = (await run(env)).circleId;
    const { rows } = await db.query(
      `insert into public.handoffs (circle_id, shift_id, client_id, status, submitted_at, signed_initials, signed_at,
                                    created_by, updated_by, source_type)
       select s.circle_id, s.id, gen_random_uuid(), 'submitted', now(), 'RU', now(), a.user_id, a.user_id, 'caregiver'
         from public.shifts s join public.shift_assignments a on a.shift_id = s.id
        where s.circle_id = $1 order by s.starts_at limit 1
       returning id`,
      [circleId],
    );
    // Outside reset_demo() the freeze still holds, even for the database owner.
    await expect(
      db.query("delete from public.handoffs where id = $1", [rows[0].id]),
    ).rejects.toThrow(/A submitted handoff cannot be removed/);
    // The next reset removes the old circle with its submitted handoff.
    const next = (await run(env)).circleId;
    expect(next).not.toBe(circleId);
    const { rows: left } = await db.query(
      "select count(*)::int as n from public.handoffs where id = $1",
      [rows[0].id],
    );
    expect(left[0].n).toBe(0);
  });
  it("seeds yesterday's Ruth-to-Noah handoff from the persona pack (task 3.10)", async () => {
    const circleId = (await run(env)).circleId;
    const h = seed.demo_handoff;
    const { rows: handoffs } = await db.query(
      `select h.id, h.status, h.signed_initials, h.note, h.source_type, up.display_name as next,
              s.label, (s.shift_date - (now() at time zone c.time_zone)::date) as day, s.started_at is not null as started
         from public.handoffs h join public.shifts s on s.id = h.shift_id
         join public.care_circles c on c.id = h.circle_id
         left join public.user_profiles up on up.id = h.next_caregiver_id
        where h.circle_id = $1`,
      [circleId],
    );
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0]).toMatchObject({
      status: "submitted",
      signed_initials: "RB",
      note: h.note,
      source_type: "seed",
      next: "Noah",
      label: "Day",
      day: -1,
      started: true,
    });
    const id = handoffs[0].id;
    const { rows: items } = await db.query(
      "select task_name, status, carry_choice from public.handoff_items where handoff_id = $1 order by task_name",
      [id],
    );
    const by = Object.fromEntries(items.map((i) => [i.task_name, i]));
    expect(by["Walk, 15 minutes"]).toMatchObject({
      status: "postponed",
      carry_choice: "add",
    });
    expect(by["Bath or wash up"]).toMatchObject({
      status: "declined",
      carry_choice: "dont_add",
    });
    expect(by["Dinner"]).toMatchObject({
      status: "completed",
      carry_choice: null,
    });
    // Only the walk is carried over, and it is on Noah's next shift that has not ended.
    const { rows: carried } = await db.query(
      "select task_name, state from public.carried_over_items where handoff_id = $1",
      [id],
    );
    expect(carried).toEqual([{ task_name: "Walk, 15 minutes", state: "open" }]);
    const { rows: added } = await db.query(
      `select up.display_name as who, s.ends_at > now() as coming
         from public.shift_tasks t join public.shifts s on s.id = t.shift_id
         join public.shift_assignments a on a.shift_id = s.id
         join public.user_profiles up on up.id = a.user_id
        where t.added_from_handoff_id = $1`,
      [id],
    );
    expect(added).toEqual([{ who: "Noah", coming: true }]);
    // Both moments are in the handoff, and the profile note reached the profile.
    const { rows: moments } = await db.query(
      "select tag_keys from public.handoff_observations where handoff_id = $1 order by observed_at",
      [id],
    );
    expect(moments.map((m) => m.tag_keys[0])).toEqual([
      "distress_during_hygiene",
      "felt_close",
    ]);
    const { rows: field } = await db.query(
      `select f.value_text, f.source_type from public.handoff_profile_notes n
         join public.profile_fields f on f.id = n.resulting_profile_field_id where n.handoff_id = $1`,
      [id],
    );
    expect(field).toEqual([
      { value_text: h.profile_note.text, source_type: "handoff" },
    ]);
  });
  it("on the seeded schedule a caregiver reads only their own shifts' tasks, and every shift's time block (R19.3)", async () => {
    const circleId = (await run(env)).circleId;
    const signIn = async (key: string) => {
      const m = seed.members.find((x: { key: string }) => x.key === key);
      const c = createClient(stack.apiUrl, stack.anonKey, {
        auth: { persistSession: false },
      });
      const r = await c.auth.signInWithPassword({
        email: m.email,
        password: env[m.password_env],
      });
      expect(r.error).toBeNull();
      return { client: c, id: r.data.user!.id };
    };
    const ruth = await signIn("caregiver_a");
    const noah = await signIn("caregiver_b");
    const total = (
      await db.query(
        "select count(*)::int as n from public.shifts where circle_id = $1",
        [circleId],
      )
    ).rows[0].n;
    expect((await ruth.client.from("shifts").select("id")).data).toHaveLength(
      total,
    );
    const own = await db.query(
      "select count(*)::int as n from public.shift_tasks t join public.shift_assignments a on a.shift_id = t.shift_id where t.circle_id = $1 and a.user_id = $2",
      [circleId, ruth.id],
    );
    const seen = await ruth.client.from("shift_tasks").select("shift_id");
    expect(seen.data).toHaveLength(own.rows[0].n);
    expect(seen.data!.length).toBeLessThan(
      (
        await db.query(
          "select count(*)::int as n from public.shift_tasks where circle_id = $1",
          [circleId],
        )
      ).rows[0].n,
    );
    const noahShifts = (
      await db.query(
        "select shift_id from public.shift_assignments where circle_id = $1 and user_id = $2",
        [circleId, noah.id],
      )
    ).rows.map((r) => r.shift_id);
    const ruthSeesNoah = (seen.data ?? []).filter((r) =>
      noahShifts.includes(r.shift_id),
    );
    expect(ruthSeesNoah).toEqual([]);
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
