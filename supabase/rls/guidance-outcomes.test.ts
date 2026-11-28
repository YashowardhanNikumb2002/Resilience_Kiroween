/**
 * Task 4.5: "I tried this" links a guidance tip to an observation (R7.11, R14.8, R6.7, R6.8).
 * Done when: the linked entry shows the tip and the outcome the caregiver chose, with no causal
 * wording.
 *
 * Guidance responses are recorded here through record_guidance_request() with the snapshot shape
 * the 4.3 engine writes (`items` with `kind: "option"`, `optionId`, `text`, `source`).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  createHarness,
  seedCircle,
  type Harness,
  type Persona,
  type SeededCircle,
} from "./harness";
import { STANDARD_TEXTS } from "../../src/content/standard-texts";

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
const ids: Record<string, string> = {};
const TIP = "Some caregivers find it helps to offer a choice about when.";
const PERSONAL = "Hal likes to hear the plan for the day first.";
/** A recorded guidance response showing one tip, as `persona`. */
const respond = (persona: Persona, optionId = ids.option, text = TIP) =>
  must(persona, "record_guidance_request", {
    p_circle_id: circle.circleId,
    p_input_mode: "scenario_card",
    p_response_mode: "card",
    p_output_snapshot: {
      items: [
        { kind: "title", text: "A declined task" },
        {
          kind: "option",
          label: "Suggestion",
          optionId,
          position: 1,
          text,
          source: { id: ids.source, title: "Bathing" },
          personal: { text: PERSONAL, label: "Recorded", fieldIds: [] },
        },
        { kind: "uncertainty", text: "Not every idea fits every person." },
      ],
      escalation_first: false,
    },
    p_uncertainty_statement: "Not every idea fits every person.",
    p_disclaimer_version: "2026-11-25",
    p_matched_card_id: ids.card,
    p_source_ids: [ids.source],
  }) as Promise<string>;
/** An observation written by `persona` (no writer function on main yet; 3.2 adds it). */
async function observation(persona: Persona) {
  await db.query("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: h.people[persona].userId, role: "authenticated" }),
    ]);
    const { rows } = await db.query(
      "insert into public.abc_observations (circle_id, client_id, source, behavior, source_type) values ($1, gen_random_uuid(), 'form', 'Did not want the bath.', 'caregiver') returning id, version",
      [circle.circleId],
    );
    await db.query("commit");
    return rows[0] as { id: string; version: number };
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}
type Linked = {
  id: string;
  version: number;
  tip_text: string | null;
  outcome: string | null;
};
const link = (
  persona: Persona,
  o: { id: string; version: number },
  over: Record<string, unknown>,
) =>
  rpc(persona, "link_guidance_tip", {
    p_observation_id: o.id,
    p_expected_version: o.version,
    ...over,
  });

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  // One approved source, card and option (the library is global; removed in afterAll).
  ids.source = (
    await db.query(
      `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, published_or_reviewed_on,
         paraphrased_summary, applicability, limitations, terms_check_note, reviewer, approved_on, status)
       values ('t45-source', 'Bathing', 'Test publisher', 'https://www.example.org/bathing', '2026-11-26',
         'Our words.', 'Caregivers at home.', 'General only.', 'Link and paraphrase.', 'Nishita', '2026-11-27', 'approved')
       returning id`,
    )
  ).rows[0].id;
  await db.query("begin");
  ids.card = (
    await db.query(
      `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
         seek_help_text, status, reviewer, approved_on)
       values ('declined_task', 't45-card', 'A declined task', 'It may feel rushed.', 'Not every idea fits every person.',
         'If this is new, contact the clinician.', 'approved', 'Nishita', '2026-11-27') returning id`,
    )
  ).rows[0].id;
  ids.option = (
    await db.query(
      "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 1, $2, $3) returning id",
      [ids.card, TIP, ids.source],
    )
  ).rows[0].id;
  await db.query("commit");
}, 60_000);

afterAll(async () => {
  // The circle first: its guidance requests point at the test card.
  await circle?.remove();
  await db?.query("delete from public.scenario_cards where slug = 't45-card'");
  await db?.query(
    "delete from public.knowledge_sources where slug = 't45-source'",
  );
  await db?.end();
  await h?.cleanup();
});

describe("I tried this (4.5 done-when)", () => {
  it("links the tip and the chosen outcome; the entry shows the tip as it was shown", async () => {
    const request = await respond("familyCaregiver");
    const o = await observation("familyCaregiver");
    const { data, error } = await link("familyCaregiver", o, {
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
      p_outcome: "more_comfortable",
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      tip_text: TIP,
      outcome: "more_comfortable",
      version: o.version + 1,
    });
    // Anyone who reads the observation sees the tip, without the guidance log.
    const read = await h.people.owner.client
      .from("abc_observations")
      .select(
        "guidance_request_id, guidance_option_id, tip_text, tip_source_id, outcome",
      )
      .eq("id", o.id);
    expect(read.data).toEqual([
      {
        guidance_request_id: request,
        guidance_option_id: ids.option,
        tip_text: TIP,
        tip_source_id: ids.source,
        outcome: "more_comfortable",
      },
    ]);
  });
  it("copies the tip only, never the personal line from the profile", async () => {
    const request = await respond("owner");
    const o = await observation("owner");
    await link("owner", o, {
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
    });
    const { rows } = await db.query(
      "select to_jsonb(o) as row from public.abc_observations o where id = $1",
      [o.id],
    );
    expect(JSON.stringify(rows[0].row)).not.toContain(PERSONAL);
  });
  it("links from the guidance side too: the response lists its observations (R6.8)", async () => {
    const request = await respond("familyCaregiver");
    const o = await observation("familyCaregiver");
    await link("familyCaregiver", o, { p_guidance_request_id: request });
    const back = await h.people.familyCaregiver.client
      .from("abc_observations")
      .select("id, guidance_option_id, tip_text")
      .eq("guidance_request_id", request);
    // "Record what happened" with no tip picked links the response only.
    expect(back.data).toEqual([
      { id: o.id, guidance_option_id: null, tip_text: null },
    ]);
  });
  it("the outcome is the caregiver's choice; linking alone sets none, and unlinking keeps it", async () => {
    const request = await respond("owner");
    const o = await observation("owner");
    const first = (await must("owner", "link_guidance_tip", {
      p_observation_id: o.id,
      p_expected_version: o.version,
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
    })) as Linked;
    expect(first.outcome).toBeNull();
    const chosen = (await must("owner", "link_guidance_tip", {
      p_observation_id: o.id,
      p_expected_version: first.version,
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
      p_outcome: "still_distressed",
    })) as Linked;
    expect(chosen.outcome).toBe("still_distressed");
    const removed = (await must("owner", "link_guidance_tip", {
      p_observation_id: o.id,
      p_expected_version: chosen.version,
      p_guidance_request_id: null,
    })) as Linked;
    expect(removed).toMatchObject({
      tip_text: null,
      outcome: "still_distressed",
    });
    // Each change is a version, so the history shows the earlier link.
    const { rows } = await db.query(
      "select data->>'tip_text' as tip from public.record_versions where table_name = 'abc_observations' and record_id = $1 order by version",
      [o.id],
    );
    expect(rows.map((r) => r.tip)).toEqual([null, TIP, TIP]);
  });
});

describe("who may link what", () => {
  it("only an approved option of the response's matched card, and only with its response", async () => {
    const request = await respond("owner");
    const o = await observation("owner");
    const other = await link("owner", o, {
      p_guidance_request_id: request,
      p_guidance_option_id: randomUUID(),
    });
    expect(other.error?.hint).toBe("tip_not_approved");
    const alone = await link("owner", o, {
      p_guidance_request_id: null,
      p_guidance_option_id: ids.option,
    });
    expect(alone.error?.hint).toBe("tip_without_guidance");
    const stale = await link(
      "owner",
      { ...o, version: o.version + 3 },
      {
        p_guidance_request_id: request,
      },
    );
    expect(stale.error?.hint).toBe("version_conflict");
  });
  it("a helper links only their own observation, to their own response", async () => {
    const mine = await observation("professionalHelper");
    const myRequest = await respond("professionalHelper");
    const ok = await link("professionalHelper", mine, {
      p_guidance_request_id: myRequest,
      p_guidance_option_id: ids.option,
    });
    expect(ok.error).toBeNull();
    const sams = await observation("familyCaregiver");
    const notMine = await link("professionalHelper", sams, {
      p_guidance_request_id: myRequest,
    });
    expect(notMine.error?.message).toBe("You don't have access.");
    const mine2 = await observation("professionalHelper");
    const ownerRequest = await respond("owner");
    const theirs = await link("professionalHelper", mine2, {
      p_guidance_request_id: ownerRequest,
    });
    expect(theirs.error?.message).toBe("You don't have access.");
  });
  it("a family caregiver cannot link someone else's response; the owner can", async () => {
    const request = await respond("professionalHelper");
    const o = await observation("familyCaregiver");
    const family = await link("familyCaregiver", o, {
      p_guidance_request_id: request,
    });
    expect(family.error?.message).toBe("You don't have access.");
    const owner = await link("owner", o, { p_guidance_request_id: request });
    expect(owner.error).toBeNull();
  });
  it("outsiders get the same answer for a real and a missing observation (E-3)", async () => {
    const request = await respond("owner");
    const o = await observation("owner");
    for (const p of ["nonMember", "removedMember"] as Persona[])
      for (const id of [o.id, randomUUID()]) {
        const { error } = await rpc(p, "link_guidance_tip", {
          p_observation_id: id,
          p_expected_version: 1,
          p_guidance_request_id: request,
        });
        expect(error?.message, p).toBe("You don't have access.");
      }
  });
  it("for every writer, the response must be in the observation's circle, and a tip keeps its text", async () => {
    const o = await observation("owner");
    const otherCircle = (
      await db.query(
        "insert into public.care_circles (name, time_zone, created_by) values ('Other circle (test)', 'UTC', $1) returning id",
        [h.people.owner.userId],
      )
    ).rows[0].id;
    try {
      const foreign = (
        await db.query(
          `insert into public.guidance_requests (circle_id, user_id, input_mode, response_mode, consent_in_effect,
             output_snapshot, uncertainty_statement, disclaimer_version)
           values ($1, $2, 'free_text', 'no_match', false, '{}', 'x', '2026-11-25') returning id`,
          [otherCircle, h.people.owner.userId],
        )
      ).rows[0].id;
      await expect(
        db.query(
          "update public.abc_observations set guidance_request_id = $2 where id = $1",
          [o.id, foreign],
        ),
      ).rejects.toThrow(/same care circle/);
    } finally {
      await db.query("delete from public.care_circles where id = $1", [
        otherCircle,
      ]);
    }
    const request = await respond("owner");
    await expect(
      db.query(
        "update public.abc_observations set guidance_request_id = $2, guidance_option_id = $3 where id = $1",
        [o.id, request, ids.option],
      ),
    ).rejects.toThrow(/abc_observations_tip_text/);
  });
});

describe("a tip comes only from the approved library (review on #70)", () => {
  const FORGED = "Tell him the car is broken so he stays home.";
  it("a forged snapshot text is never copied: the library's text is", async () => {
    // record_guidance_request stores the snapshot as sent, so anyone could write this.
    const request = await respond("familyCaregiver", ids.option, FORGED);
    const o = await observation("familyCaregiver");
    const linked = (await must("familyCaregiver", "link_guidance_tip", {
      p_observation_id: o.id,
      p_expected_version: o.version,
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
    })) as Linked;
    expect(linked.tip_text).toBe(TIP);
    const { rows } = await db.query(
      "select tip_text from public.abc_observations where id = $1",
      [o.id],
    );
    expect(rows[0].tip_text).not.toContain("car is broken");
  });
  it("an option from another card, or not approved, is refused", async () => {
    await db.query("begin");
    const otherCard = (
      await db.query(
        `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
           seek_help_text, status, reviewer, approved_on)
         values ('outing_conflict', 't45-other', 'Other', 'x', 'x', 'x', 'approved', 'Nishita', '2026-11-27') returning id`,
      )
    ).rows[0].id;
    const otherOption = (
      await db.query(
        "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 1, 'Another idea.', $2) returning id",
        [otherCard, ids.source],
      )
    ).rows[0].id;
    await db.query("commit");
    try {
      // The response matched the first card, so the other card's option is not one of its ideas.
      const request = await respond("owner", otherOption);
      const o = await observation("owner");
      const { error } = await link("owner", o, {
        p_guidance_request_id: request,
        p_guidance_option_id: otherOption,
      });
      expect(error?.hint).toBe("tip_not_approved");
    } finally {
      await db.query("delete from public.scenario_cards where id = $1", [
        otherCard,
      ]);
    }
  });
  it("an unapproved card, an unapproved source, or a source the response did not cite is refused (#70 follow-up)", async () => {
    const o = await observation("owner");
    // A source the response did not cite: the option is real, but source_ids leaves it out.
    const uncited = await must("owner", "record_guidance_request", {
      p_circle_id: circle.circleId,
      p_input_mode: "scenario_card",
      p_response_mode: "card",
      p_output_snapshot: { items: [], escalation_first: false },
      p_uncertainty_statement: "Not every idea fits every person.",
      p_disclaimer_version: "2026-11-25",
      p_matched_card_id: ids.card,
      p_source_ids: [],
    });
    const notCited = await link("owner", o, {
      p_guidance_request_id: uncited,
      p_guidance_option_id: ids.option,
    });
    expect(notCited.error?.hint).toBe("tip_not_approved");
    // The card or the source moved out of approved after the response was recorded.
    const request = await respond("owner");
    for (const sql of [
      "update public.scenario_cards set status = 'draft' where id = $1",
      "update public.knowledge_sources set status = 'retired' where id = $1",
    ]) {
      await db.query("begin");
      try {
        if (sql.includes("knowledge_sources")) {
          // A source cannot leave approved while an approved card uses it, so the card goes too.
          await db.query(
            "update public.scenario_cards set status = 'draft' where id = $1",
            [ids.card],
          );
          await db.query(sql, [ids.source]);
        } else await db.query(sql, [ids.card]);
        await db.query("commit");
        const { error } = await link("owner", o, {
          p_guidance_request_id: request,
          p_guidance_option_id: ids.option,
        });
        expect(error?.hint, sql).toBe("tip_not_approved");
      } finally {
        await db.query("begin");
        await db.query(
          "update public.knowledge_sources set status = 'approved' where id = $1",
          [ids.source],
        );
        await db.query(
          "update public.scenario_cards set status = 'approved' where id = $1",
          [ids.card],
        );
        await db.query("commit");
      }
    }
  });
  it("a linked tip keeps its text when the library option changes later, and an ordinary edit leaves it alone (#70 follow-up)", async () => {
    const request = await respond("familyCaregiver");
    const o = await observation("familyCaregiver");
    const linked = (await must("familyCaregiver", "link_guidance_tip", {
      p_observation_id: o.id,
      p_expected_version: o.version,
      p_guidance_request_id: request,
      p_guidance_option_id: ids.option,
    })) as Linked;
    await db.query(
      "update public.scenario_card_options set option_text = 'Changed in the library.' where id = $1",
      [ids.option],
    );
    try {
      const { rows } = await db.query(
        "select tip_text, client_id from public.abc_observations where id = $1",
        [o.id],
      );
      expect(rows[0].tip_text).toBe(TIP);
      // The ABC form's writer (3.2) edits the record without touching the tip columns.
      const edited = await rpc("familyCaregiver", "save_abc_observation", {
        p_circle_id: circle.circleId,
        p_client_id: rows[0].client_id,
        p_expected_version: linked.version,
        p_behavior: "Did not want the bath. Calmer after a while.",
      });
      expect(edited.error).toBeNull();
      const { rows: after } = await db.query(
        "select tip_text, guidance_option_id, guidance_request_id from public.abc_observations where id = $1",
        [o.id],
      );
      expect(after[0]).toEqual({
        tip_text: TIP,
        guidance_option_id: ids.option,
        guidance_request_id: request,
      });
    } finally {
      await db.query(
        "update public.scenario_card_options set option_text = $2 where id = $1",
        [ids.option, TIP],
      );
    }
  });
  it("for any signed-in writer, a direct write with made-up tip text or someone else's response is refused", async () => {
    const request = await respond("owner");
    const o = await observation("familyCaregiver");
    const asFamily = async (sql: string, params: unknown[]) => {
      await db.query("begin");
      try {
        await db.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({
            sub: h.people.familyCaregiver.userId,
            role: "authenticated",
          }),
        ]);
        await db.query(sql, params);
      } finally {
        await db.query("rollback");
      }
    };
    // Not their response.
    await expect(
      asFamily(
        "update public.abc_observations set guidance_request_id = $2 where id = $1",
        [o.id, request],
      ),
    ).rejects.toThrow(/access/);
    // Their own response, but text that is not the library's.
    const mine = await respond("familyCaregiver");
    await expect(
      asFamily(
        "update public.abc_observations set guidance_request_id = $2, guidance_option_id = $3, tip_text = 'Made up.', tip_source_id = $4 where id = $1",
        [o.id, mine, ids.option, ids.source],
      ),
    ).rejects.toThrow(/not an approved idea/);
  });
});
describe("no causal wording, and nothing counts what 'worked' (R7.11, design)", () => {
  it("no view in the database reads the tip link", async () => {
    const { rows } = await db.query(
      "select viewname from pg_views where schemaname = 'public' and (definition ilike '%guidance_option_id%' or definition ilike '%tip_text%')",
    );
    expect(rows).toEqual([]);
  });
  it("the tip texts on screen are neutral", () => {
    const texts = [
      STANDARD_TEXTS.tipTriedButton,
      STANDARD_TEXTS.tipTriedLine,
      STANDARD_TEXTS.recordWhatHappenedButton,
      STANDARD_TEXTS.afterTipPrompt,
    ].map((t) => t.text);
    for (const t of texts)
      expect(t).not.toMatch(
        /\b(worked|work|result|effective|because|caused|helped|fixed|success)\b/i,
      );
  });
  it("the outcome labels describe what was seen, not what the tip did", () => {
    const file = readFileSync(
      new URL("../../src/content/standard-texts.ts", import.meta.url),
      "utf8",
    );
    const block = file.slice(file.indexOf("abcOutcome: {"));
    const labels = block.slice(0, block.indexOf("}"));
    expect(labels).not.toMatch(/\b(worked|effective|because|caused|fixed)\b/i);
  });
});
