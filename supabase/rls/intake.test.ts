/**
 * Task 2.4: the intake (R15.1, R15.2, R15.7, S-6). Done when: submitting the intake creates draft
 * profile fields and an inactive routine, and none of them appears in "Context used" until the
 * owner confirms.
 *
 * "Context used" is checked through record_guidance_request() (4.1), which accepts a profile
 * field as context only when it is confirmed and marked for guidance.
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
const rpc = (p: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[p].client.rpc(fn, args);
async function must(p: Persona, fn: string, args: Record<string, unknown>) {
  const { data, error } = await rpc(p, fn, args);
  if (error) throw new Error(`${fn} as ${p}: ${error.message} (${error.hint})`);
  return data;
}
const versions: Record<string, number | null> = {};
const save = async (
  p: Persona,
  section: string,
  answers: Record<string, unknown>,
) => {
  const r = (await must(p, "save_intake_section", {
    p_circle_id: circle.circleId,
    p_section: section,
    p_answers: answers,
    p_expected_version: versions[section] ?? null,
  })) as { version: number };
  versions[section] = r.version;
  return r;
};
const field = async (key: string) =>
  (
    await db.query(
      'select id, review_status, helper_visible, usable_for_guidance, value_text, "group" from public.profile_fields where circle_id = $1 and field_key = $2',
      [circle.circleId, key],
    )
  ).rows[0];
const guidanceWith = (fieldId: string) =>
  rpc("owner", "record_guidance_request", {
    p_circle_id: circle.circleId,
    p_input_mode: "free_text",
    p_response_mode: "no_match",
    p_output_snapshot: { shown: "general_safety" },
    p_uncertainty_statement: "We cannot know for sure.",
    p_disclaimer_version: "2026-11-25",
    p_question_text: "He wants to go out.",
    p_context_refs: [{ table: "profile_fields", id: fieldId, field: "x" }],
  });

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

describe("autosave and who sees the intake (R15.1, matrix)", () => {
  it("only the owner saves sections; family caregivers, helpers and outsiders cannot (review on #121)", async () => {
    await save("owner", "identity_connection", {
      preferred_name: "Hal",
      fields: { what_matters_to_me: "Please ask me, don't tell me." },
    });
    await save("owner", "hearing_vision", {
      fields: { hearing: "Speak on his right side." },
    });
    for (const p of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[]) {
      const { error } = await rpc(p, "save_intake_section", {
        p_circle_id: circle.circleId,
        p_section: "daily_support",
        p_answers: {},
        p_expected_version: null,
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      const { data } = await h.people[p].client
        .from("intake_forms")
        .select("id")
        .eq("circle_id", circle.circleId);
      expect(data, p).toEqual([]);
    }
  });
  it("a stale save is refused, and a save that changes nothing keeps the version (E-5)", async () => {
    const { error } = await rpc("owner", "save_intake_section", {
      p_circle_id: circle.circleId,
      p_section: "identity_connection",
      p_answers: { preferred_name: "Hal" },
      p_expected_version: 99,
    });
    expect(error?.hint).toBe("version_conflict");
    const before = versions.identity_connection;
    await save("owner", "identity_connection", {
      preferred_name: "Hal",
      fields: { what_matters_to_me: "Please ask me, don't tell me." },
    });
    expect(versions.identity_connection).toBe(before);
  });
  it("a diagnosis or a stage in a first-routine task's details is refused when it is saved, not only when sent (review on #115)", async () => {
    const hint = async (details: string) =>
      (
        await rpc("owner", "save_intake_section", {
          p_circle_id: circle.circleId,
          p_section: "daily_support",
          p_answers: {
            routine: [{ name: "Walk", time_group: "morning", details }],
          },
          p_expected_version: versions.daily_support ?? null,
        })
      ).error?.hint;
    expect(await hint("Moderate dementia, offer two choices.")).toBe(
      "diagnosis_words",
    );
  });
  it("medication words in a first-routine task's details are refused when they are saved (S-4, task 2.11)", async () => {
    const hint = async (details: string) =>
      (
        await rpc("owner", "save_intake_section", {
          p_circle_id: circle.circleId,
          p_section: "daily_support",
          p_answers: {
            routine: [{ name: "Lunch", time_group: "afternoon", details }],
          },
          p_expected_version: versions.daily_support ?? null,
        })
      ).error?.hint;
    expect(await hint("Likes pills with lunch.")).toBe("medication_words");
  });
  it("extra details on a first-routine medication task are refused when they are saved (S-4, review on #3)", async () => {
    const { error } = await rpc("owner", "save_intake_section", {
      p_circle_id: circle.circleId,
      p_section: "daily_support",
      p_answers: {
        routine: [
          {
            name: "Morning pills",
            time_group: "morning",
            is_medication_related: true,
            details: "Crush it in applesauce.",
          },
        ],
      },
      p_expected_version: versions.daily_support ?? null,
    });
    expect(error?.hint).toBe("details_on_medication_task");
  });
  it("answers must have the expected shape", async () => {
    const hint = async (section: string, answers: unknown) =>
      (
        await rpc("owner", "save_intake_section", {
          p_circle_id: circle.circleId,
          p_section: section,
          p_answers: answers,
          p_expected_version: versions[section] ?? null,
        })
      ).error?.hint;
    expect(await hint("daily_support", { fields: { "Bad Key": "x" } })).toBe(
      "answers_invalid",
    );
    expect(
      await hint("daily_support", {
        routine: [{ name: "Walk", time_group: "noon" }],
      }),
    ).toBe("routine_invalid");
    expect(await hint("strengths_goals", { routine: [] })).toBe(
      "routine_invalid",
    );
    expect(
      await hint("stressful_situations", { situations: ["Bath Time"] }),
    ).toBe("situations_invalid");
    expect(await hint("daily_support", { preferred_name: "Hal" })).toBe(
      "preferred_name_invalid",
    );
  });
});

describe("submitting the intake (2.4 done-when, R15.2)", () => {
  let routineId: string;
  it("creates draft profile fields and an inactive routine, with one audit entry", async () => {
    await save("owner", "daily_support", {
      fields: { meals: "Eats best when someone sits with him." },
      routine: [
        {
          name: "Breakfast",
          time_group: "morning",
          due_time: "08:00",
          category: "meal",
        },
        {
          name: "Morning medication reminder",
          time_group: "morning",
          due_time: "08:30",
          is_medication_related: true,
        },
        {
          name: "Walk, 15 minutes",
          time_group: "afternoon",
          due_time: "15:00",
          category: "activity",
        },
      ],
    });
    await save("owner", "stressful_situations", {
      situations: ["bath_time_hard", "asks_same_question"],
      other: "Loud TV in the evening.",
    });
    await save("owner", "care_instructions", {
      notes: "Morning medicines from Dr. Patel's list.",
    });
    // Only the owner sends the intake (review on #121).
    const family = await rpc("familyCaregiver", "submit_intake", {
      p_circle_id: circle.circleId,
    });
    expect(family.error?.message).toBe("You don't have access.");
    const { rows: noProfile } = await db.query(
      "select count(*)::int as n from public.person_profiles where circle_id = $1",
      [circle.circleId],
    );
    expect(noProfile[0].n).toBe(0);
    const before = (
      await db.query(
        "select section, version from public.intake_forms where circle_id = $1",
        [circle.circleId],
      )
    ).rows as { section: string; version: number }[];
    const result = (await must("owner", "submit_intake", {
      p_circle_id: circle.circleId,
    })) as Record<string, number | boolean>;
    expect(result).toMatchObject({
      sections: 5,
      fields_new: 4,
      routine_tasks: 3,
      essentials_done: true,
      preferred_name_kept: false,
    });
    // Each section's version changes once on submit, so an open tab sees one conflict (#66).
    const after = (
      await db.query(
        "select section, version from public.intake_forms where circle_id = $1",
        [circle.circleId],
      )
    ).rows as { section: string; version: number }[];
    for (const b of before)
      expect(
        after.find((a) => a.section === b.section)?.version,
        b.section,
      ).toBe(b.version + 1);
    for (const key of [
      "what_matters_to_me",
      "hearing",
      "meals",
      "other_hard_situations",
    ])
      expect((await field(key))?.review_status, key).toBe("draft_from_intake");
    expect(await field("other_hard_situations")).toMatchObject({
      group: "known_context",
      helper_visible: false,
    });
    const { rows } = await db.query(
      `select r.id, r.is_active, d.name, d.is_active as task_active, d.due_time, d.is_medication_related
         from public.routine_templates r join public.task_definitions d on d.template_id = r.id
        where r.circle_id = $1 order by d.sort_order`,
      [circle.circleId],
    );
    routineId = rows[0].id;
    expect(rows.map((r) => [r.name, r.is_active, r.task_active])).toEqual([
      ["Breakfast", false, false],
      ["Morning medication reminder", false, false],
      ["Walk, 15 minutes", false, false],
    ]);
    // A medication task is a reminder only: no time to give it (S-4).
    expect(rows.find((r) => r.is_medication_related).due_time).toBeNull();
    const audits = await db.query(
      "select metadata from public.audit_log where circle_id = $1 and action = 'intake_submitted'",
      [circle.circleId],
    );
    expect(audits.rows).toHaveLength(1);
    expect(JSON.stringify(audits.rows[0].metadata)).not.toMatch(
      /Loud TV|Dr\. Patel/,
    );
  });
  it("draft fields never reach Context used, helpers or guidance until the owner confirms (done-when)", async () => {
    const hearing = await field("hearing");
    // Even if the owner marks a draft for guidance, it is not accepted as context.
    await must("owner", "set_profile_field_sharing", {
      p_field_id: hearing.id,
      p_helper_visible: true,
      p_usable_for_guidance: true,
      p_expected_version: (
        await db.query(
          "select version from public.profile_fields where id = $1",
          [hearing.id],
        )
      ).rows[0].version,
    });
    expect((await guidanceWith(hearing.id)).error?.hint).toBe(
      "context_not_allowed",
    );
    const { data: helperSees } = await h.people.professionalHelper.client
      .from("profile_fields")
      .select("field_key")
      .eq("field_key", "hearing");
    expect(helperSees).toEqual([]);
    // Care instructions are never written by the intake (S-10).
    const { rows } = await db.query(
      "select count(*)::int as n from public.clinician_instructions where circle_id = $1",
      [circle.circleId],
    );
    expect(rows[0].n).toBe(0);
  });
  it("the owner confirms in the review step; then the field can be used, and the confirmation is audited", async () => {
    const hearing = await field("hearing");
    const meals = await field("meals");
    for (const p of ["familyCaregiver", "professionalHelper"] as Persona[]) {
      const { error } = await rpc(p, "confirm_intake_fields", {
        p_circle_id: circle.circleId,
        p_field_ids: [hearing.id],
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
    const r = (await must("owner", "confirm_intake_fields", {
      p_circle_id: circle.circleId,
      p_field_ids: [hearing.id, meals.id],
    })) as { confirmed: number; drafts_left: number };
    expect(r).toEqual({ confirmed: 2, drafts_left: 2 });
    expect((await field("hearing")).review_status).toBe("confirmed");
    expect((await guidanceWith(hearing.id)).error).toBeNull();
    const { data: helperSees } = await h.people.professionalHelper.client
      .from("profile_fields")
      .select("field_key")
      .eq("field_key", "hearing");
    expect(helperSees).toEqual([{ field_key: "hearing" }]);
    const again = await rpc("owner", "confirm_intake_fields", {
      p_circle_id: circle.circleId,
      p_field_ids: [hearing.id],
    });
    expect(again.error?.hint).toBe("not_a_draft");
    const audits = await db.query(
      "select count(*)::int as n from public.audit_log where circle_id = $1 and action = 'intake_fields_confirmed'",
      [circle.circleId],
    );
    expect(audits.rows[0].n).toBe(1);
  });
  it("nothing can be logged against the draft routine; the owner activates it with save_routine_template()", async () => {
    const { rows: tasks } = await db.query(
      "select id, name, time_group, due_time, is_medication_related, category from public.task_definitions where template_id = $1 order by sort_order",
      [routineId],
    );
    const log = await rpc("familyCaregiver", "save_task_entry", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_task_definition_id: tasks[0].id,
      p_entry_date: new Date().toISOString().slice(0, 10),
      p_status: "completed",
      p_support_level: "independent",
    });
    expect(log.error?.hint).toBe("task_not_active");
    const { rows: tpl } = await db.query(
      "select version from public.routine_templates where id = $1",
      [routineId],
    );
    const activate = (p: Persona) =>
      rpc(p, "save_routine_template", {
        p_circle_id: circle.circleId,
        p_template_id: routineId,
        p_expected_version: tpl[0].version,
        p_name: "Hal's routine",
        p_is_active: true,
        p_tasks: tasks.map((t) => ({
          id: t.id,
          name: t.name,
          time_group: t.time_group,
          due_time: t.due_time,
          is_medication_related: t.is_medication_related,
          category: t.category,
        })),
      });
    const audits = async () =>
      (
        await db.query(
          "select count(*)::int as n from public.audit_log where circle_id = $1 and action = 'routine_template_saved' and record_id = $2",
          [circle.circleId, routineId],
        )
      ).rows[0].n as number;
    const auditsBefore = await audits();
    // Only the owner switches on the routine the intake made (R15.2, review on #66).
    // Suchith's re-review of #66: the routine left off (or not given) but the tasks sent along
    // would switch the tasks on. That is refused too, and nothing can be logged.
    // With "Can edit the plan" on. Since task 2.13 the routine save is the owner's only, so the
    // role check refuses first; the intake trigger stays as a second guard.
    await rpc("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.familyCaregiver.userId,
      p_changes: { can_edit_plan: true },
    });
    for (const p_is_active of [false, null]) {
      const tasksOnly = await rpc("familyCaregiver", "save_routine_template", {
        p_circle_id: circle.circleId,
        p_template_id: routineId,
        p_expected_version: tpl[0].version,
        p_name: "Hal's routine",
        p_is_active,
        p_tasks: tasks.map((t) => ({
          id: t.id,
          name: t.name,
          time_group: t.time_group,
          due_time: t.due_time,
          is_medication_related: t.is_medication_related,
          category: t.category,
        })),
      });
      expect(tasksOnly.error?.hint, String(p_is_active)).toBe("not_owner");
    }
    const { rows: stillOff } = await db.query(
      "select bool_or(is_active) as any_on from public.task_definitions where template_id = $1",
      [routineId],
    );
    expect(stillOff[0].any_on).toBe(false);
    // A new task (no id) sent with the draft is refused too: the insert path (#66 follow-up).
    const newTask = await rpc("familyCaregiver", "save_routine_template", {
      p_circle_id: circle.circleId,
      p_template_id: routineId,
      p_expected_version: tpl[0].version,
      p_name: "Hal's routine",
      p_is_active: false,
      p_tasks: [{ name: "Evening music", time_group: "evening" }],
    });
    expect(newTask.error?.hint).toBe("not_owner");
    // Nothing can be logged against a task of the draft.
    const logged = await rpc("familyCaregiver", "save_task_entry", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_task_definition_id: tasks[0].id,
      p_entry_date: new Date().toISOString().slice(0, 10),
      p_status: "completed",
      p_support_level: "independent",
    });
    expect(logged.error?.hint).toBe("task_not_active");
    // An active task from another routine cannot be moved into the draft (#66 follow-up).
    await db.query("begin");
    try {
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({
          sub: h.people.familyCaregiver.userId,
          role: "authenticated",
        }),
      ]);
      const other = (
        await db.query(
          "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Other routine', false, 'caregiver') returning id",
          [circle.circleId],
        )
      ).rows[0].id;
      const active = (
        await db.query(
          "insert into public.task_definitions (circle_id, template_id, name, time_group, is_active, source_type) values ($1, $2, 'Active elsewhere', 'morning', true, 'caregiver') returning id",
          [circle.circleId, other],
        )
      ).rows[0].id;
      await expect(
        db.query(
          "update public.task_definitions set template_id = $2 where id = $1",
          [active, routineId],
        ),
      ).rejects.toThrow(/Only the owner/);
    } finally {
      await db.query("rollback");
    }
    // The owner_must_activate triggers, called directly as a family caregiver (the routine save
    // is the owner's only since task 2.13, so the function no longer reaches them). Each statement
    // gets its own transaction.
    for (const sql of [
      "update public.routine_templates set is_active = true where id = $1",
      "insert into public.task_definitions (circle_id, template_id, name, time_group, is_active, source_type) values ((select circle_id from public.routine_templates where id = $1), $1, 'Direct', 'morning', true, 'caregiver')",
    ]) {
      await db.query("begin");
      try {
        await db.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({
            sub: h.people.familyCaregiver.userId,
            role: "authenticated",
          }),
        ]);
        await expect(db.query(sql, [routineId])).rejects.toThrow(
          /Only the owner can turn on the routine/,
        );
      } finally {
        await db.query("rollback");
      }
    }
    // Since task 2.13 the routine save is the owner's only, so the role check refuses first.
    const family = await activate("familyCaregiver");
    expect(family.error?.hint).toBe("not_owner");
    const { rows: still } = await db.query(
      "select is_active from public.routine_templates where id = $1",
      [routineId],
    );
    expect(still[0].is_active).toBe(false);
    expect(await audits()).toBe(auditsBefore);
    const owner = await activate("owner");
    expect(owner.error).toBeNull();
    expect(await audits()).toBe(auditsBefore + 1);
    const { rows: after } = await db.query(
      "select r.is_active, bool_and(d.is_active) as all_on from public.routine_templates r join public.task_definitions d on d.template_id = r.id where r.id = $1 group by r.is_active",
      [routineId],
    );
    expect(after[0]).toEqual({ is_active: true, all_on: true });
  });
  it("step 1 is closed once sent; step 2 can still be saved and sent, and an empty send is refused (review on #121)", async () => {
    // Submitting changes each section's status, so the screen reloads the versions first.
    const { rows: forms } = await db.query(
      "select section, version from public.intake_forms where circle_id = $1",
      [circle.circleId],
    );
    for (const f of forms) versions[f.section] = f.version;
    // Step 1 is sent, so its sections are refused, and nothing in them changes.
    for (const section of ["hearing_vision", "identity_connection"]) {
      const { error } = await rpc("owner", "save_intake_section", {
        p_circle_id: circle.circleId,
        p_section: section,
        p_answers:
          section === "identity_connection"
            ? { preferred_name: "Harold" }
            : { fields: { hearing: "Changed in the intake." } },
        p_expected_version: versions[section],
      });
      expect(error?.hint, section).toBe("step1_closed");
    }
    expect((await field("hearing")).value_text).toBe(
      "Speak on his right side.",
    );
    const { rows: person } = await db.query(
      "select preferred_name from public.person_profiles where circle_id = $1",
      [circle.circleId],
    );
    expect(person[0].preferred_name).toBe("Hal");
    // Step 2 stays open.
    await save("owner", "strengths_goals", {
      fields: { good_day: "Tomatoes watered and a walk." },
    });
    const r = (await must("owner", "submit_intake", {
      p_circle_id: circle.circleId,
    })) as Record<string, number | boolean>;
    expect(r).toMatchObject({ sections: 1, essentials_done: true });
    const none = await rpc("owner", "submit_intake", {
      p_circle_id: circle.circleId,
    });
    expect(none.error?.hint).toBe("nothing_to_submit");
  });
});

describe("more access checks (review on #66)", () => {
  it("a helper reads no intake rows directly, even after submit", async () => {
    const { rows } = await db.query(
      "select count(*)::int as n from public.intake_forms where circle_id = $1",
      [circle.circleId],
    );
    expect(rows[0].n).toBeGreaterThan(0);
    const { data, error } = await h.people.professionalHelper.client
      .from("intake_forms")
      .select("id, answers");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
  it("confirming fields gives the same refusal for a real and a missing circle (E-3)", async () => {
    for (const p of [
      "familyCaregiver",
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as Persona[])
      for (const c of [circle.circleId, randomUUID()]) {
        const { error } = await rpc(p, "confirm_intake_fields", {
          p_circle_id: c,
          p_field_ids: [randomUUID()],
        });
        expect(error?.message, p).toBe("You don't have access.");
      }
  });
});
describe("Essentials and Later (R15.7)", () => {
  it("Essentials is done once the four Essentials sections are submitted", async () => {
    const other = await seedCircle(h);
    try {
      const p = { p_circle_id: other.circleId };
      expect(await must("owner", "intake_essentials_done", p)).toBe(false);
      for (const section of [
        "identity_connection",
        "daily_support",
        "hearing_vision",
      ])
        await must("owner", "save_intake_section", {
          p_circle_id: other.circleId,
          p_section: section,
          p_answers:
            section === "identity_connection" ? { preferred_name: "Hal" } : {},
          p_expected_version: null,
        });
      await must("owner", "submit_intake", p);
      expect(await must("owner", "intake_essentials_done", p)).toBe(false);
      await must("owner", "save_intake_section", {
        p_circle_id: other.circleId,
        p_section: "stressful_situations",
        p_answers: { situations: [] },
        p_expected_version: null,
      });
      await must("owner", "submit_intake", p);
      expect(
        await must("professionalHelper", "intake_essentials_done", p),
      ).toBe(true);
    } finally {
      await other.remove();
    }
  });
});

describe("caregiver availability (R15.1, matrix)", () => {
  it("each member saves and reads their own; the owner reads everyone's; nobody else does", async () => {
    const slot = [{ days: ["mon", "tue"], from: "07:00", to: "11:00" }];
    for (const p of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[])
      await must(p, "save_my_availability", {
        p_circle_id: circle.circleId,
        p_days_and_hours: slot,
        p_limits: p === "familyCaregiver" ? "No overnights." : null,
        p_expected_version: null,
      });
    const read = async (p: Persona) =>
      (
        (
          await h.people[p].client
            .from("caregiver_availability")
            .select("member_id")
            .eq("circle_id", circle.circleId)
        ).data ?? []
      ).length;
    expect(await read("owner")).toBe(3);
    expect(await read("familyCaregiver")).toBe(1);
    expect(await read("professionalHelper")).toBe(1);
    expect(await read("nonMember")).toBe(0);
    const bad = await rpc("owner", "save_my_availability", {
      p_circle_id: circle.circleId,
      p_days_and_hours: [{ days: ["monday"], from: "7", to: "11:00" }],
      p_limits: null,
      p_expected_version: 1,
    });
    expect(bad.error?.hint).toBe("availability_invalid");
    const outsider = await rpc("nonMember", "save_my_availability", {
      p_circle_id: circle.circleId,
      p_days_and_hours: slot,
      p_limits: null,
      p_expected_version: null,
    });
    expect(outsider.error?.message).toBe("You don't have access.");
  });
});
