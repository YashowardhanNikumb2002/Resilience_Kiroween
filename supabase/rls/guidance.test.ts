/**
 * Task 4.3: the guidance service end to end, as each persona, against the local stack (R7.1 to
 * R7.12, S-3, review on #22). Done when: with no approved match the response says so and shows
 * general safety information, and any red-flag match puts the escalation notice before every
 * suggestion.
 *
 * Library rows go in through the database connection, as the import does. Slugs start with
 * "t43-" and are removed at the end.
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
import { runGuidance, type GuidanceInput } from "@/server/guidance/respond";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
const run = (p: Persona, over: Partial<GuidanceInput> = {}) =>
  runGuidance(h.people[p].client, {
    circleId: circle.circleId,
    mode: "free_text",
    text: "He wants to go out to the store.",
    ...over,
  } as GuidanceInput);
const rpc = (p: Persona, fn: string, args: Record<string, unknown>) =>
  h.people[p].client.rpc(fn, args);
async function as(p: Persona, sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[p].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(sql, params);
    await db.query("commit");
    return rows;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const c = circle.circleId;
  await rpc("owner", "save_person_profile", {
    p_circle_id: c,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  // Two confirmed fields for guidance: one helpers can see, one they cannot.
  for (const [key, value, helper] of [
    ["hearing", "right", true],
    ["private_note", "Kept private.", false],
  ] as const)
    await db.query(
      `insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text, helper_visible, usable_for_guidance, review_status, created_by, source_type)
       select p.id, p.circle_id, 'daily_support', $2, $3, $4, true, 'confirmed', $5, 'seed' from public.person_profiles p where p.circle_id = $1`,
      [c, key, value, helper, h.people.owner.userId],
    );
  ids.source = (
    await db.query(
      `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, published_or_reviewed_on, paraphrased_summary, applicability, limitations, terms_check_note, reviewer, approved_on, status)
       values ('t43-wandering', 'Wandering', 'Alzheimer''s Association', 'https://www.alz.org/help-support/caregiving/stages-behaviors/wandering', '2026-11-26', 'Our words.', 'Caregivers at home.', 'General only.', 'Link and paraphrase.', 'Nishita', '2026-11-27', 'approved') returning id`,
    )
  ).rows[0].id;
  await db.query("begin");
  ids.card = (
    await db.query(
      `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement, seek_help_text, match_keywords, priority, status, reviewer, approved_on)
       values ('outing_conflict', 't43-go-out', 'Wants to go out', 'It may be about something that matters.', 'These ideas cannot guarantee they will stay safe.', 'If they are missing, call 911.', '[["go out", "leave"], ["store"]]', 10, 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  await db.query(
    `insert into public.scenario_card_options (card_id, position, option_text, source_id, preference_template) values
       ($1, 1, 'Say back what they want in a calm voice.', $2, 'Face {preferred_name} and speak on the {hearing} side.'),
       ($1, 2, 'Check the basics first: water, a snack, the toilet.', $2, 'Mind this: {private_note}')`,
    [ids.card, ids.source],
  );
  await db.query("commit");
  ids.fall = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
       values ('t43-fall', 'Fall or injury', 'keyword', '{"any": ["had a fall", "fell"]}', 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  ids.tasks = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
       values ('t43-tasks', 'Repeatedly unresolved tasks', 'record', '{"signal": "unresolved_tasks"}', 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  ids.flag = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
       values ('t43-record-flag', 'Record flag', 'record', '{"signal": "record_flag"}', 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  ids.safety = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
       values ('t43-safety', 'Safety check', 'answer', '{"signal": "safety_yes"}', 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  // A draft rule is never used.
  await db.query(
    `insert into public.red_flag_rules (slug, category, kind, pattern_or_params) values ('t43-draft', 'Proposed', 'keyword', '{"any": ["store"]}')`,
  );
}, 60_000);

afterAll(async () => {
  await db?.query("delete from public.guidance_requests where circle_id = $1", [
    circle?.circleId,
  ]);
  await db?.query("delete from public.scenario_cards where slug like 't43-%'");
  await db?.query(
    "delete from public.knowledge_sources where slug like 't43-%'",
  );
  await db?.query("delete from public.red_flag_rules where slug like 't43-%'");
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("consent and record signals (review on #22, R7.8, R7.9)", () => {
  it("every active member reads only the two consent flags; outsiders are refused", async () => {
    for (const p of [
      "owner",
      "familyCaregiver",
      "professionalHelper",
    ] as Persona[]) {
      const { data, error } = await rpc(p, "guidance_consent", {
        p_circle_id: circle.circleId,
      });
      expect(error, p).toBeNull();
      expect(data, p).toEqual([
        { personalized_guidance: true, ai_assistance: false },
      ]);
    }
    for (const p of ["nonMember", "removedMember"] as Persona[])
      for (const c of [circle.circleId, randomUUID()]) {
        const { error } = await rpc(p, "guidance_consent", { p_circle_id: c });
        expect(error?.message, p).toBe("You don't have access.");
      }
  });
  it("signals are true or false only, and follow the records", async () => {
    const signals = async () =>
      (
        await rpc("professionalHelper", "guidance_record_signals", {
          p_circle_id: circle.circleId,
        })
      ).data;
    expect(await signals()).toEqual({
      unresolved_tasks: false,
      escalating_support: false,
      record_flag: false,
    });
    // A walk not completed on its 3 most recent recorded days.
    const [{ id: template }] = await as(
      "owner",
      "insert into public.routine_templates (circle_id, name, is_active, source_type) values ($1, 'Daily', true, 'caregiver') returning id",
      [circle.circleId],
    );
    const [{ id: walk }] = await as(
      "owner",
      "insert into public.task_definitions (circle_id, template_id, name, time_group, source_type) values ($1, $2, 'Walk', 'afternoon', 'caregiver') returning id",
      [circle.circleId, template],
    );
    for (const [days, status] of [
      [3, "completed"],
      [2, "postponed"],
      [1, "not_attempted"],
    ] as const)
      await as(
        "familyCaregiver",
        "insert into public.task_entries (circle_id, task_definition_id, entry_date, client_id, status, source_type) values ($1, $2, current_date - $3::int, gen_random_uuid(), $4, 'caregiver')",
        [circle.circleId, walk, days, status],
      );
    expect((await signals()).unresolved_tasks).toBe(false);
    await as(
      "familyCaregiver",
      "insert into public.task_entries (circle_id, task_definition_id, entry_date, client_id, status, source_type) values ($1, $2, current_date, gen_random_uuid(), 'postponed', 'caregiver')",
      [circle.circleId, walk],
    );
    expect((await signals()).unresolved_tasks).toBe(true);
    // An observation by someone else that showed the urgent notice: the helper learns only "true".
    await as(
      "familyCaregiver",
      "insert into public.abc_observations (circle_id, client_id, source, behavior, escalation_shown, source_type) values ($1, gen_random_uuid(), 'form', 'Slipped getting up.', true, 'caregiver')",
      [circle.circleId],
    );
    expect((await signals()).record_flag).toBe(true);
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const { error } = await rpc(p, "guidance_record_signals", {
        p_circle_id: circle.circleId,
      });
      expect(error?.message, p).toBe("You don't have access.");
    }
  });
});

describe("the guidance service (4.3 done-when)", () => {
  it("any red-flag match puts the urgent notice before every suggestion, and it is recorded", async () => {
    const r = await run("familyCaregiver", {
      text: "He fell and now wants to go out to the store.",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.response.items[0].kind).toBe("escalation");
    expect(r.response.redFlagRuleIds).toContain(ids.fall);
    const { rows } = await db.query(
      "select red_flag_rule_ids, response_mode, output_snapshot->>'escalation_first' as first, question_text from public.guidance_requests where id = $1",
      [r.requestId],
    );
    expect(rows[0].red_flag_rule_ids).toContain(ids.fall);
    expect(rows[0]).toMatchObject({
      response_mode: "card",
      first: "true",
      question_text: "He fell and now wants to go out to the store.",
    });
  });
  it("with no approved match, the response says so and shows general safety information", async () => {
    const r = await run("owner", { text: "Something else entirely." });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const kinds = r.response.items.map((i) => i.kind);
    expect(kinds).toContain("no_match");
    expect(kinds.slice(-3)).toEqual(["uncertainty", "seek_help", "disclaimer"]);
    expect(kinds).not.toContain("option");
    expect(r.response.responseMode).toBe("no_match");
  });
  it("record signals and the danger answer also show the urgent notice", async () => {
    const r = await run("owner", {
      mode: "scenario_card",
      scenarioKey: "outing_conflict",
      text: undefined,
      safetyYes: true,
    });
    expect(r.ok && r.response.redFlagRuleIds).toEqual(
      expect.arrayContaining([ids.safety, ids.tasks]),
    );
    expect(r.ok && r.response.items[0].kind).toBe("escalation");
  });
  it("a draft rule is never used", async () => {
    const r = await run("owner");
    expect(r.ok && r.response.redFlagRuleIds).not.toContain("t43-draft");
  });
  it("context uses only fields this caregiver may read: a helper never gets a hidden field (R7.8)", async () => {
    const helper = await run("professionalHelper");
    expect(helper.ok).toBe(true);
    if (!helper.ok) return;
    const fields = helper.response.contextRefs.map((c) => c.field);
    expect(fields).toEqual(["hearing"]);
    const text = JSON.stringify(helper.response.items);
    expect(text).toContain("Face Hal and speak on the right side.");
    expect(text).not.toContain("Kept private.");
    const owner = await run("owner");
    expect(
      owner.ok && owner.response.contextRefs.map((c) => c.field).sort(),
    ).toEqual(["hearing", "private_note"]);
  });
  it("without consent, no personal lines and no context: General guidance only", async () => {
    await db.query(
      "update public.consents set revoked_at = now() where circle_id = $1 and revoked_at is null",
      [circle.circleId],
    );
    try {
      const r = await run("owner");
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.response.contextRefs).toEqual([]);
      expect(r.response.items.some((i) => i.kind === "general_only")).toBe(
        true,
      );
      expect(JSON.stringify(r.response.items)).not.toContain("Hal");
    } finally {
      await db.query(
        "update public.consents set revoked_at = null where circle_id = $1",
        [circle.circleId],
      );
    }
  });
  it("outsiders get no library content, the same way for a real and a missing circle", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[])
      for (const c of [circle.circleId, randomUUID()]) {
        const r = await runGuidance(h.people[p].client, {
          circleId: c,
          mode: "free_text",
          text: "go out",
        });
        expect(r.ok, p).toBe(false);
        expect(!r.ok && r.reason, p).toBe("not_allowed");
        expect(JSON.stringify(r.response.items)).not.toContain("calm voice");
      }
  });
});
