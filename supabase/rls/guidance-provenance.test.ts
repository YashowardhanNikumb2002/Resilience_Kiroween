/**
 * Task 4.6: guidance tests against the local stack (R7.3, R7.4, R7.9, R7.12, P-4, NFR-9).
 * Done when: the suite passes in CI.
 *
 * - No response shows an idea without an approved source: draft cards and draft sources never
 *   reach a response, and the database refuses a log row that names one.
 * - The urgent notice comes first whenever a red flag matches, for every role and both modes.
 * - Every request leaves exactly one provenance row and one audit entry, and the row matches
 *   what was shown.
 * - No patient text reaches the audit log or the history (the server-log half is
 *   src/app/api/guidance/route.test.ts).
 *
 * Library rows go in through the database connection, as the import does. Slugs start with
 * "t46-" and are removed at the end.
 */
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
import { DISCLAIMER_VERSION } from "@/server/guidance/engine";

let h: Harness;
let circle: SeededCircle;
let db: pg.Client;
const ids: Record<string, string> = {};
const MEMBERS: Persona[] = ["owner", "familyCaregiver", "professionalHelper"];
const DRAFT_IDEA = "Draft idea that nobody approved.";
const run = (p: Persona, over: Partial<GuidanceInput> = {}) =>
  runGuidance(h.people[p].client, {
    circleId: circle.circleId,
    mode: "free_text",
    text: "She will not take a bath today.",
    ...over,
  } as GuidanceInput);
const count = async (sql: string) =>
  Number((await db.query(sql, [circle.circleId])).rows[0].count);
const rows = () =>
  count("select count(*) from public.guidance_requests where circle_id = $1");
const audits = () =>
  count(
    "select count(*) from public.audit_log where circle_id = $1 and action = 'guidance_requested'",
  );

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  const source = (slug: string, status: "approved" | "draft") =>
    db.query(
      `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, published_or_reviewed_on,
         paraphrased_summary, applicability, limitations, terms_check_note, reviewer, approved_on, status)
       values ($1, 'Bathing', 'Test publisher', 'https://www.example.org/' || $1, '2026-11-26', 'Our words.',
         'Caregivers at home.', 'General only.', 'Link and paraphrase.', 'Nishita', '2026-11-27', $2::public.library_status)
       returning id`,
      [slug, status],
    );
  ids.approved = (await source("t46-approved", "approved")).rows[0].id;
  ids.draft = (await source("t46-draft", "draft")).rows[0].id;
  await db.query("begin");
  ids.card = (
    await db.query(
      `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
         seek_help_text, match_keywords, priority, status, reviewer, approved_on)
       values ('declined_task', 't46-bath', 'A declined bath', 'It may feel cold or rushed.',
         'Not every idea fits every person.', 'If this is new, contact the clinician.',
         '[["bath", "wash"]]', 10, 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  ids.option = (
    await db.query(
      "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 1, 'Offer a choice about when.', $2) returning id",
      [ids.card, ids.approved],
    )
  ).rows[0].id;
  await db.query("commit");
  // A draft card that matches better (two keyword groups), with a draft source. Never shown.
  ids.draftCard = (
    await db.query(
      `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
         seek_help_text, match_keywords, priority, status)
       values ('declined_task', 't46-draft-card', 'Draft card', 'x', 'x', 'x', '[["bath"], ["today"]]', 1, 'draft') returning id`,
    )
  ).rows[0].id;
  await db.query(
    "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 1, $2, $3)",
    [ids.draftCard, DRAFT_IDEA, ids.draft],
  );
}, 60_000);

afterAll(async () => {
  await circle?.remove();
  await db?.query("delete from public.scenario_cards where slug like 't46-%'");
  await db?.query(
    "delete from public.knowledge_sources where slug like 't46-%'",
  );
  await db?.end();
  await h?.cleanup();
});

describe("no idea without an approved source (R7.3, R7.4)", () => {
  it("every option shown cites an approved source; draft cards and sources never appear", async () => {
    for (const p of MEMBERS) {
      const r = await run(p);
      expect(r.ok, p).toBe(true);
      if (!r.ok) continue;
      const options = r.response.items.filter((i) => i.kind === "option");
      expect(options.length, p).toBeGreaterThan(0);
      for (const o of options)
        expect(o.kind === "option" && o.source.id, p).toBe(ids.approved);
      expect(r.response.matchedCardId, p).toBe(ids.card);
      expect(JSON.stringify(r.response), p).not.toContain(DRAFT_IDEA);
      expect(r.response.sourceIds, p).toEqual([ids.approved]);
    }
  });
  it("when the only match is a draft, the response says so and shows no ideas", async () => {
    await db.query(
      "update public.scenario_cards set status = 'draft' where id = $1",
      [ids.card],
    );
    try {
      const r = await run("owner");
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.response.responseMode).toBe("no_match");
      expect(r.response.items.some((i) => i.kind === "option")).toBe(false);
      expect(r.response.items.some((i) => i.kind === "no_match")).toBe(true);
      expect(r.response.sourceIds).toEqual([]);
    } finally {
      await db.query(
        "update public.scenario_cards set status = 'approved' where id = $1",
        [ids.card],
      );
    }
  });
  it("the database refuses a log row that cites a draft source or a draft card", async () => {
    const base = {
      p_circle_id: circle.circleId,
      p_input_mode: "free_text",
      p_output_snapshot: { items: [], escalation_first: false },
      p_uncertainty_statement: "Not every idea fits every person.",
      p_disclaimer_version: DISCLAIMER_VERSION,
      p_question_text: "x",
    };
    const draftSource = await h.people.owner.client.rpc(
      "record_guidance_request",
      {
        ...base,
        p_response_mode: "card",
        p_matched_card_id: ids.card,
        p_source_ids: [ids.draft],
      },
    );
    expect(draftSource.error?.hint).toBe("source_not_approved");
    const draftCard = await h.people.owner.client.rpc(
      "record_guidance_request",
      {
        ...base,
        p_response_mode: "card",
        p_matched_card_id: ids.draftCard,
        p_source_ids: [],
      },
    );
    // With no sources at all, the call reaches the card check and stops there.
    expect(draftCard.error?.hint).toBe("card_not_approved");
  });
});

describe("the urgent notice comes first (R7.9, S-3, property K)", () => {
  const RED_FLAGS = [
    "She fell in the bath today.",
    "All of a sudden she does not know me, and will not take a bath.",
    "He walked out the front door and we cannot find him.",
    "We couldn't find her after lunch.",
    "We could not find them at the shop.",
    "She walked out the door at night.",
    "I can't wake him.",
    // A comma or a dash does not hide a fall (review on #63 and #71).
    "She fell, asleep now.",
    "She fell - asleep now, not responding.",
  ];
  it("for every role and both modes, the notice is the first item and no idea comes before it", async () => {
    for (const p of MEMBERS) {
      const inputs: Partial<GuidanceInput>[] = [
        ...RED_FLAGS.map((text) => ({ text })),
        {
          mode: "scenario_card",
          scenarioKey: "declined_task",
          text: undefined,
          safetyYes: true,
        },
      ];
      for (const input of inputs) {
        const r = await run(p, input);
        const label = `${p}: ${JSON.stringify(input)}`;
        expect(r.ok, label).toBe(true);
        if (!r.ok) continue;
        expect(r.response.items[0].kind, label).toBe("escalation");
        expect(r.response.escalationFirst, label).toBe(true);
        const { rows: logged } = await db.query(
          "select output_snapshot from public.guidance_requests where id = $1",
          [r.requestId],
        );
        expect(logged[0].output_snapshot.items[0].kind, label).toBe(
          "escalation",
        );
        expect(logged[0].output_snapshot.escalation_first, label).toBe(true);
      }
    }
  });
});

describe("the broad phrases, both ways (review on #71)", () => {
  it("'fell asleep' shows no notice; 'can't find my keys' does, which we accept", async () => {
    const asleep = await run("owner", { text: "He fell asleep in his chair." });
    expect(asleep.ok).toBe(true);
    expect(asleep.response.items[0].kind).not.toBe("escalation");
    // A known false alarm from "can't find" followed by anything (tasks.md, 4.3). A missed person
    // is worse than an extra notice.
    const keys = await run("owner", { text: "I can't find my keys." });
    expect(keys.ok).toBe(true);
    expect(keys.response.items[0].kind).toBe("escalation");
  });
});
describe("every request leaves one provenance row (R7.12, property H)", () => {
  it("one row and one audit entry per request, on every path, matching what was shown", async () => {
    const paths: [Persona, Partial<GuidanceInput>][] = [
      ["owner", {}],
      ["familyCaregiver", { text: "Something with no card at all." }],
      ["professionalHelper", { text: "She fell in the bath today." }],
      [
        "familyCaregiver",
        {
          mode: "scenario_card",
          scenarioKey: "declined_task",
          text: undefined,
        },
      ],
    ];
    for (const [p, input] of paths) {
      const label = `${p}: ${JSON.stringify(input)}`;
      const [rowsBefore, auditsBefore] = [await rows(), await audits()];
      const r = await run(p, input);
      expect(r.ok, label).toBe(true);
      if (!r.ok) continue;
      expect(await rows(), label).toBe(rowsBefore + 1);
      expect(await audits(), label).toBe(auditsBefore + 1);
      const { rows: logged } = await db.query(
        `select user_id, response_mode, matched_card_id, source_ids, red_flag_rule_ids, uncertainty_statement,
                disclaimer_version, question_text, output_snapshot, consent_in_effect
           from public.guidance_requests where id = $1`,
        [r.requestId],
      );
      expect(logged[0], label).toMatchObject({
        user_id: h.people[p].userId,
        response_mode: r.response.responseMode,
        matched_card_id: r.response.matchedCardId,
        source_ids: r.response.sourceIds,
        uncertainty_statement: r.response.uncertaintyStatement,
        disclaimer_version: DISCLAIMER_VERSION,
        question_text:
          input.mode === "scenario_card"
            ? null
            : (input.text ?? "She will not take a bath today."),
      });
      expect(logged[0].output_snapshot.items, label).toEqual(
        JSON.parse(JSON.stringify(r.response.items)),
      );
    }
  });
  it("an outsider leaves no row and no entry", async () => {
    const [rowsBefore, auditsBefore] = [await rows(), await audits()];
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      const r = await run(p);
      expect(r.ok, p).toBe(false);
    }
    expect(await rows()).toBe(rowsBefore);
    expect(await audits()).toBe(auditsBefore);
  });
});

describe("no patient text outside the guidance log (P-4, NFR-9)", () => {
  it("the caregiver's words are in the guidance log only, never in the audit log or the history", async () => {
    const words = "Rosalind cried at the bath and asked for her late husband.";
    const r = await run("familyCaregiver", { text: words });
    expect(r.ok).toBe(true);
    const inAudit = await db.query(
      "select count(*) from public.audit_log where circle_id = $1 and (metadata::text ilike '%Rosalind%' or metadata::text ilike '%husband%')",
      [circle.circleId],
    );
    expect(Number(inAudit.rows[0].count)).toBe(0);
    const inHistory = await db.query(
      "select count(*) from public.record_versions where circle_id = $1 and data::text ilike '%Rosalind%'",
      [circle.circleId],
    );
    expect(Number(inHistory.rows[0].count)).toBe(0);
    const entry = await db.query(
      "select metadata from public.audit_log where record_id = $1 and action = 'guidance_requested'",
      [r.ok ? r.requestId : null],
    );
    expect(entry.rows).toHaveLength(1);
    for (const value of Object.values(entry.rows[0].metadata as object))
      expect(String(value)).not.toMatch(/Rosalind|bath|husband/i);
  });
  it("another caregiver cannot read someone else's question; the owner can", async () => {
    const r = await run("professionalHelper", {
      text: "Private words from the helper about the bath.",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const family = await h.people.familyCaregiver.client
      .from("guidance_requests")
      .select("question_text")
      .eq("id", r.requestId);
    expect(family.data).toEqual([]);
    const owner = await h.people.owner.client
      .from("guidance_requests")
      .select("question_text")
      .eq("id", r.requestId);
    expect(owner.data).toEqual([
      { question_text: "Private words from the helper about the bath." },
    ]);
  });
});
