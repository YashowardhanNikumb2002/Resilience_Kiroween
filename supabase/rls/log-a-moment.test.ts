/**
 * Task 3.3 (OD-44, R14): Log a moment at the database layer. A tap saves at once for any tag on the
 * list, the "Did it help?" choices save, a moment marked as having shown the urgent notice stays
 * marked, and the guidance log records a tag-only request as a card pick and words as free text.
 * Functions run through the real API as each persona.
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
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as Record<string, unknown>;
}
const tap = (persona: Persona, tag: string, clientId = randomUUID()) =>
  rpc(persona, "quick_log_observation", {
    p_circle_id: circle.circleId,
    p_client_id: clientId,
    p_tag_key: tag,
  });
const details = (
  persona: Persona,
  clientId: string,
  version: number | null,
  over: Record<string, unknown> = {},
) =>
  rpc(persona, "save_abc_observation", {
    p_circle_id: circle.circleId,
    p_client_id: clientId,
    p_expected_version: version,
    p_behavior: "",
    p_tag_keys: ["agitation"],
    p_cause_checks: [],
    p_safety_answer_yes: false,
    ...over,
  });
const row = async (id: string) =>
  (await db.query("select * from public.abc_observations where id = $1", [id]))
    .rows[0];
beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
});
afterAll(async () => {
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});
describe("one tap saves the moment (R14.3, R14.2)", () => {
  it("a button under More (not shown first) saves too, as a moment to finish", async () => {
    const { rows } = await db.query(
      "select tag_key from public.circle_bar_buttons where circle_id = $1",
      [circle.circleId],
    );
    expect(rows.map((r) => r.tag_key)).not.toContain(
      "communication_frustration",
    );
    const r = await tap("professionalHelper", "communication_frustration");
    expect(r.error).toBeNull();
    const saved = await row((r.data as { id: string }).id);
    expect(saved.tag_keys).toEqual(["communication_frustration"]);
    expect(saved.needs_finishing).toBe(true);
    expect(saved.source).toBe("bar");
  });
  it("a good moment under More is saved and is not a moment to finish", async () => {
    const r = await tap("familyCaregiver", "shared_a_laugh");
    expect(r.error).toBeNull();
    expect((await row((r.data as { id: string }).id)).needs_finishing).toBe(
      false,
    );
  });
  it("an unknown tag is refused, and people outside the circle cannot save", async () => {
    expect((await tap("owner", "not_a_tag")).error?.hint).toBe("tag_unknown");
    for (const p of ["nonMember", "removedMember"] as const)
      expect((await tap(p, "agitation")).error?.message, p).toBe(
        "You don't have access.",
      );
  });
});
describe("the details, the outcome and the urgent mark (R14.4, R14.6, R14.17)", () => {
  it("a yes to the danger question marks the moment, and the mark cannot be removed", async () => {
    const clientId = randomUUID();
    const first = await must("familyCaregiver", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: clientId,
      p_tag_key: "agitation",
    });
    const marked = await must("familyCaregiver", "save_abc_observation", {
      p_circle_id: circle.circleId,
      p_client_id: clientId,
      p_expected_version: first.version,
      p_behavior: "",
      p_tag_keys: ["agitation"],
      p_safety_answer_yes: true,
    });
    expect(marked.escalation_shown).toBe(true);
    expect(marked.needs_finishing).toBe(true);
    const later = await details(
      "familyCaregiver",
      clientId,
      marked.version as number,
      {
        p_behavior: "Raised voice at the door.",
        p_safety_answer_yes: false,
      },
    );
    expect(later.error).toBeNull();
    const saved = await row(first.id as string);
    expect(saved.escalation_shown).toBe(true);
    expect(saved.needs_finishing).toBe(false);
  });
  it("every 'Did it help?' choice saves, with the things checked", async () => {
    for (const outcome of [
      "more_comfortable",
      "about_the_same",
      "more_upset",
      "not_sure",
    ]) {
      const clientId = randomUUID();
      const t = await must("owner", "quick_log_observation", {
        p_circle_id: circle.circleId,
        p_client_id: clientId,
        p_tag_key: "distress_during_hygiene",
      });
      const r = await details("owner", clientId, t.version as number, {
        p_tag_keys: ["distress_during_hygiene"],
        p_outcome: outcome,
        p_cause_checks: [
          { area: "body", item_key: "tired", note: null },
          { area: "surroundings", item_key: "too_noisy", note: null },
        ],
      });
      expect(r.error, outcome).toBeNull();
      const saved = await row(t.id as string);
      expect(saved.outcome).toBe(outcome);
      const { rows } = await db.query(
        "select area, item_key from public.abc_cause_checks where observation_id = $1 order by area",
        [t.id],
      );
      expect(rows).toEqual([
        { area: "body", item_key: "tired" },
        { area: "surroundings", item_key: "too_noisy" },
      ]);
    }
  });
  it("a moment can start from typed words alone", async () => {
    const r = await details("familyCaregiver", randomUUID(), null, {
      p_behavior: "Asked for her mother three times.",
      p_tag_keys: [],
    });
    expect(r.error).toBeNull();
    const saved = await row((r.data as { id: string }).id);
    expect(saved.source).toBe("form");
    expect(saved.needs_finishing).toBe(false);
  });
  it("a stale version is refused and the moment is unchanged", async () => {
    const clientId = randomUUID();
    const t = await must("owner", "quick_log_observation", {
      p_circle_id: circle.circleId,
      p_client_id: clientId,
      p_tag_key: "agitation",
    });
    await details("owner", clientId, t.version as number, {
      p_behavior: "First.",
    });
    const stale = await details("owner", clientId, t.version as number, {
      p_behavior: "Second.",
    });
    expect(stale.error?.hint).toBe("version_conflict");
    expect((await row(t.id as string)).behavior).toBe("First.");
  });
});
describe("tips for a tapped button (match_tags) and the guidance log", () => {
  it("a tag-only request is logged as a card pick with no question text", async () => {
    const id = await must("familyCaregiver", "record_guidance_request", {
      p_circle_id: circle.circleId,
      p_input_mode: "scenario_card",
      p_response_mode: "no_match",
      p_output_snapshot: { items: [], escalation_first: false },
      p_uncertainty_statement: "General information only.",
      p_disclaimer_version: "2026-11-25",
    });
    const { rows } = await db.query(
      "select input_mode, question_text from public.guidance_requests where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({
      input_mode: "scenario_card",
      question_text: null,
    });
  });
  it("a card can only name tags on the tag list", async () => {
    await expect(
      db.query(
        "insert into public.scenario_cards (scenario_key, slug, title, match_tags) values ('other_situation', $1, 'Test card', array['not_a_tag'])",
        [`test-${randomUUID().slice(0, 8)}`],
      ),
    ).rejects.toThrow(/tag list/);
  });
});
