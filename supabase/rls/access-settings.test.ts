/**
 * Task 1.14 (OD-44, R20): access settings per member. Done when: each switch off denies and on
 * allows, for a family caregiver and for a helper; the next caregiver always gets the note and the
 * safety incident; every change writes one audit entry. Functions run through the real API as
 * each persona. Rows with no function yet go in through the database connection.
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
import { signAndSubmit } from "./handoff-helpers";
let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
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
async function as(persona: Persona, sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
const OTHERS = ["familyCaregiver", "professionalHelper"] as const;
const set = (persona: Persona, changes: unknown) =>
  rpc("owner", "set_member_access", {
    p_circle_id: circle.circleId,
    p_user_id: h.people[persona].userId,
    p_changes: changes,
  });
const auditCount = async () =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where circle_id = $1 and action = 'member_access_changed'",
        [circle.circleId],
      )
    ).rows[0].count,
  );
const DAY = "2026-11-26";
const saveRoutine = (persona: Persona) =>
  rpc(persona, "save_routine_template", {
    p_circle_id: circle.circleId,
    p_template_id: ids.template,
    p_expected_version: 99,
    p_name: "Daily",
    p_is_active: true,
    p_tasks: [],
  });
const summary = (persona: Persona) =>
  rpc(persona, "progress_summary_counts", {
    p_circle_id: circle.circleId,
    p_from: DAY,
    p_to: DAY,
  });
const detail = async (persona: Persona) =>
  (
    await h.people[persona].client
      .from("progress_status_counts_v")
      .select("*")
      .eq("circle_id", circle.circleId)
  ).data ?? [];
const canReadShiftTasks = async (persona: Persona) =>
  (
    await as(persona, "select public.can_read_shift_tasks($1, $2) as ok", [
      circle.circleId,
      ids.otherShift,
    ])
  )[0].ok as boolean;
const verifyMedication = (persona: Persona) =>
  rpc(persona, "save_task_entry", {
    p_circle_id: circle.circleId,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_task_definition_id: ids.meds,
    p_entry_date: DAY,
    p_status: "completed",
    p_support_level: null,
    p_med_entry_type: "administration_verified",
  });
const readHandoff = (persona: Persona) =>
  must(persona, "read_handoff", { p_handoff_id: ids.handoff }) as Promise<
    Record<string, unknown>
  >;

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  await must("owner", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  [{ id: ids.template }] = await as(
    "owner",
    "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily', true, 'caregiver') returning id",
    [c],
  );
  const task = async (name: string, medication: boolean) =>
    (
      await as(
        "owner",
        "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, $3, 'morning', $4, 'caregiver') returning id",
        [c, ids.template, name, medication],
      )
    )[0].id as string;
  ids.meds = await task("Morning medicines", true);
  ids.lunch = await task("Lunch", false);
  ids.walk = await task("Walk", false);
  ids.bath = await task("Bath", false);
  const shift = async (date: string, caregiver: Persona) =>
    (
      (await must("owner", "save_shift", {
        p_circle_id: c,
        p_shift_id: null,
        p_expected_version: null,
        p_shift_date: date,
        p_starts_at: `${date}T14:00:00Z`,
        p_ends_at: `${date}T22:00:00Z`,
        p_label: "Day",
        p_caregiver_ids: [h.people[caregiver].userId],
      })) as { id: string }
    ).id;
  // The owner works yesterday's shift and writes the handoff, so neither the family caregiver nor
  // the helper is its author (an author always sees their own handoff in full). The helper works
  // today, so is not on yesterday's shift.
  ids.yesterday = await shift("2026-11-25", "owner");
  ids.today = await shift("2026-11-26", "professionalHelper");
  ids.otherShift = ids.yesterday;
  await as(
    "owner",
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, support_level, source_type) values ($1, $2, $3, $4, $5, 'completed', 'independent', 'caregiver')",
    [c, ids.lunch, DAY, ids.yesterday, randomUUID()],
  );
  const [{ id: abc }] = await as(
    "owner",
    "insert into public.abc_observations (circle_id, client_id, shift_id, source, behavior, escalation_shown, outcome, source_type) values ($1, gen_random_uuid(), $2, 'form', 'Slipped getting up. No injury seen.', true, null, 'caregiver') returning id",
    [c, ids.yesterday],
  );
  await db.query(
    "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, 'agitation', $2)",
    [abc, c],
  );
  // A good moment (positive tag, no urgent notice) and a postponed walk, so the OD-44 parts have
  // something to show: the walk is pre-selected "Add", the declined bath "Don't add" (R5.8).
  const [{ id: good }] = await as(
    "owner",
    "insert into public.abc_observations (circle_id, client_id, shift_id, source, behavior, escalation_shown, outcome, source_type) values ($1, gen_random_uuid(), $2, 'form', 'Sang along to the radio.', false, null, 'caregiver') returning id",
    [c, ids.yesterday],
  );
  await db.query(
    "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, 'enjoyable_activity', $2)",
    [good, c],
  );
  await as(
    "owner",
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, support_level, source_type) values ($1, $2, $3, $4, $5, 'postponed', null, 'caregiver')",
    [c, ids.walk, DAY, ids.yesterday, randomUUID()],
  );
  await as(
    "owner",
    "insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, support_level, source_type) values ($1, $2, $3, $4, $5, 'declined', null, 'caregiver')",
    [c, ids.bath, DAY, ids.yesterday, randomUUID()],
  );

  const d = (await must("owner", "save_handoff_draft", {
    p_circle_id: c,
    p_client_id: randomUUID(),
    p_expected_version: null,
    p_shift_id: ids.yesterday,
    p_coverage_caregiver_id: h.people.owner.userId,
    p_coverage_date: "2026-11-25",
    p_coverage_start: "2026-11-25T14:00:00Z",
    p_coverage_end: "2026-11-25T22:00:00Z",
    p_completed_care: "Lunch with a little encouragement.",
    p_exceptions: "Walk postponed (rain).",
    p_observation_highlights: "Enjoyed the radio.",
    p_incidents_response: "Slipped from the chair at 3 pm, sat with him.",
    p_next_shift_priorities: "Offer the walk after lunch.",
  })) as { id: string; version: number };
  // Task 3.10: submit with the pre-selected choices and initials, as the screen does.
  await signAndSubmit(h.people.owner.client, d.id, "MO");
  ids.handoff = d.id;
}, 60_000);
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("role defaults (R20.2, proposed)", () => {
  it("a family caregiver starts with medication on and every handoff part; a helper starts with everything off", async () => {
    const fam = (await must("owner", "member_access_of", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.familyCaregiver.userId,
    })) as Record<string, unknown>;
    expect(fam).toMatchObject({
      can_edit_plan: false,
      can_see_trends: true, // the harness seeds trends on so the progress tests can read
      can_see_other_shifts: false,
      can_verify_medication: true,
      handoff_sections: ["task_summary", "good_moments", "incident_details"],
    });
    const helper = (await must("owner", "member_access_of", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
    })) as Record<string, unknown>;
    expect(helper).toMatchObject({
      can_edit_plan: false,
      can_see_other_shifts: false,
      can_verify_medication: false,
      handoff_sections: [],
    });
  });
  it("a new membership gets its role's defaults, and a role change restarts from them", async () => {
    const other = await seedCircle(h);
    try {
      const { rows } = await db.query(
        "select user_id, count(*)::int as n from public.member_handoff_sections where circle_id = $1 group by user_id",
        [other.circleId],
      );
      expect(rows).toEqual([
        { user_id: h.people.familyCaregiver.userId, n: 3 },
      ]);
      await db.query(
        "update public.memberships set can_edit_plan = true where circle_id = $1 and user_id = $2",
        [other.circleId, h.people.familyCaregiver.userId],
      );
      await must("owner", "change_role", {
        p_membership_id: (
          await db.query(
            "select id from public.memberships where circle_id = $1 and user_id = $2",
            [other.circleId, h.people.familyCaregiver.userId],
          )
        ).rows[0].id,
        p_role: "professional_helper",
      });
      const after = await db.query(
        "select can_edit_plan, can_verify_medication, (select count(*)::int from public.member_handoff_sections s where s.circle_id = m.circle_id and s.user_id = m.user_id) as n from public.memberships m where circle_id = $1 and user_id = $2",
        [other.circleId, h.people.familyCaregiver.userId],
      );
      expect(after.rows[0]).toEqual({
        can_edit_plan: false,
        can_verify_medication: false,
        n: 0,
      });
    } finally {
      await other.remove();
    }
  });
});

describe("set_member_access (R20.1, R20.3, R20.4)", () => {
  it("only the owner may call it, and not for an owner or a person outside the circle", async () => {
    for (const p of [...OTHERS, "nonMember", "removedMember"] as Persona[]) {
      const { error } = await rpc(p, "set_member_access", {
        p_circle_id: circle.circleId,
        p_user_id: h.people.professionalHelper.userId,
        p_changes: { can_edit_plan: true },
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
    for (const target of ["owner", "nonMember", "removedMember"] as Persona[]) {
      const { error } = await set(target, { can_edit_plan: true });
      expect(error?.message, target).toBe("You don't have access.");
    }
    const { rows } = await db.query(
      "select can_edit_plan from public.memberships where circle_id = $1 and user_id = $2",
      [circle.circleId, h.people.professionalHelper.userId],
    );
    expect(rows[0].can_edit_plan).toBe(false);
  });
  it("refuses unknown keys, wrong types and unknown handoff parts", async () => {
    for (const changes of [
      { is_admin: true },
      { can_edit_plan: "yes" },
      { handoff_sections: ["everything"] },
      { handoff_sections: "task_summary" },
      [],
    ]) {
      const { error } = await set("professionalHelper", changes);
      expect(error?.hint, JSON.stringify(changes)).toBe(
        "access_change_invalid",
      );
    }
  });
  it("writes one audit entry per change, with who, whom and old and new values, and none when nothing changes", async () => {
    const before = await auditCount();
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { can_edit_plan: true, can_see_other_shifts: true },
    });
    expect(await auditCount()).toBe(before + 1);
    const { rows } = await db.query(
      "select actor_id, metadata from public.audit_log where circle_id = $1 and action = 'member_access_changed' order by id desc limit 1",
      [circle.circleId],
    );
    expect(rows[0].actor_id).toBe(h.people.owner.userId);
    expect(rows[0].metadata).toMatchObject({
      user_id: h.people.professionalHelper.userId,
      role: "professional_helper",
      changes: {
        can_edit_plan: { from: false, to: true },
        can_see_other_shifts: { from: false, to: true },
      },
    });
    // The same values again change nothing, so no entry.
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { can_edit_plan: true },
    });
    expect(await auditCount()).toBe(before + 1);
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { can_edit_plan: false, can_see_other_shifts: false },
    });
    expect(await auditCount()).toBe(before + 2);
  });
  it("members cannot write the switches or their handoff parts directly", async () => {
    for (const p of OTHERS) {
      const upd = await h.people[p].client
        .from("memberships")
        .update({ can_edit_plan: true })
        .eq("circle_id", circle.circleId)
        .eq("user_id", h.people[p].userId);
      expect(upd.error?.code, p).toBe("42501");
      const ins = await h.people[p].client
        .from("member_handoff_sections")
        .insert({
          circle_id: circle.circleId,
          user_id: h.people[p].userId,
          section: "task_summary",
        });
      expect(ins.error?.code, p).toBe("42501");
    }
  });
  it("a member reads their own parts, the owner reads everyone's, and an outsider reads none", async () => {
    const read = async (p: Persona) =>
      (
        await h.people[p].client
          .from("member_handoff_sections")
          .select("user_id")
          .eq("circle_id", circle.circleId)
      ).data ?? [];
    expect((await read("familyCaregiver")).length).toBe(3);
    expect((await read("owner")).length).toBe(3);
    expect(await read("professionalHelper")).toEqual([]);
    expect(await read("nonMember")).toEqual([]);
  });
});

describe("each switch off denies and on allows (R20.4)", () => {
  for (const p of OTHERS) {
    it(`Can edit the plan: ${p}`, async () => {
      // Off denies and on allows a request to add a task, for both roles (task 2.13). The task
      // check proves the call got past the access check, and an empty name sends nothing. The
      // routine save itself stays the owner's either way.
      for (const on of [false, true, false]) {
        await must("owner", "set_member_access", {
          p_circle_id: circle.circleId,
          p_user_id: h.people[p].userId,
          p_changes: { can_edit_plan: on },
        });
        const { error } = await rpc(p, "request_plan_task", {
          p_circle_id: circle.circleId,
          p_task: { name: "", time_group: "morning" },
        });
        expect(error?.hint, `${p} ${on}`).toBe(
          on ? "task_invalid" : "cannot_request_task",
        );
        expect((await saveRoutine(p)).error?.hint, `${p} save`).toBe(
          "not_owner",
        );
      }
    });
    it(`Can see trends: ${p}`, async () => {
      for (const on of [false, true, false]) {
        await must("owner", "set_member_access", {
          p_circle_id: circle.circleId,
          p_user_id: h.people[p].userId,
          p_changes: { can_see_trends: on },
        });
        const s = await summary(p);
        if (on) expect(s.error, `${p} on`).toBeNull();
        else expect(s.error?.hint, `${p} off`).toBe("cannot_see_trends");
        const rows = await detail(p);
        // Detailed views are for the owner and family caregivers only, and need the switch.
        if (on && p === "familyCaregiver")
          expect(rows.length, "family on").toBeGreaterThan(0);
        else expect(rows, `${p} ${on}`).toEqual([]);
      }
    });
    it(`Can see other shifts' tasks: ${p}`, async () => {
      for (const on of [false, true, false]) {
        await must("owner", "set_member_access", {
          p_circle_id: circle.circleId,
          p_user_id: h.people[p].userId,
          p_changes: { can_see_other_shifts: on },
        });
        expect(await canReadShiftTasks(p), `${p} ${on}`).toBe(on);
      }
    });
    it(`Can verify medication: ${p}`, async () => {
      for (const on of [false, true, false]) {
        await must("owner", "set_member_access", {
          p_circle_id: circle.circleId,
          p_user_id: h.people[p].userId,
          p_changes: { can_verify_medication: on },
        });
        const { error } = await verifyMedication(p);
        if (on) expect(error, `${p} on`).toBeNull();
        else expect(error?.hint, `${p} off`).toBe("cannot_verify_medication");
      }
    });
  }
  it("the owner always can", async () => {
    expect((await summary("owner")).error).toBeNull();
    expect((await saveRoutine("owner")).error?.hint).toBe("version_conflict");
    expect(await canReadShiftTasks("owner")).toBe(true);
  });
});

describe("handoff parts (R5.12, R20)", () => {
  const PARTS = {
    task_summary: ["completed_care", "exceptions"],
    good_moments: ["observation_highlights"],
    incident_details: ["incidents_response"],
  } as const;
  for (const p of OTHERS) {
    it(`${p} sees exactly the parts the owner allows`, async () => {
      for (const parts of [
        [],
        ["task_summary"],
        ["good_moments", "incident_details"],
        ["task_summary", "good_moments", "incident_details"],
      ] as (keyof typeof PARTS)[][]) {
        await must("owner", "set_member_access", {
          p_circle_id: circle.circleId,
          p_user_id: h.people[p].userId,
          p_changes: { handoff_sections: parts },
        });
        const view = await readHandoff(p);
        for (const [part, fields] of Object.entries(PARTS))
          for (const f of fields)
            expect(
              view[f] !== null,
              `${p} ${f} with ${parts.join(",") || "none"}`,
            ).toBe(parts.includes(part as keyof typeof PARTS));
        expect(view.hidden_parts).toEqual(
          (Object.keys(PARTS) as (keyof typeof PARTS)[])
            .filter((k) => !parts.includes(k))
            .sort(
              (a, b) =>
                ["task_summary", "good_moments", "incident_details"].indexOf(
                  a,
                ) -
                ["task_summary", "good_moments", "incident_details"].indexOf(b),
            ),
        );
      }
    });
  }
  it("with every part off, the next caregiver still gets the note and the safety incident", async () => {
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { handoff_sections: [] },
    });
    const view = await readHandoff("professionalHelper");
    expect(view.next_shift_priorities).toBe("Offer the walk after lunch.");
    expect(view.coverage).toBeTruthy();
    expect(view.observations).toHaveLength(1);
    expect(view.observations).toEqual([
      expect.objectContaining({
        escalation_shown: true,
        shared_for_safety: true,
      }),
    ]);
    expect(view.items).toEqual([]);
  });
  it("a family caregiver with a part off cannot read the handoff tables directly", async () => {
    const direct = async () =>
      (
        await h.people.familyCaregiver.client
          .from("handoffs")
          .select("id")
          .eq("circle_id", circle.circleId)
      ).data ?? [];
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.familyCaregiver.userId,
      p_changes: { handoff_sections: ["task_summary", "good_moments"] },
    });
    expect(await direct()).toEqual([]);
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.familyCaregiver.userId,
      p_changes: {
        handoff_sections: ["task_summary", "good_moments", "incident_details"],
      },
    });
    expect((await direct()).length).toBeGreaterThan(0);
  });
  it("handoff_sections_for names what a member sees", async () => {
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { handoff_sections: ["good_moments"] },
    });
    expect(
      await must("familyCaregiver", "handoff_sections_for", {
        p_circle_id: circle.circleId,
        p_user_id: h.people.professionalHelper.userId,
      }),
    ).toEqual([
      "coverage",
      "next_shift_priorities",
      "carried_over",
      "observation_highlights",
    ]);
    const outsider = await rpc("nonMember", "handoff_sections_for", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
    });
    expect(outsider.error?.message).toBe("You don't have access.");
  });
});
describe("OD-44 handoff under the parts (task 3.10 with R20, review on #138)", () => {
  type Signoff = {
    added: { task_name: string }[];
    not_added: { task_name: string }[] | null;
    hidden_parts: string[];
  };
  type Obs = {
    behavior: string;
    good_moment: boolean;
    shared_for_safety: boolean;
  };
  const signoff = (persona: Persona) =>
    must(persona, "handoff_signoff", {
      p_handoff_id: ids.handoff,
    }) as Promise<Signoff>;
  const parts = (persona: Persona, list: string[]) =>
    must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people[persona].userId,
      p_changes: { handoff_sections: list },
    });
  const names = (l: { task_name: string }[] | null) =>
    (l ?? []).map((t) => t.task_name);
  const behaviors = async (persona: Persona) =>
    ((await readHandoff(persona)).observations as Obs[])
      .map((o) => o.behavior)
      .sort();

  it("a family caregiver without the task summary gets neither task list", async () => {
    await parts("familyCaregiver", ["good_moments", "incident_details"]);
    const s = await signoff("familyCaregiver");
    expect(s.added).toEqual([]);
    expect(s.not_added).toBeNull();
    expect(s.hidden_parts).toEqual(["task_summary"]);
    await parts("familyCaregiver", ["task_summary"]);
    const t = await signoff("familyCaregiver");
    expect(names(t.added)).toEqual(["Walk"]);
    expect(names(t.not_added)).toEqual(["Bath"]);
    expect(t.hidden_parts).toEqual([]);
  });

  it("the next caregiver always gets the added tasks, never the tasks not added without the part", async () => {
    await parts("professionalHelper", []);
    const s = await signoff("professionalHelper");
    expect(names(s.added)).toEqual(["Walk"]);
    expect(s.not_added).toBeNull();
  });

  it("the owner and the author get both lists", async () => {
    const s = await signoff("owner");
    expect(names(s.added)).toEqual(["Walk"]);
    expect(names(s.not_added)).toEqual(["Bath"]);
  });

  it("good moments follow the good moments part, incidents the incident details part", async () => {
    const incident = "Slipped getting up. No injury seen.";
    const good = "Sang along to the radio.";
    await parts("professionalHelper", []);
    expect(await behaviors("professionalHelper")).toEqual([incident]); // safety exception only
    await parts("professionalHelper", ["good_moments"]);
    expect(await behaviors("professionalHelper")).toEqual(
      [good, incident].sort(),
    );
    const view = (await readHandoff("professionalHelper"))
      .observations as Obs[];
    expect(view.find((o) => o.behavior === good)).toMatchObject({
      good_moment: true,
      shared_for_safety: false,
    });
    expect(view.find((o) => o.behavior === incident)).toMatchObject({
      good_moment: false,
      shared_for_safety: true,
    });
    await parts("familyCaregiver", ["incident_details"]);
    expect(await behaviors("familyCaregiver")).toEqual([good, incident].sort());
    await parts("familyCaregiver", ["task_summary"]);
    expect(await behaviors("familyCaregiver")).toEqual([incident]);
  });
});
