/**
 * Task 4.1: the knowledge library and guidance provenance (R7.3, R7.5, R7.12, R7.14, P-2, OD-9).
 * Done when: only approved entries are readable, no forum or user content is reachable, and
 * each record_guidance_request() call writes one guidance_requested audit entry.
 *
 * Library rows go in through the database connection, as the import script (4.2) will. Every
 * slug starts with "t41-" so this file never touches anything else, and the rows are removed at
 * the end.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pg from "pg";
import {
  anonClient,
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

const approvedSource = (
  slug: string,
  url = "https://www.alz.org/help-support",
) =>
  db.query(
    `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, paraphrased_summary,
       applicability, limitations, terms_check_note, reviewer, approved_on, published_or_reviewed_on, status)
     values ($1, 'Test source', 'Test publisher', $2, 'Our own words.', 'Family caregivers at home.',
       'General information only.', 'Link and paraphrase only.', 'Nishita', '2026-11-26', '2026-11-26', 'approved')
     returning id`,
    [slug, url],
  );
const draftSource = (slug: string) =>
  db.query(
    `insert into public.knowledge_sources (slug, title, publisher, url_or_citation)
     values ($1, 'Draft source', 'Test publisher', 'https://example.org/draft') returning id`,
    [slug],
  );
const card = (slug: string, status: "approved" | "draft") =>
  db.query(
    `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
       seek_help_text, status, reviewer, approved_on)
     values ('outing_conflict', $1, 'Wants to go out', 'Going out can matter a lot.', 'We cannot know the reason.',
       'Call the clinician if this is new.', $2, 'Nishita', '2026-11-26') returning id`,
    [slug, status],
  );
const ask = (over: Record<string, unknown> = {}) => ({
  p_circle_id: circle.circleId,
  p_input_mode: "free_text",
  p_response_mode: "no_match",
  p_output_snapshot: { shown: "general_safety" },
  p_uncertainty_statement: "We cannot know for sure what is going on.",
  p_disclaimer_version: "2026-11-25",
  p_question_text: "He wants to walk to the store at noon.",
  ...over,
});
const field = async (
  key: string,
  opts: { usable: boolean; helperVisible: boolean },
) =>
  (
    await db.query(
      `insert into public.profile_fields (person_id, circle_id, "group", field_key, value_text, helper_visible,
         usable_for_guidance, review_status, created_by, source_type)
       select p.id, p.circle_id, 'daily_support', $2, 'Speak on his left side.', $3, $4, 'confirmed', $5, 'seed'
       from public.person_profiles p where p.circle_id = $1 returning id`,
      [
        circle.circleId,
        key,
        opts.helperVisible,
        opts.usable,
        h.people.owner.userId,
      ],
    )
  ).rows[0].id as string;

beforeAll(async () => {
  h = await createHarness();
  circle = await seedCircle(h);
  db = new pg.Client({ connectionString: h.stack.dbUrl });
  await db.connect();
  await rpc("owner", "save_person_profile", {
    p_circle_id: circle.circleId,
    p_preferred_name: "Hal",
    p_expected_version: null,
  });
  ids.source = (await approvedSource("t41-approved")).rows[0].id;
  ids.draftSource = (await draftSource("t41-draft")).rows[0].id;
  ids.otherSource = (await approvedSource("t41-other")).rows[0].id;
  // A card and its options go in together, as the import (4.2) does: an approved card needs an
  // option by the end of the transaction.
  await db.query("begin");
  ids.card = (await card("t41-card", "approved")).rows[0].id;
  await db.query(
    "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 1, 'Offer a real choice about when to go.', $2)",
    [ids.card, ids.source],
  );
  await db.query("commit");
  ids.draftCard = (await card("t41-draft-card", "draft")).rows[0].id;
  ids.rule = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params, status, approved_by, approved_on)
       values ('t41-fall', 'Fall or injury', 'keyword', '{"any": ["fell"]}', 'approved', 'Nishita', '2026-11-26')
       returning id`,
    )
  ).rows[0].id;
  ids.draftRule = (
    await db.query(
      `insert into public.red_flag_rules (slug, category, kind, pattern_or_params)
       values ('t41-draft-rule', 'Proposed', 'keyword', '{"any": ["x"]}') returning id`,
    )
  ).rows[0].id;
  ids.usable = await field("hearing", { usable: true, helperVisible: true });
  ids.hidden = await field("hidden_note", {
    usable: true,
    helperVisible: false,
  });
  ids.notUsable = await field("not_for_guidance", {
    usable: false,
    helperVisible: true,
  });
}, 60_000);

afterAll(async () => {
  await db?.query("delete from public.guidance_requests where circle_id = $1", [
    circle?.circleId,
  ]);
  await db?.query("delete from public.scenario_cards where slug like 't41-%'");
  await db?.query(
    "delete from public.knowledge_sources where slug like 't41-%'",
  );
  await db?.query("delete from public.red_flag_rules where slug like 't41-%'");
  await db?.end();
  await circle?.remove();
  await h?.cleanup();
});

describe("only approved entries are readable (4.1 done-when, P-2)", () => {
  it("every signed-in person reads approved sources, cards, options and rules, and nothing else", async () => {
    for (const p of ["owner", "professionalHelper", "nonMember"] as Persona[]) {
      const c = h.people[p].client;
      const sources = await c
        .from("knowledge_sources")
        .select("slug")
        .like("slug", "t41-%");
      expect(sources.data?.map((r) => r.slug).sort(), p).toEqual([
        "t41-approved",
        "t41-other",
      ]);
      const cards = await c
        .from("scenario_cards")
        .select("slug")
        .like("slug", "t41-%");
      expect(
        cards.data?.map((r) => r.slug),
        p,
      ).toEqual(["t41-card"]);
      const options = await c
        .from("scenario_card_options")
        .select("card_id")
        .in("card_id", [ids.card, ids.draftCard]);
      expect(options.data, p).toEqual([{ card_id: ids.card }]);
      const rules = await c
        .from("red_flag_rules")
        .select("slug")
        .like("slug", "t41-%");
      expect(
        rules.data?.map((r) => r.slug),
        p,
      ).toEqual(["t41-fall"]);
    }
  });
  it("a signed-out visitor reads nothing", async () => {
    const anon = anonClient(h.stack);
    for (const t of [
      "knowledge_sources",
      "scenario_cards",
      "scenario_card_options",
      "red_flag_rules",
      "guidance_requests",
    ]) {
      const { data } = await anon.from(t).select("*").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
  });
  it("an approved source must carry its summary, limits, terms note, reviewer and date", async () => {
    await expect(
      db.query(
        `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, status, reviewer, approved_on)
         values ('t41-incomplete', 'x', 'x', 'https://example.org', 'approved', 'Nishita', '2026-11-26')`,
      ),
    ).rejects.toThrow(/knowledge_sources_approved_complete/);
  });
  it("an approved card must say how sure we are and when to get help (S-7)", async () => {
    await expect(
      db.query(
        `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, status, reviewer, approved_on)
         values ('declined_task', 't41-no-uncertainty', 'x', 'x', 'approved', 'Nishita', '2026-11-26')`,
      ),
    ).rejects.toThrow(/scenario_cards_approved_complete/);
  });
});

describe("no forum or user content (4.1 done-when, product safety)", () => {
  it("a source from a forum or social site is refused; a publisher page is fine", async () => {
    for (const url of [
      "https://www.reddit.com/r/Alzheimers/comments/abc",
      "https://www.alzconnected.org/discussion/123",
      "https://forum.example.org/thread/9",
      "https://www.example.org/community/posts",
      "https://www.facebook.com/groups/caregivers",
      "https://x.com/someone/status/1",
    ]) {
      await expect(
        approvedSource(`t41-${randomUUID().slice(0, 8)}`, url),
        url,
      ).rejects.toThrow(/knowledge_sources_not_forum/);
    }
    const ok = await approvedSource(
      "t41-nia",
      "https://www.nia.nih.gov/health/alzheimers-caregiving",
    );
    expect(ok.rows).toHaveLength(1);
  });
  it("more forum and social hosts are refused, and a web address must be https (review on #55)", async () => {
    for (const url of [
      "https://www.linkedin.com/posts/x",
      "https://www.pinterest.com/pin/1",
      "https://someone.substack.com/p/x",
      "https://healthunlocked.com/carers/posts/1",
      "https://www.example.org/groups/carers",
    ])
      await expect(
        approvedSource(`t41-${randomUUID().slice(0, 8)}`, url),
        url,
      ).rejects.toThrow(/knowledge_sources_not_forum/);
    await expect(
      approvedSource("t41-http", "http://www.alz.org/help-support"),
    ).rejects.toThrow(/knowledge_sources_https/);
    // Anything else that looks like a link counts as one (review on #61).
    for (const url of [
      "//www.alz.org/help-support",
      "mailto:someone@example.org",
      "javascript:alert(1)",
    ])
      await expect(
        approvedSource(`t41-${randomUUID().slice(0, 8)}`, url),
        url,
      ).rejects.toThrow(/knowledge_sources_https/);
    // A printed citation with no web address is fine, a colon followed by a space too.
    const cite = await approvedSource(
      "t41-cite",
      "Alzheimer's Association. Caregiving guide. 2024.",
    );
    expect(cite.rows).toHaveLength(1);
    const titled = await approvedSource(
      "t41-cite-colon",
      "Bathing: a caregiver guide. Alzheimer's Association, 2024.",
    );
    expect(titled.rows).toHaveLength(1);
  });
  it("an approved source needs its review date; an approved card needs an option, except the no-match card", async () => {
    await expect(
      db.query(
        `insert into public.knowledge_sources (slug, title, publisher, url_or_citation, paraphrased_summary,
           applicability, limitations, terms_check_note, reviewer, approved_on, status)
         values ('t41-no-date', 'x', 'x', 'https://www.alz.org/x', 'x', 'x', 'x', 'x', 'Nishita', '2026-11-26', 'approved')`,
      ),
    ).rejects.toThrow(/knowledge_sources_approved_complete/);
    await expect(card("t41-empty", "approved")).rejects.toThrow(
      /at least one option/,
    );
    const safety = await db.query(
      `insert into public.scenario_cards (scenario_key, slug, title, plain_explanation, uncertainty_statement,
         seek_help_text, status, reviewer, approved_on)
       values ('general_safety', 't41-general-safety', 'No approved match', 'We have no approved ideas for this yet.',
         'We cannot know what is going on.', 'If anyone is in danger, call 911.', 'approved', 'Nishita', '2026-11-26')
       returning id`,
    );
    expect(safety.rows).toHaveLength(1);
  });
  it("app roles cannot write the library, so content only comes through the reviewed import", async () => {
    for (const p of ["owner", "familyCaregiver"] as Persona[]) {
      const { error } = await h.people[p].client
        .from("knowledge_sources")
        .insert({
          slug: "t41-from-app",
          title: "x",
          publisher: "x",
          url_or_citation: "https://example.org",
        });
      expect(error?.code, p).toBe("42501");
    }
  });
});

describe("cards and their sources stay in step (design: scenario_card_options trigger)", () => {
  it("at most three options per card (R7.2)", async () => {
    await expect(
      db.query(
        "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 4, 'x', $2)",
        [ids.card, ids.source],
      ),
    ).rejects.toThrow(/position/);
  });
  it("deleting the last option of an approved card is refused (review on #61)", async () => {
    const { rows } = await db.query(
      "select o.card_id, count(*)::int as n from public.scenario_card_options o join public.scenario_cards c on c.id = o.card_id where c.id = $1 group by o.card_id",
      [ids.card],
    );
    expect(rows[0].n).toBe(1);
    await expect(
      db.query("delete from public.scenario_card_options where card_id = $1", [
        ids.card,
      ]),
    ).rejects.toThrow(/at least one option/);
  });
  it("an approved card cannot use a draft source", async () => {
    await expect(
      db.query(
        "insert into public.scenario_card_options (card_id, position, option_text, source_id) values ($1, 2, 'x', $2)",
        [ids.card, ids.draftSource],
      ),
    ).rejects.toThrow(/approved card can only use approved sources/);
  });
  it("a source cannot be retired while an approved card uses it, unless the card moves in the same transaction", async () => {
    await expect(
      db.query(
        "update public.knowledge_sources set status = 'retired' where id = $1",
        [ids.source],
      ),
    ).rejects.toThrow(/approved card can only use approved sources/);
    await db.query("begin");
    try {
      await db.query(
        "update public.scenario_cards set status = 'retired' where id = $1",
        [ids.card],
      );
      await db.query(
        "update public.knowledge_sources set status = 'retired' where id = $1",
        [ids.source],
      );
      await db.query("rollback");
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
    // The same pair committed together is accepted.
    await db.query("begin");
    await db.query(
      "update public.scenario_cards set status = 'retired' where id = $1",
      [ids.card],
    );
    await db.query(
      "update public.knowledge_sources set status = 'retired' where id = $1",
      [ids.source],
    );
    await db.query("commit");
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
  });
});

describe("guidance provenance (R7.12, property H)", () => {
  it("each request writes one row and one guidance_requested audit entry, with no question text in the log", async () => {
    const { data: id, error } = await rpc(
      "familyCaregiver",
      "record_guidance_request",
      ask({
        p_response_mode: "card",
        p_matched_card_id: ids.card,
        p_source_ids: [ids.source],
        p_red_flag_rule_ids: [ids.rule],
        p_output_snapshot: { shown: "card", escalation_first: true },
        p_context_refs: [
          { table: "profile_fields", id: ids.usable, field: "hearing" },
        ],
      }),
    );
    expect(error).toBeNull();
    const row = (
      await db.query("select * from public.guidance_requests where id = $1", [
        id,
      ])
    ).rows[0];
    expect(row.user_id).toBe(h.people.familyCaregiver.userId);
    expect(row.consent_in_effect).toBe(true);
    expect(row.source_ids).toEqual([ids.source]);
    const audits = (
      await db.query(
        "select metadata from public.audit_log where action = 'guidance_requested' and record_id = $1",
        [id],
      )
    ).rows;
    expect(audits).toHaveLength(1);
    expect(JSON.stringify(audits[0].metadata)).not.toContain("store");
    expect(audits[0].metadata).toMatchObject({
      response_mode: "card",
      sources: 1,
      red_flags: 1,
      context: 1,
      consent: true,
    });
  });
  it("a person reads their own requests; the owner reads all in the circle", async () => {
    await rpc("professionalHelper", "record_guidance_request", ask());
    const mine = async (p: Persona) =>
      (
        await h.people[p].client
          .from("guidance_requests")
          .select("user_id")
          .eq("circle_id", circle.circleId)
      ).data!.map((r) => r.user_id);
    expect(new Set(await mine("owner"))).toEqual(
      new Set([
        h.people.familyCaregiver.userId,
        h.people.professionalHelper.userId,
      ]),
    );
    expect(await mine("professionalHelper")).toEqual([
      h.people.professionalHelper.userId,
    ]);
  });
  it("outsiders are refused, the same way for a real and a missing circle (E-3)", async () => {
    for (const p of ["nonMember", "removedMember"] as Persona[]) {
      for (const c of [circle.circleId, randomUUID()]) {
        const { error } = await rpc(
          p,
          "record_guidance_request",
          ask({ p_circle_id: c }),
        );
        expect(error?.message, p).toBe("You don't have access.");
      }
    }
  });
  it("only approved library content, no AI in P0, and a question for free text", async () => {
    const hint = async (over: Record<string, unknown>) =>
      (await rpc("owner", "record_guidance_request", ask(over))).error?.hint;
    expect(
      await hint({ p_response_mode: "card", p_matched_card_id: ids.draftCard }),
    ).toBe("card_not_approved");
    expect(await hint({ p_source_ids: [ids.draftSource] })).toBe(
      "source_not_approved",
    );
    expect(
      await hint({
        p_red_flag_rule_ids: [ids.draftRule],
        p_output_snapshot: { escalation_first: true },
      }),
    ).toBe("rule_not_approved");
    expect(await hint({ p_response_mode: "ai" })).toBe("ai_not_enabled");
    expect(await hint({ p_question_text: "  " })).toBe("question_required");
  });
  it("context uses only confirmed details marked for guidance that the person may see (R7.8)", async () => {
    const ref = (id: string) => [{ table: "profile_fields", id, field: "x" }];
    const hint = async (p: Persona, over: Record<string, unknown>) =>
      (await rpc(p, "record_guidance_request", ask(over))).error?.hint;
    expect(await hint("owner", { p_context_refs: ref(ids.notUsable) })).toBe(
      "context_not_allowed",
    );
    expect(
      await hint("professionalHelper", { p_context_refs: ref(ids.hidden) }),
    ).toBe("context_not_allowed");
    expect(
      await hint("owner", {
        p_context_refs: [{ table: "abc_observations", id: randomUUID() }],
      }),
    ).toBe("context_not_allowed");
    expect(
      await hint("owner", { p_context_refs: ref(ids.hidden) }),
    ).toBeUndefined();
  });
  it("follow-ups from the review of #55: the approved disclaimer, escalation first, the card's own sources, clear errors", async () => {
    const hint = async (over: Record<string, unknown>) =>
      (await rpc("owner", "record_guidance_request", ask(over))).error?.hint;
    expect(await hint({ p_disclaimer_version: "x" })).toBe(
      "disclaimer_unknown",
    );
    // The standard disclaimer version is recorded as given.
    const { data: id } = await rpc("owner", "record_guidance_request", ask());
    const { rows } = await db.query(
      "select disclaimer_version from public.guidance_requests where id = $1",
      [id],
    );
    expect(rows[0].disclaimer_version).toBe("2026-11-25");
    expect(await hint({ p_red_flag_rule_ids: [ids.rule] })).toBe(
      "escalation_not_first",
    );
    expect(
      await hint({
        p_response_mode: "card",
        p_matched_card_id: ids.card,
        p_source_ids: [ids.otherSource],
      }),
    ).toBe("source_not_on_card");
    expect(await hint({ p_output_snapshot: null })).toBe("response_incomplete");
    expect(await hint({ p_uncertainty_statement: " " })).toBe(
      "response_incomplete",
    );
  });
  it("consent is read from the database: once revoked, no personal context and consent_in_effect is false", async () => {
    await db.query(
      "update public.consents set revoked_at = now() where circle_id = $1 and revoked_at is null",
      [circle.circleId],
    );
    try {
      const refused = await rpc(
        "owner",
        "record_guidance_request",
        ask({
          p_context_refs: [
            { table: "profile_fields", id: ids.usable, field: "hearing" },
          ],
        }),
      );
      expect(refused.error?.hint).toBe("context_without_consent");
      const { data: id } = await rpc("owner", "record_guidance_request", ask());
      const row = (
        await db.query(
          "select consent_in_effect from public.guidance_requests where id = $1",
          [id],
        )
      ).rows[0];
      expect(row.consent_in_effect).toBe(false);
    } finally {
      await db.query(
        "update public.consents set revoked_at = null where circle_id = $1",
        [circle.circleId],
      );
    }
  });
});
