/**
 * Task 3.7 (database half): handoffs and carry-forward (R5.4 to R5.14, R14.10, OD-27, OI-3).
 * Functions run through the real API as each persona. Task and observation rows go in through
 * the database connection, acting as a named person, because their writers are in other PRs.
 *
 * The story: Sam (family caregiver) works yesterday's shift and hands over to Denise
 * (professional helper), who works today. Journey J3 in the OD-44 form (task 3.10): the postponed
 * walk is added to the next shift by default, the declined bath is not added and shows as declined
 * in the summary, and a note ticked "add to profile" reaches the next caregiver.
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
const audits = async (action: string, recordId: string) =>
  Number(
    (
      await db.query(
        "select count(*) from public.audit_log where action = $1 and record_id = $2",
        [action, recordId],
      )
    ).rows[0].count,
  );

async function shift(date: string, caregiver: Persona) {
  const s = await must("owner", "save_shift", {
    p_circle_id: circle.circleId,
    p_shift_id: null,
    p_expected_version: null,
    p_shift_date: date,
    p_starts_at: `${date}T14:00:00Z`,
    p_ends_at: `${date}T22:00:00Z`,
    p_label: "Day",
    p_caregiver_ids: [h.people[caregiver].userId],
  });
  return (s as { id: string }).id;
}
async function task(name: string, medication = false) {
  const [{ id }] = await as(
    "owner",
    "insert into public.task_definitions (circle_id, template_id, name, time_group, is_medication_related, source_type) values ($1, $2, $3, 'morning', $4, 'caregiver') returning id",
    [circle.circleId, ids.template, name, medication],
  );
  return id as string;
}
async function entry(
  persona: Persona,
  taskId: string,
  status: string,
  shiftId: string,
  extra = "",
) {
  await as(
    persona,
    `insert into public.task_entries (circle_id, task_definition_id, entry_date, shift_id, client_id, status, source_type${extra ? ", " + extra.split("=")[0] : ""}) values ($1, $2, '2026-11-25', $3, $4, $5, 'caregiver'${extra ? ", " + extra.split("=")[1] : ""})`,
    [circle.circleId, taskId, shiftId, randomUUID(), status],
  );
}
/** The pre-selected choice for every unfinished task of the shift, with any changes (R5.8). */
async function choicesFor(
  persona: Persona,
  shiftId: string,
  over: Record<string, string> = {},
) {
  const summary = (await must(persona, "handoff_summary", {
    p_shift_id: shiftId,
  })) as {
    tasks: {
      task_definition_id: string;
      unfinished: boolean;
      default_choice: string | null;
    }[];
  };
  return Object.fromEntries(
    summary.tasks
      .filter((t) => t.unfinished)
      .map((t) => [
        t.task_definition_id,
        over[t.task_definition_id] ?? t.default_choice,
      ]),
  );
}
async function draftAndSubmit(
  persona: Persona,
  shiftId: string,
  fields: Record<string, unknown>,
  choices: Record<string, string> = {},
  note: string | null = null,
) {
  const clientId = randomUUID();
  const d = (await must(persona, "save_handoff_draft", {
    p_circle_id: circle.circleId,
    p_client_id: clientId,
    p_expected_version: null,
    p_shift_id: shiftId,
    p_coverage_caregiver_id: h.people[persona].userId,
    p_coverage_date: "2026-11-25",
    p_coverage_start: "2026-11-25T14:00:00Z",
    p_coverage_end: "2026-11-25T22:00:00Z",
    ...fields,
  })) as { id: string; version: number };
  // OD-44: the note and a choice for every unfinished task, then the initials (R5.5, R5.6).
  const signed = (await must(persona, "save_handoff_signoff", {
    p_circle_id: circle.circleId,
    p_client_id: clientId,
    p_expected_version: d.version,
    p_shift_id: shiftId,
    p_note: note,
    p_carry_choices: await choicesFor(persona, shiftId, choices),
  })) as { id: string; version: number };
  await must(persona, "submit_handoff", {
    p_handoff_id: d.id,
    p_expected_version: signed.version,
    p_initials: "SC",
  });
  return d.id;
}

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
  ids.walk = await task("Short walk");
  ids.bath = await task("Bath");
  ids.meds = await task("Morning medicines", true);
  ids.lunch = await task("Lunch");
  ids.older = await shift("2026-11-24", "familyCaregiver");
  ids.yesterday = await shift("2026-11-25", "familyCaregiver");
  ids.today = await shift("2026-11-26", "professionalHelper");

  await entry("familyCaregiver", ids.walk, "postponed", ids.yesterday);
  await entry(
    "familyCaregiver",
    ids.bath,
    "declined",
    ids.yesterday,
    "not_done_choices='{tired}'",
  );
  await entry("familyCaregiver", ids.meds, "not_attempted", ids.yesterday);
  await entry(
    "familyCaregiver",
    ids.lunch,
    "completed",
    ids.yesterday,
    "support_level='verbal_cue_or_reassurance'",
  );
  // Two ABC records on Sam's shift: an ordinary one, and a fall that showed the safety notice.
  for (const [behavior, escalation] of [
    ["Said 'not now' at the bath, pushed the towel away.", false],
    ["Slipped getting up from the chair. No injury seen.", true],
  ] as const) {
    const [{ id }] = await as(
      "familyCaregiver",
      "insert into public.abc_observations (circle_id, client_id, shift_id, source, behavior, escalation_shown, outcome, source_type) values ($1, gen_random_uuid(), $2, 'form', $3, $4, 'more_comfortable', 'caregiver') returning id",
      [c, ids.yesterday, behavior, escalation],
    );
    await db.query(
      "insert into public.abc_observation_tags (abc_id, tag_key, circle_id) values ($1, $2, $3)",
      [id, escalation ? "agitation" : "distress_during_hygiene", c],
    );
  }
  ids.handoff = await draftAndSubmit(
    "familyCaregiver",
    ids.yesterday,
    {
      p_completed_care: "Lunch with a little encouragement.",
      p_exceptions:
        "Walk postponed (rain). Bath declined, tired. Morning medicines not given yet: check the care plan.",
      p_observation_highlights: "Enjoyed the radio.",
      p_incidents_response:
        "Slipped from the chair at 3 pm, no injury seen, sat with him.",
      p_next_shift_priorities: "Offer the walk after lunch.",
    },
    {},
    "Offer the walk after lunch. Check the care plan for the morning medicines.",
  );
  // An older handoff, for a shift the helper was not on next.
  ids.olderHandoff = await draftAndSubmit("familyCaregiver", ids.older, {
    p_next_shift_priorities: "x",
  });
}, 60_000);

afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("journey J3: carry-forward (R5.8, done-when)", () => {
  it("by default the postponed walk is added, the medication is added as a check only, and the declined bath is not added", async () => {
    const { rows } = await db.query(
      "select task_name, kind, state, reason_choices from public.carried_over_items where handoff_id = $1 order by task_name",
      [ids.handoff],
    );
    expect(rows).toEqual([
      {
        task_name: "Morning medicines",
        kind: "medication_check",
        state: "open",
        reason_choices: null,
      },
      {
        task_name: "Short walk",
        kind: "todo",
        state: "open",
        reason_choices: null,
      },
    ]);
    const items = (
      await db.query(
        "select task_name, status, carry_choice from public.handoff_items where handoff_id = $1 order by task_name",
        [ids.handoff],
      )
    ).rows;
    expect(items).toEqual([
      { task_name: "Bath", status: "declined", carry_choice: "dont_add" },
      { task_name: "Lunch", status: "completed", carry_choice: null },
      {
        task_name: "Morning medicines",
        status: "not_attempted",
        carry_choice: "add",
      },
      { task_name: "Short walk", status: "postponed", carry_choice: "add" },
    ]);
  });

  it("each added task is on the next shift's task list, marked as added by this handoff", async () => {
    const { rows } = await db.query(
      "select task_definition_id from public.shift_tasks where shift_id = $1 and added_from_handoff_id = $2 order by task_definition_id",
      [ids.today, ids.handoff],
    );
    expect(rows.map((r) => r.task_definition_id)).toEqual(
      [ids.walk, ids.meds].sort(),
    );
  });

  it("the next caregiver's start panel shows the added tasks first, the to-do then the medication check", async () => {
    const { data } = await rpc("professionalHelper", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    expect(data.sections.map((s: { key: string }) => s.key)).toEqual([
      "carried_over",
      "latest_handoff",
      "follow_ups",
      "profile_updates",
    ]);
    expect(
      data.sections[0].items.map((i: { task_name: string; kind: string }) => [
        i.task_name,
        i.kind,
      ]),
    ).toEqual([
      ["Short walk", "to_do"],
      ["Morning medicines", "medication_check"],
    ]);
    expect(data.sections[1].handoff.id).toBe(ids.handoff);
  });

  it("the next caregiver always sees the note, the initials and the added tasks (R5.12)", async () => {
    const helper = (await must("professionalHelper", "handoff_signoff", {
      p_handoff_id: ids.handoff,
    })) as Record<string, unknown>;
    expect(helper.note).toBe(
      "Offer the walk after lunch. Check the care plan for the morning medicines.",
    );
    expect(helper.signed_initials).toBe("SC");
    expect(helper.signed_at).toBeTruthy();
    expect(
      (helper.added as { task_name: string }[]).map((a) => a.task_name),
    ).toEqual(["Morning medicines", "Short walk"]);
    // The tasks not added are for readers of the whole handoff only.
    expect(helper.not_added).toBeNull();
    const owner = (await must("owner", "handoff_signoff", {
      p_handoff_id: ids.handoff,
    })) as { not_added: { task_name: string; status: string }[] };
    expect(owner.not_added).toEqual([
      expect.objectContaining({ task_name: "Bath", status: "declined" }),
    ]);
    for (const p of ["nonMember", "removedMember"] as const)
      expect(
        (await rpc(p, "handoff_signoff", { p_handoff_id: ids.handoff })).error
          ?.message,
        p,
      ).toBe("You don't have access.");
  });

  it("the submitted handoff shows each task's status and support level (R5.7)", async () => {
    const view = await must("owner", "read_handoff", {
      p_handoff_id: ids.handoff,
    });
    const lunch = (
      view as {
        items: { task_name: string; status: string; support_level: string }[];
      }
    ).items.find((i) => i.task_name === "Lunch");
    expect(lunch).toEqual(
      expect.objectContaining({
        status: "completed",
        support_level: "verbal_cue_or_reassurance",
      }),
    );
  });
});

describe("what a helper sees (OI-3, decided by Nishita 2026-11-26)", () => {
  it("only the parts relevant to their shift: personal-detail sections start hidden", async () => {
    const view = (await must("professionalHelper", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as Record<string, unknown>;
    expect(view.view).toBe("helper");
    expect(view.next_shift_priorities).toBe("Offer the walk after lunch.");
    for (const k of [
      "completed_care",
      "exceptions",
      "observation_highlights",
      "incidents_response",
      "read_by",
    ])
      expect(view[k], k).toBeNull();
    expect(view.hidden_sections).toEqual([
      "completed_care",
      "exceptions",
      "observation_highlights",
      "incidents_response",
    ]);
  });

  it("safety exception: the record that showed the urgent notice always reaches the next caregiver", async () => {
    const view = (await must("professionalHelper", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as { observations: Record<string, unknown>[] };
    expect(view.observations).toHaveLength(1);
    expect(view.observations[0]).toEqual(
      expect.objectContaining({
        behavior: "Slipped getting up from the chair. No injury seen.",
        tag_keys: ["agitation"],
        escalation_shown: true,
        shared_for_safety: true,
        outcome: null,
      }),
    );
  });

  it("the owner can share a section; then the helper sees it, and every ABC summary", async () => {
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { handoff_sections: ["incident_details"] },
    });
    const view = (await must("professionalHelper", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as Record<string, unknown> & { observations: unknown[] };
    expect(view.incidents_response).toMatch(/Slipped from the chair/);
    expect(view.observations).toHaveLength(2);
    expect(view.exceptions).toBeNull();
    expect(
      await must("owner", "handoff_sections_for", {
        p_circle_id: circle.circleId,
        p_user_id: h.people.professionalHelper.userId,
      }),
    ).toEqual([
      "coverage",
      "next_shift_priorities",
      "carried_over",
      "incidents_response",
    ]);
    await must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { handoff_sections: [] },
    });
    const n = Number(
      (
        await db.query(
          "select count(*) from public.audit_log where action = 'member_access_changed' and circle_id = $1",
          [circle.circleId],
        )
      ).rows[0].count,
    );
    expect(n).toBe(2);
  });

  it("a helper does not see handoffs for shifts that aren't theirs, nor the tables directly", async () => {
    const other = await rpc("professionalHelper", "read_handoff", {
      p_handoff_id: ids.olderHandoff,
    });
    expect(other.error?.message).toBe("You don't have access.");
    const missing = await rpc("professionalHelper", "read_handoff", {
      p_handoff_id: randomUUID(),
    });
    expect(missing.error?.message).toBe(other.error?.message);
    for (const t of [
      "handoffs",
      "handoff_items",
      "handoff_observations",
      "handoff_addenda",
    ]) {
      const { data } = await h.people.professionalHelper.client
        .from(t)
        .select("*")
        .eq("circle_id", circle.circleId);
      expect(data, t).toEqual([]);
    }
    const sharing = await rpc("professionalHelper", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.familyCaregiver.userId,
      p_changes: { handoff_sections: [] },
    });
    expect(sharing.error?.message).toBe("You don't have access.");
  });

  it("a helper cannot write a handoff for a shift they are not on (review on #50)", async () => {
    // Otherwise they could submit one for Sam's shift and read its ABC summaries back.
    const { error } = await rpc("professionalHelper", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.yesterday,
    });
    expect(error?.message).toBe("You don't have access.");
    const { count } = await h.people.owner.client
      .from("handoffs")
      .select("id", { count: "exact", head: true })
      .eq("shift_id", ids.yesterday)
      .eq("created_by", h.people.professionalHelper.userId);
    expect(count).toBe(0);
  });
  it("the covering and next caregivers must be in the care circle", async () => {
    for (const field of ["p_next_caregiver_id", "p_coverage_caregiver_id"]) {
      for (const p of ["nonMember", "removedMember"] as Persona[]) {
        const { error } = await rpc("familyCaregiver", "save_handoff_draft", {
          p_circle_id: circle.circleId,
          p_client_id: randomUUID(),
          p_expected_version: null,
          p_shift_id: ids.yesterday,
          [field]: h.people[p].userId,
        });
        expect(error?.hint, `${field} ${p}`).toBe("caregiver_not_in_circle");
      }
    }
  });
  it("outsiders read nothing", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const { error } = await rpc(p, "read_handoff", {
        p_handoff_id: ids.handoff,
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
});

describe("drafts and submit (R5.4 to R5.6, R5.11, R5.13)", () => {
  it("pre-fills from the shift's records, with to-finish observations listed", async () => {
    const pre = (await must("familyCaregiver", "handoff_prefill", {
      p_shift_id: ids.yesterday,
    })) as Record<string, unknown[]> & { coverage: Record<string, unknown> };
    expect(
      pre.completed.map((i) => (i as { task_name: string }).task_name),
    ).toEqual(["Lunch"]);
    expect(pre.exceptions).toHaveLength(3);
    expect(pre.coverage.next_caregiver_id).toBe(
      h.people.professionalHelper.userId,
    );
  });

  it("a retried save returns the same draft; only the author sees a draft", async () => {
    const args = {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.today,
    };
    const a = (await must(
      "professionalHelper",
      "save_handoff_draft",
      args,
    )) as { id: string };
    const b = (await must(
      "professionalHelper",
      "save_handoff_draft",
      args,
    )) as { id: string };
    expect(b.id).toBe(a.id);
    ids.helperDraft = a.id;
    const owner = await rpc("owner", "read_handoff", { p_handoff_id: a.id });
    expect(owner.error?.message).toBe("You don't have access.");
    const { data } = await h.people.owner.client
      .from("handoffs")
      .select("id")
      .eq("id", a.id);
    expect(data).toEqual([]);
  });

  it("a retry with someone else's client_id does not return their draft (review on #54)", async () => {
    const client = randomUUID();
    await must("familyCaregiver", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_shift_id: ids.yesterday,
    });
    const { data, error } = await rpc("owner", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: client,
      p_expected_version: null,
      p_shift_id: ids.yesterday,
    });
    expect(data).toBeNull();
    expect(error?.message).toBe("You don't have access.");
  });
  it("only the author reads a draft's earlier versions (review on #50)", async () => {
    const saved = (await must("professionalHelper", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.today,
      p_completed_care: "First words.",
    })) as { id: string; version: number };
    await must("professionalHelper", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: (
        await db.query("select client_id from public.handoffs where id = $1", [
          saved.id,
        ])
      ).rows[0].client_id,
      p_expected_version: saved.version,
      p_shift_id: ids.today,
      p_completed_care: "Second words.",
    });
    const versions = async (p: Persona) =>
      (
        await h.people[p].client
          .from("record_versions")
          .select("id")
          .eq("table_name", "handoffs")
          .eq("record_id", saved.id)
      ).data ?? [];
    expect(await versions("professionalHelper")).toHaveLength(1);
    expect(await versions("owner")).toEqual([]);
    expect(await versions("familyCaregiver")).toEqual([]);
  });
  it("a helper taken off the shift can no longer submit or edit its handoff", async () => {
    const d = (await must("professionalHelper", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.today,
      p_coverage_caregiver_id: h.people.professionalHelper.userId,
      p_coverage_date: "2026-11-26",
      p_coverage_start: "2026-11-26T14:00:00Z",
      p_coverage_end: "2026-11-26T22:00:00Z",
      p_exceptions: "x",
      p_next_shift_priorities: "x",
    })) as { id: string; version: number };
    await db.query(
      "delete from public.shift_assignments where shift_id = $1 and user_id = $2",
      [ids.today, h.people.professionalHelper.userId],
    );
    try {
      const { error } = await rpc("professionalHelper", "submit_handoff", {
        p_handoff_id: d.id,
        p_expected_version: d.version,
        p_initials: "DH",
      });
      expect(error?.message).toBe("You don't have access.");
      // Nor edit the draft (re-review on #50).
      const client = (
        await db.query("select client_id from public.handoffs where id = $1", [
          d.id,
        ])
      ).rows[0].client_id;
      const edit = await rpc("professionalHelper", "save_handoff_draft", {
        p_circle_id: circle.circleId,
        p_client_id: client,
        p_expected_version: d.version,
        p_shift_id: ids.today,
        p_exceptions: "changed",
      });
      expect(edit.error?.message).toBe("You don't have access.");
    } finally {
      await db.query(
        "insert into public.shift_assignments (shift_id, circle_id, user_id) values ($1, $2, $3)",
        [ids.today, circle.circleId, h.people.professionalHelper.userId],
      );
    }
  });
  it("blocks submit without initials or without a choice for every unfinished task, and asks nothing else (R5.6)", async () => {
    // A fresh shift: one submitted handoff per shift (review on #50).
    const fresh = await shift("2026-11-23", "familyCaregiver");
    // Tasks of its own, so adding them does not replace the J3 items above.
    const garden = await task("Garden time");
    const tea = await task("Tea");
    await entry("familyCaregiver", garden, "postponed", fresh);
    await entry("familyCaregiver", tea, "offered", fresh);
    const clientId = randomUUID();
    const d = (await must("familyCaregiver", "save_handoff_signoff", {
      p_circle_id: circle.circleId,
      p_client_id: clientId,
      p_expected_version: null,
      p_shift_id: fresh,
      p_note: null,
      p_carry_choices: { [garden]: "add" },
    })) as { id: string; version: number };
    const submit = (version: number, initials: string) =>
      rpc("familyCaregiver", "submit_handoff", {
        p_handoff_id: d.id,
        p_expected_version: version,
        p_initials: initials,
      });
    for (const bad of ["", "  ", "S.C", "ABCDE", "12"])
      expect((await submit(d.version, bad)).error?.hint, bad).toBe(
        "initials_required",
      );
    // The offered tea has no choice yet.
    expect((await submit(d.version, "SC")).error?.hint).toBe(
      "carry_choice_required",
    );
    const v2 = (await must("familyCaregiver", "save_handoff_signoff", {
      p_circle_id: circle.circleId,
      p_client_id: clientId,
      p_expected_version: d.version,
      p_shift_id: fresh,
      p_note: "  ",
      p_carry_choices: { [garden]: "add", [tea]: "add" },
    })) as { version: number };
    // No coverage, no "nothing to report": initials and the choices are enough.
    expect((await submit(v2.version, "sc")).error).toBeNull();
    const row = (
      await db.query(
        "select signed_initials, signed_at, note, coverage_caregiver_id, coverage_start from public.handoffs where id = $1",
        [d.id],
      )
    ).rows[0];
    expect(row.signed_initials).toBe("SC");
    expect(row.signed_at).not.toBeNull();
    expect(row.note).toBeNull();
    expect(row.coverage_caregiver_id).toBe(h.people.familyCaregiver.userId);
    expect(row.coverage_start).not.toBeNull();
    // An offered task that is added is carried over to offer again, as a to-do.
    const { rows } = await db.query(
      "select task_name, kind from public.carried_over_items where handoff_id = $1 order by task_name",
      [d.id],
    );
    expect(rows).toEqual([
      { task_name: "Garden time", kind: "todo" },
      { task_name: "Tea", kind: "todo" },
    ]);
  });

  it("the summary lists every task of the shift, a task nobody recorded as not recorded, with the pre-selected choices (R5.4, R5.8)", async () => {
    const fresh = await shift("2026-11-22", "familyCaregiver");
    await db.query(
      "insert into public.shift_tasks (circle_id, shift_id, task_definition_id, created_by, source_type) values ($1, $2, $3, $4, 'caregiver')",
      [circle.circleId, fresh, ids.lunch, h.people.owner.userId],
    );
    await entry("familyCaregiver", ids.walk, "not_attempted", fresh);
    await entry("familyCaregiver", ids.bath, "needs_follow_up", fresh);
    await entry("familyCaregiver", ids.meds, "declined", fresh);
    const s = (await must("familyCaregiver", "handoff_summary", {
      p_shift_id: fresh,
    })) as {
      tasks: {
        task_name: string;
        status: string | null;
        unfinished: boolean;
        default_choice: string | null;
      }[];
    };
    const byName = Object.fromEntries(s.tasks.map((t) => [t.task_name, t]));
    expect(byName.Lunch).toMatchObject({
      status: null,
      unfinished: true,
      default_choice: "dont_add",
    });
    expect(byName["Short walk"].default_choice).toBe("add");
    expect(byName.Bath.default_choice).toBe("add");
    expect(byName["Morning medicines"].default_choice).toBe("dont_add");
    // Only someone who may write the shift's handoff reads its summary.
    for (const p of [
      "professionalHelper",
      "nonMember",
      "removedMember",
    ] as const)
      expect(
        (await rpc(p, "handoff_summary", { p_shift_id: fresh })).error?.message,
        p,
      ).toBe("You don't have access.");
  });

  it("the draft refuses a choice that is not add or don't add, a task of another plan, and a long note", async () => {
    const base = {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.yesterday,
      p_note: null,
    };
    for (const choices of [
      { [ids.walk]: "maybe" },
      { [randomUUID()]: "add" },
      { "not-an-id": "add" },
    ])
      expect(
        (
          await rpc("familyCaregiver", "save_handoff_signoff", {
            ...base,
            p_carry_choices: choices,
          })
        ).error?.hint,
      ).toBe("carry_choices_invalid");
    expect(
      (
        await rpc("familyCaregiver", "save_handoff_signoff", {
          ...base,
          p_note: "x".repeat(2001),
          p_carry_choices: {},
        })
      ).error?.hint,
    ).toBe("note_too_long");
  });

  it("one submitted handoff per shift: a second one is refused (review on #50)", async () => {
    const d = (await must("familyCaregiver", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.yesterday,
      p_coverage_caregiver_id: h.people.familyCaregiver.userId,
      p_coverage_date: "2026-11-25",
      p_coverage_start: "2026-11-25T14:00:00Z",
      p_coverage_end: "2026-11-25T22:00:00Z",
      p_exceptions: "x",
      p_next_shift_priorities: "x",
    })) as { id: string; version: number };
    const { error } = await rpc("familyCaregiver", "submit_handoff", {
      p_handoff_id: d.id,
      p_expected_version: d.version,
      p_initials: "SC",
    });
    expect(error?.hint).toBe("shift_handoff_submitted");
    // The database backstop holds too.
    await expect(
      db.query(
        "insert into public.handoffs (circle_id, shift_id, client_id, status, submitted_at, created_by, source_type) values ($1, $2, gen_random_uuid(), 'submitted', now(), $3, 'caregiver')",
        [circle.circleId, ids.yesterday, h.people.familyCaregiver.userId],
      ),
    ).rejects.toThrow(/handoffs_one_submitted_per_shift/);
  });
  it("a submitted handoff cannot be edited, only added to with an addendum (R5.11, done-when)", async () => {
    const { data: row } = await h.people.owner.client
      .from("handoffs")
      .select("client_id, version")
      .eq("id", ids.handoff)
      .single();
    const edit = await rpc("familyCaregiver", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: row!.client_id,
      p_expected_version: row!.version,
      p_shift_id: ids.yesterday,
      p_next_shift_priorities: "changed",
    });
    expect(edit.error?.hint).toBe("handoff_submitted");
    await expect(
      db.query(
        "update public.handoffs set next_shift_priorities = 'x' where id = $1",
        [ids.handoff],
      ),
    ).rejects.toThrow(/cannot be changed/);
    await expect(
      db.query("delete from public.handoffs where id = $1", [ids.handoff]),
    ).rejects.toThrow(/cannot be removed/);
    await must("familyCaregiver", "add_handoff_addendum", {
      p_handoff_id: ids.handoff,
      p_text: "The walk is fine after 3 pm too.",
    });
    const view = (await must("owner", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as { addenda: { text: string; author_id: string }[] };
    expect(view.addenda).toEqual([
      expect.objectContaining({
        text: "The walk is fine after 3 pm too.",
        author_id: h.people.familyCaregiver.userId,
      }),
    ]); // The helper on the next shift sees the correction too, even with sharing off.
    const helper = (await must("professionalHelper", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as { view: string; addenda: { text: string }[] };
    expect(helper.view).toBe("helper");
    expect(helper.addenda.map((a) => a.text)).toEqual([
      "The walk is fine after 3 pm too.",
    ]);
  });
});

describe("reads, closing items and profile notes (R5.9, R5.10, R5.14)", () => {
  it("'I've read this' is recorded once, and never blocks anything", async () => {
    // The helper closes an item before reading: nothing requires the read.
    const walk = (
      await db.query(
        "select id from public.carried_over_items where handoff_id = $1 and task_name = 'Short walk'",
        [ids.handoff],
      )
    ).rows[0].id;
    expect(
      (
        await rpc("professionalHelper", "close_carried_over_item", {
          p_item_id: walk,
          p_how: "completed",
        })
      ).error,
    ).toBeNull();
    await must("professionalHelper", "mark_handoff_read", {
      p_handoff_id: ids.handoff,
    });
    await must("professionalHelper", "mark_handoff_read", {
      p_handoff_id: ids.handoff,
    });
    expect(await audits("handoff_read", ids.handoff)).toBe(1);
    expect(await audits("carried_over_closed", walk)).toBe(1);
    const { rows } = await db.query(
      "select state, closed_by from public.carried_over_items where id = $1",
      [walk],
    );
    expect(rows[0]).toEqual({
      state: "completed",
      closed_by: h.people.professionalHelper.userId,
    });
  });

  it("closing without doing needs a reason, and a helper closes only items from their own shifts", async () => {
    const meds = (
      await db.query(
        "select id from public.carried_over_items where handoff_id = $1 and kind = 'medication_check'",
        [ids.handoff],
      )
    ).rows[0].id;
    // A helper without the verify grant cannot complete a medication check.
    expect(
      (
        await rpc("professionalHelper", "close_carried_over_item", {
          p_item_id: meds,
          p_how: "completed",
        })
      ).error?.message,
    ).toBe("You don't have access.");
    expect(
      (
        await rpc("owner", "close_carried_over_item", {
          p_item_id: meds,
          p_how: "closed",
        })
      ).error?.hint,
    ).toBe("reason_required");
    expect(
      (
        await rpc("familyCaregiver", "close_carried_over_item", {
          p_item_id: meds,
          p_how: "closed",
          p_reason: "Checked the care plan with the pharmacist.",
        })
      ).error,
    ).toBeNull();
    // A task that was not added has no carried-over item at all (OD-44).
    const bath = await db.query(
      "select id from public.carried_over_items where handoff_id = $1 and task_name = 'Bath'",
      [ids.handoff],
    );
    expect(bath.rows).toEqual([]);
  });

  it("a note ticked 'add to profile' reaches the next caregiver's start screen (J3, done-when)", async () => {
    const saved = (await must(
      "familyCaregiver",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: ids.handoff,
        p_group: "daily_support",
        p_text: "Tea at 3 helps him settle.",
      },
    )) as { id: string; status: string; profile_field_id: string };
    expect(saved.status).toBe("saved");
    const { data } = await rpc("professionalHelper", "shift_start_panel", {
      p_shift_id: ids.today,
    });
    const updates = data.sections[3].items as {
      profile_field_id: string;
      from_handoff: boolean;
    }[];
    expect(updates[0]).toEqual(
      expect.objectContaining({
        profile_field_id: saved.profile_field_id,
        from_handoff: true,
      }),
    );
    expect(await audits("handoff_profile_note_saved", saved.id)).toBe(1);
  });

  it("a helper's note is a proposal that an owner or family caregiver decides", async () => {
    const hd = (await must("professionalHelper", "save_handoff_draft", {
      p_circle_id: circle.circleId,
      p_client_id: randomUUID(),
      p_expected_version: null,
      p_shift_id: ids.today,
    })) as { id: string };
    const p = (await must(
      "professionalHelper",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: hd.id,
        p_group: "daily_support",
        p_text: "Likes the window seat.",
      },
    )) as { id: string; status: string; profile_field_id: string | null };
    expect(p).toEqual(
      expect.objectContaining({ status: "proposed", profile_field_id: null }),
    );
    expect(
      (
        await rpc("professionalHelper", "decide_profile_note", {
          p_note_id: p.id,
          p_decision: "confirm",
        })
      ).error?.message,
    ).toBe("You don't have access.");
    const d = (await must("familyCaregiver", "decide_profile_note", {
      p_note_id: p.id,
      p_decision: "confirm",
    })) as { status: string; profile_field_id: string };
    expect(d.status).toBe("confirmed");
    expect(d.profile_field_id).toBeTruthy();
    expect(await audits("handoff_profile_note_decided", p.id)).toBe(1);
  });

  it("a note that mentions medication is refused (R3.8, S-6)", async () => {
    for (const text of [
      "Give 5 mg at night",
      "Increase the dose",
      "stop taking the pill",
      "Two tablets with food",
      "Gave his meds late",
      "New medication from the pharmacy",
    ]) {
      const { error } = await rpc(
        "familyCaregiver",
        "add_profile_note_from_handoff",
        { p_handoff_id: ids.handoff, p_group: "daily_support", p_text: text },
      );
      expect(error?.hint, text).toBe("medication_in_note");
    }
  });

  it("ordinary words are not mistaken for medication (review on #50)", async () => {
    const { error } = await rpc(
      "familyCaregiver",
      "add_profile_note_from_handoff",
      {
        p_handoff_id: ids.handoff,
        p_group: "daily_support",
        p_text: "Likes to double-check the door is locked.",
      },
    );
    expect(error).toBeNull();
  });
  it("submitting writes one audit entry", async () => {
    expect(await audits("handoff_submitted", ids.handoff)).toBe(1);
  });
});

describe("names after removal (review on #22, R2.5)", () => {
  it("active members still read the name of someone who was removed; outsiders' names stay hidden", async () => {
    const removed = await h.people.owner.client
      .from("user_profiles")
      .select("id")
      .eq("id", h.people.removedMember.userId);
    expect(removed.data).toHaveLength(1);
    const outsider = await h.people.owner.client
      .from("user_profiles")
      .select("id")
      .eq("id", h.people.nonMember.userId);
    expect(outsider.data).toEqual([]);
  });
});
describe("a task carried over again (review on #50)", () => {
  it("replaces its earlier open item, so it is listed once", async () => {
    const first = await shift("2026-12-01", "familyCaregiver");
    const second = await shift("2026-12-02", "familyCaregiver");
    await entry("familyCaregiver", ids.lunch, "postponed", first);
    const h1 = await draftAndSubmit("familyCaregiver", first, {
      p_next_shift_priorities: "x",
    });
    await entry("familyCaregiver", ids.lunch, "postponed", second);
    const h2 = await draftAndSubmit("familyCaregiver", second, {
      p_next_shift_priorities: "x",
    });
    const { rows } = await db.query(
      "select handoff_id, state, close_reason from public.carried_over_items where task_definition_id = $1 and handoff_id in ($2, $3) order by created_at",
      [ids.lunch, h1, h2],
    );
    expect(rows.map((r) => [r.handoff_id, r.state])).toEqual([
      [h1, "closed"],
      [h2, "open"],
    ]);
    expect(rows[0].close_reason).toBe("Carried over again in a later handoff.");
    const meta = (
      await db.query(
        "select metadata from public.audit_log where action = 'handoff_submitted' and record_id = $1",
        [h2],
      )
    ).rows[0].metadata;
    expect(meta.replaced).toBe(1);
  });
});
describe("the declined bath in what the next caregiver reads (task 3.10, J3)", () => {
  const setParts = (parts: string[]) =>
    must("owner", "set_member_access", {
      p_circle_id: circle.circleId,
      p_user_id: h.people.professionalHelper.userId,
      p_changes: { handoff_sections: parts },
    });
  type Item = {
    task_name: string;
    status: string | null;
    support_level: string | null;
    is_medication_related: boolean;
  };
  it("with the task summary part, the next caregiver's handoff lists the bath as declined, with no support level, and the walk as postponed", async () => {
    await setParts(["task_summary"]);
    try {
      const view = (await must("professionalHelper", "read_handoff", {
        p_handoff_id: ids.handoff,
      })) as { items: Item[] };
      const bath = view.items.find((i) => i.task_name === "Bath");
      expect(bath).toMatchObject({ status: "declined", support_level: null });
      expect(view.items.find((i) => i.task_name === "Short walk")?.status).toBe(
        "postponed",
      );
      // The declined bath is information only: not among the tasks added to the next shift.
      const signoff = (await must("professionalHelper", "handoff_signoff", {
        p_handoff_id: ids.handoff,
      })) as { added: Item[]; not_added: Item[] | null };
      expect(signoff.added.map((a) => a.task_name)).not.toContain("Bath");
      expect(signoff.not_added).toBeNull();
    } finally {
      await setParts([]);
    }
  });
  it("the writer's summary and the owner's read both show the bath as declined", async () => {
    const owner = (await must("owner", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as { items: Item[] };
    expect(owner.items.find((i) => i.task_name === "Bath")?.status).toBe(
      "declined",
    );
    // The medication task is never added as anything but a check (S-4): its row says so.
    const meds = owner.items.find((i) => i.task_name === "Morning medicines");
    expect(meds?.is_medication_related).toBe(true);
  });
  it("without the part the next caregiver gets no task rows at all", async () => {
    const view = (await must("professionalHelper", "read_handoff", {
      p_handoff_id: ids.handoff,
    })) as { items: Item[] };
    expect(view.items).toEqual([]);
  });
});
