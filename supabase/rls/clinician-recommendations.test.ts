/**
 * Task 2.5: clinician-recommended items (R13.1 to R13.8, property 17 / Q).
 * Done when: a proposed or declined item never appears in the plan, a helper cannot add one, and
 * an insert of the medication kind is rejected for every role.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const rpc = (persona: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[persona].client.rpc(fn, args);
async function must(
  persona: Persona,
  fn: string,
  args: Record<string, unknown>,
) {
  const { data, error } = await rpc(persona, fn, args);
  if (error)
    throw new Error(`${fn} as ${persona}: ${error.message} (${error.hint})`);
  return data;
}
type Rec = {
  id: string;
  version: number;
  status: string;
  task_definition_id?: string | null;
};
const add = (
  persona: Persona,
  over: Record<string, unknown> = {},
): Promise<Rec> =>
  must(persona, "add_clinician_recommendation", {
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_kind: "activity",
    p_title: "Listen to music after lunch",
    p_details: "Big band songs he knows.",
    p_clinician_name: "Dr. Rivera (fictional)",
    p_recommended_on: "2026-11-20",
    ...over,
  }) as Promise<Rec>;
const decide = (
  persona: Persona,
  r: Rec,
  decision: string,
  over: Record<string, unknown> = {},
) =>
  rpc(persona, "decide_clinician_recommendation", {
    p_recommendation_id: r.id,
    p_decision: decision,
    p_expected_version: r.version,
    p_time_group: decision === "confirm" ? "afternoon" : null,
    ...over,
  });
/** Tasks that came from a recommendation, as the database sees them (no role filter). */
const recommendedTasks = async () =>
  (
    await db.query(
      "select id, name from public.task_definitions where circle_id = $1 and origin = 'clinician_recommendation' order by created_at",
      [circle.circleId],
    )
  ).rows as { id: string; name: string }[];
const audits = async (action: string) =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where circle_id = $1 and action = $2",
        [circle.circleId, action],
      )
    ).rows[0].count,
  );

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("adding an item (R13.1, R13.2)", () => {
  it("owners and family caregivers add a proposed item; a helper and outsiders cannot (done-when)", async () => {
    const before = await audits("clinician_recommendation_added");
    for (const p of ["owner", "familyCaregiver"] as Persona[]) {
      const r = await add(p);
      expect(r.status, p).toBe("proposed");
    }
    expect(await audits("clinician_recommendation_added")).toBe(before + 2);
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(p, "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "activity",
        p_title: "x",
        p_details: null,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
  it("saves with the same client_id at the same time return one item and no error (review on #69)", async () => {
    const args = {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_kind: "activity",
      p_title: "Sing together after lunch",
      p_details: null,
      p_clinician_name: "Dr. Rivera (fictional)",
      p_recommended_on: "2026-11-20",
    };
    const results = await Promise.all(
      [1, 2, 3, 4].map(() =>
        rpc("owner", "add_clinician_recommendation", args),
      ),
    );
    for (const r of results) expect(r.error).toBeNull();
    expect(new Set(results.map((r) => (r.data as Rec).id)).size).toBe(1);
  });
  it("a removed member can neither add nor read items (review on #69)", async () => {
    const r = await add("owner", { p_title: "Seen only by members" });
    const { error } = await rpc(
      "removedMember",
      "add_clinician_recommendation",
      {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "activity",
        p_title: "x",
        p_details: null,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      },
    );
    expect(error?.message).toBe("You don't have access.");
    const read = await h.people.removedMember.client
      .from("clinician_recommendations")
      .select("id")
      .eq("id", r.id);
    expect(read.data).toEqual([]);
  });
  it("stores the clinician, the date and who entered it; the audit entry holds the kind only", async () => {
    const r = await add("familyCaregiver", { p_kind: "exercise" });
    const { rows } = await db.query(
      "select clinician_name, recommended_on::text as on, created_by, source_type from public.clinician_recommendations where id = $1",
      [r.id],
    );
    expect(rows[0]).toEqual({
      clinician_name: "Dr. Rivera (fictional)",
      on: "2026-11-20",
      created_by: h.people.familyCaregiver.userId,
      source_type: "clinician_recommendation",
    });
    const audit = await db.query(
      "select metadata from public.audit_log where record_id = $1 and action = 'clinician_recommendation_added'",
      [r.id],
    );
    expect(audit.rows[0].metadata).toEqual({ kind: "exercise" });
  });
  it("a retried add returns the same item, and only to the person who added it", async () => {
    const args = {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_kind: "activity",
      p_title: "Short walk",
      p_details: null,
      p_clinician_name: "Dr. Rivera (fictional)",
      p_recommended_on: "2026-11-20",
    };
    const a = (await must(
      "owner",
      "add_clinician_recommendation",
      args,
    )) as Rec;
    const b = (await must(
      "owner",
      "add_clinician_recommendation",
      args,
    )) as Rec;
    expect(b.id).toBe(a.id);
    const other = await rpc(
      "familyCaregiver",
      "add_clinician_recommendation",
      args,
    );
    expect(other.error?.message).toBe("You don't have access.");
  });
  it("needs a name, who recommended it and a date that is not in the future", async () => {
    const hint = async (over: Record<string, unknown>) =>
      (
        await rpc("owner", "add_clinician_recommendation", {
          p_circle_id: circle.circleId,
          p_client_id: randomUUID(),
          p_kind: "activity",
          p_title: "Short walk",
          p_details: null,
          p_clinician_name: "Dr. Rivera (fictional)",
          p_recommended_on: "2026-11-20",
          ...over,
        })
      ).error?.hint;
    expect(await hint({ p_title: "  " })).toBe("title_required");
    expect(await hint({ p_clinician_name: "" })).toBe("recommender_missing");
    expect(await hint({ p_recommended_on: null })).toBe("recommender_missing");
    expect(await hint({ p_recommended_on: "2099-01-01" })).toBe(
      "recommended_on_future",
    );
    expect(await hint({ p_kind: null })).toBe("kind_required");
  });
  it("medication information is refused in the other kinds; it belongs in Care instructions (S-4)", async () => {
    for (const over of [
      { p_title: "Give the pills with lunch" },
      { p_details: "Take 5 mg before the walk." },
      { p_details: "Stop taking it if he is sleepy." },
    ]) {
      const { error } = await rpc("owner", "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "routine_change",
        p_title: "Rest after lunch",
        p_details: null,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
        ...over,
      });
      expect(error?.hint, JSON.stringify(over)).toBe("medication_words");
      expect(error?.message).toBe(
        "Medication information belongs in Care instructions, entered from the care team.",
      );
    }
  });
  it("a diagnosis or a stage in the details is refused when adding, so Confirm cannot fail on it (review on #115)", async () => {
    for (const details of [
      "Moderate dementia, so keep it short.",
      "He was diagnosed last year.",
      "Late stage: use simple words.",
    ]) {
      const { error } = await rpc("owner", "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "routine_change",
        p_title: "Rest after lunch",
        p_details: details,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      });
      expect(error?.hint, details).toBe("diagnosis_words");
    }
  });
  it("editing the details of an item to a diagnosis is refused, and an ordinary item still confirms with its details on the task", async () => {
    const r = await add("owner", {
      p_kind: "activity",
      p_title: "Use the blue cup",
      p_details: "Use the blue cup at lunch.",
    });
    await expect(
      db.query(
        "update public.clinician_recommendations set details = $2 where id = $1",
        [r.id, "Severe Alzheimer's, so use the blue cup."],
      ),
    ).rejects.toMatchObject({ hint: "diagnosis_words" });
    const { data, error } = await decide("owner", r, "confirm");
    expect(error).toBeNull();
    const { rows } = await db.query(
      "select details from public.task_definitions where id = $1",
      [(data as Rec).task_definition_id],
    );
    expect(rows[0].details).toBe("Use the blue cup at lunch.");
  });
});

describe("medication schedule references are off in P0 (OD-35, done-when)", () => {
  it("the setting is off", async () => {
    expect(await must("owner", "feature_settings", {})).toEqual([
      { allow_medication_entry: false },
    ]);
  });
  it("an insert of the medication kind is rejected for every role", async () => {
    for (const p of ["owner", "familyCaregiver"] as Persona[]) {
      const { error } = await rpc(p, "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "medication_schedule_reference",
        p_title: "Morning medicines",
        p_details: "As in the care plan.",
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      });
      expect(error?.hint, p).toBe("medication_entry_off");
    }
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(p, "add_clinician_recommendation", {
        p_circle_id: circle.circleId,
        p_client_id: randomUUID(),
        p_kind: "medication_schedule_reference",
        p_title: "Morning medicines",
        p_details: null,
        p_clinician_name: "Dr. Rivera (fictional)",
        p_recommended_on: "2026-11-20",
      });
      expect(error, p).not.toBeNull();
    }
    // A direct write as the database owner (as the seed or a script would) is refused too.
    await expect(
      db.query(
        `insert into public.clinician_recommendations (circle_id, client_id, kind, title, clinician_name,
           recommended_on, created_by, source_type, updated_by)
         values ($1, gen_random_uuid(), 'medication_schedule_reference', 'Morning medicines',
           'Dr. Rivera (fictional)', '2026-11-20', $2, 'seed', $2)`,
        [circle.circleId, h.people.owner.userId],
      ),
    ).rejects.toThrow(/Medication references cannot be added/);
    // Nor can another kind be changed into it.
    const r = await add("owner");
    await expect(
      db.query(
        "update public.clinician_recommendations set kind = 'medication_schedule_reference' where id = $1",
        [r.id],
      ),
    ).rejects.toThrow(/Medication references cannot be added/);
  });
});

describe("deciding (R13.3, R13.4, R13.8, done-when)", () => {
  it("a proposed item is not in the plan, and a helper does not see it", async () => {
    const tasksBefore = await recommendedTasks();
    const r = await add("owner", { p_title: "Garden for ten minutes" });
    expect(await recommendedTasks()).toEqual(tasksBefore);
    const seen = await h.people.professionalHelper.client
      .from("clinician_recommendations")
      .select("id")
      .eq("id", r.id);
    expect(seen.data).toEqual([]);
  });
  it("confirming creates one dated task with the picked schedule, labeled by its recommendation", async () => {
    const before = await audits("clinician_recommendation_decided");
    const r = await add("owner", {
      p_kind: "exercise",
      p_title: "Chair exercises",
    });
    const { data, error } = await decide("owner", r, "confirm", {
      p_time_group: "morning",
      p_due_time: "10:30",
      p_valid_from: "2026-12-01",
      p_valid_to: "2026-12-31",
    });
    expect(error).toBeNull();
    const result = data as Rec;
    expect(result.status).toBe("confirmed");
    const { rows } = await db.query(
      `select name, time_group, due_time::text as due, valid_from::text as "from", valid_to::text as "to",
              template_id, origin, source_type, is_medication_related, category
         from public.task_definitions where id = $1`,
      [result.task_definition_id],
    );
    expect(rows[0]).toEqual({
      name: "Chair exercises",
      time_group: "morning",
      due: "10:30:00",
      from: "2026-12-01",
      to: "2026-12-31",
      template_id: null,
      origin: "clinician_recommendation",
      source_type: "clinician_recommendation",
      is_medication_related: false,
      category: "activity",
    });
    // The label comes from the confirmed row, which every member reads (R13.6).
    for (const p of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[]) {
      const label = await h.people[p].client
        .from("clinician_recommendations")
        .select("clinician_name, recommended_on")
        .eq("resulting_task_definition_id", result.task_definition_id!);
      expect(label.data, p).toEqual([
        {
          clinician_name: "Dr. Rivera (fictional)",
          recommended_on: "2026-11-20",
        },
      ]);
    }
    expect(await audits("clinician_recommendation_decided")).toBe(before + 1);
    const audit = await db.query(
      "select metadata from public.audit_log where record_id = $1 and action = 'clinician_recommendation_decided'",
      [r.id],
    );
    expect(audit.rows[0].metadata).toEqual({
      kind: "exercise",
      decision: "confirm",
      task_definition_id: result.task_definition_id,
    });
  });
  it("without picked dates the task starts today in the circle's time zone", async () => {
    const r = await add("owner");
    const { data } = await decide("owner", r, "confirm");
    const { rows } = await db.query(
      `select d.valid_from = (now() at time zone c.time_zone)::date as today, d.valid_to
         from public.task_definitions d join public.care_circles c on c.id = d.circle_id where d.id = $1`,
      [(data as Rec).task_definition_id],
    );
    expect(rows[0]).toEqual({ today: true, valid_to: null });
  });
  it("a declined item is not in the plan and stays viewable with who declined it and when", async () => {
    const tasksBefore = await recommendedTasks();
    const r = await add("familyCaregiver", { p_kind: "respite_session" });
    const { error } = await decide("owner", r, "decline");
    expect(error).toBeNull();
    expect(await recommendedTasks()).toEqual(tasksBefore);
    const owner = await h.people.owner.client
      .from("clinician_recommendations")
      .select("status, decided_by, decided_at, resulting_task_definition_id")
      .eq("id", r.id);
    expect(owner.data?.[0]).toMatchObject({
      status: "declined",
      decided_by: h.people.owner.userId,
      resulting_task_definition_id: null,
    });
    expect(owner.data?.[0].decided_at).toEqual(expect.any(String));
    const helper = await h.people.professionalHelper.client
      .from("clinician_recommendations")
      .select("id")
      .eq("id", r.id);
    expect(helper.data).toEqual([]);
  });
  it("a routine change becomes a new task and edits no existing task (S-6)", async () => {
    const snapshot = async () =>
      (
        await db.query(
          "select id, name, time_group, due_time, is_active, version from public.task_definitions where circle_id = $1 and origin <> 'clinician_recommendation' order by id",
          [circle.circleId],
        )
      ).rows;
    const before = await snapshot();
    const r = await add("owner", {
      p_kind: "routine_change",
      p_title: "Move the walk to before lunch",
    });
    const { data } = await decide("owner", r, "confirm", {
      p_time_group: "morning",
    });
    expect((data as Rec).task_definition_id).toEqual(expect.any(String));
    expect(await snapshot()).toEqual(before);
  });
  it("a helper and outsiders cannot decide, the same way for a real and a missing item", async () => {
    const r = await add("owner");
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      for (const id of [r.id, randomUUID()]) {
        const { error } = await rpc(p, "decide_clinician_recommendation", {
          p_recommendation_id: id,
          p_decision: "confirm",
          p_expected_version: 1,
          p_time_group: "morning",
        });
        expect(error?.message, p).toBe("You don't have access.");
      }
    }
  });
  it("a decision is final, a stale version is refused, and the schedule must make sense", async () => {
    const r = await add("owner");
    const stale = await decide(
      "owner",
      { ...r, version: r.version + 5 },
      "decline",
    );
    expect(stale.error?.hint).toBe("version_conflict");
    expect((await decide("owner", r, "maybe")).error?.hint).toBe(
      "decision_invalid",
    );
    expect(
      (await decide("owner", r, "confirm", { p_time_group: null })).error?.hint,
    ).toBe("time_group_required");
    expect(
      (await decide("owner", r, "confirm", { p_time_group: "named_shift" }))
        .error?.hint,
    ).toBe("shift_label_invalid");
    expect(
      (
        await decide("owner", r, "confirm", {
          p_valid_from: "2026-12-10",
          p_valid_to: "2026-12-01",
        })
      ).error?.hint,
    ).toBe("dates_invalid");
    // Nothing was created by the refused attempts.
    const { rows } = await db.query(
      "select status from public.clinician_recommendations where id = $1",
      [r.id],
    );
    expect(rows[0].status).toBe("proposed");
    const done = await decide("owner", r, "decline");
    expect(done.error).toBeNull();
    const again = await decide(
      "owner",
      { ...r, version: (done.data as Rec).version },
      "confirm",
    );
    expect(again.error?.hint).toBe("recommendation_decided");
    // A direct write cannot undo it either.
    await expect(
      db.query(
        "update public.clinician_recommendations set status = 'proposed', decided_by = null, decided_at = null where id = $1",
        [r.id],
      ),
    ).rejects.toThrow(/already decided/);
  });
  it("a confirmed item must link to a task from a recommendation, in its own circle", async () => {
    const r = await add("owner");
    const routineTask = (
      await db.query(
        `insert into public.task_definitions (circle_id, name, time_group, source_type, created_by, updated_by)
         values ($1, 'A caregiver task', 'morning', 'caregiver', $2, $2) returning id`,
        [circle.circleId, h.people.owner.userId],
      )
    ).rows[0].id;
    await expect(
      db.query(
        "update public.clinician_recommendations set status = 'confirmed', decided_by = $2, decided_at = now(), resulting_task_definition_id = $3 where id = $1",
        [r.id, h.people.owner.userId, routineTask],
      ),
    ).rejects.toThrow(/come from this recommendation/);
    await expect(
      db.query(
        "update public.clinician_recommendations set status = 'confirmed', decided_by = $2, decided_at = now() where id = $1",
        [r.id, h.people.owner.userId],
      ),
    ).rejects.toThrow(/clinician_recommendations_link_status/);
  });
  it("app roles cannot write the table directly", async () => {
    for (const p of ["owner", "familyCaregiver"] as Persona[]) {
      const { error } = await h.people[p].client
        .from("clinician_recommendations")
        .insert({
          circle_id: circle.circleId,
          client_id: randomUUID(),
          kind: "activity",
          title: "x",
          clinician_name: "x",
          recommended_on: "2026-11-20",
          source_type: "caregiver",
        });
      expect(error, p).not.toBeNull();
    }
  });
});
