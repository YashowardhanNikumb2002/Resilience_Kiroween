import { describe, expect, it } from "vitest";
import { matchScenario, type Card } from "./guidance/engine";
import { parseGuidanceInput } from "./guidance/input";
import { runGuidance } from "./guidance/respond";
import {
  detailsArgs,
  mapMomentError,
  parseDetails,
  parseQuickLog,
  parseTip,
  wordsRaiseRedFlag,
} from "./moments";
import { hasJudgmentalWord } from "@/lib/judgmental-words";
/**
 * Task 3.3 (OD-44, R14): the checks behind Log a moment. Tips by tapped button (match_tags), the
 * request a moment sends, the body checks of the moment routes, and the prompt for words that
 * label the person.
 */
const C = "11111111-2222-4333-8444-555555555555";
const ID = "66666666-7777-4888-9999-000000000000";
const source = {
  id: "s1",
  title: "Bathing",
  publisher: "Alzheimer's Association",
  url_or_citation: "https://www.alz.org/x",
  published_or_reviewed_on: "2026-11-26",
};
const card = (over: Partial<Card>): Card => ({
  id: "c",
  slug: "c",
  scenario_key: "other_situation",
  title: "T",
  plain_explanation: "E",
  uncertainty_statement: "U",
  seek_help_text: "H",
  match_keywords: [],
  match_tags: [],
  priority: 10,
  options: [1, 2, 3].map((position) => ({
    id: `o${position}`,
    position,
    option_text: `Idea ${position}.`,
    source,
    preference_template: null,
  })),
  ...over,
});
const bath = card({
  id: "c-bath",
  slug: "a-declined-task",
  scenario_key: "declined_task",
  match_keywords: [["bath"], ["wash"]],
  match_tags: ["distress_during_hygiene"],
});
const out = card({
  id: "c-out",
  slug: "wants-to-go-out",
  scenario_key: "outing_conflict",
  match_keywords: [["go out"], ["leave"]],
  match_tags: ["wandering_or_exit_seeking"],
});

describe("tips for a tapped moment button (match_tags)", () => {
  it("a tapped button shows the card that lists it", () => {
    expect(
      matchScenario({ tagKey: "distress_during_hygiene" }, [bath, out])?.id,
    ).toBe("c-bath");
    expect(
      matchScenario({ tagKey: "wandering_or_exit_seeking" }, [bath, out])?.id,
    ).toBe("c-out");
  });
  it("a button no card lists shows no card (the four checks and safety information instead)", () => {
    expect(matchScenario({ tagKey: "agitation" }, [bath, out])).toBeNull();
  });
  it("the tag counts as one group next to typed words, so more matching words win", () => {
    expect(
      matchScenario(
        {
          tagKey: "distress_during_hygiene",
          text: "wants to go out and leave",
        },
        [bath, out],
      )?.id,
    ).toBe("c-out");
    expect(
      matchScenario({ tagKey: "distress_during_hygiene", text: "go out" }, [
        bath,
        out,
      ])?.id,
    ).toBe("c-bath");
  });
  it("cards without match_tags still match by words only", () => {
    const old = { ...bath, match_tags: undefined };
    expect(
      matchScenario({ tagKey: "distress_during_hygiene" }, [old]),
    ).toBeNull();
    expect(matchScenario({ text: "bath time" }, [old])?.id).toBe("c-bath");
  });
});

describe("the request a moment sends to POST /api/guidance", () => {
  it("accepts a tag, words, or both; refuses neither and unknown tags", () => {
    expect(
      parseGuidanceInput({ circleId: C, mode: "moment", tagKey: "agitation" }),
    ).toEqual({
      circleId: C,
      mode: "moment",
      tagKey: "agitation",
      safetyYes: false,
    });
    expect(
      parseGuidanceInput({
        circleId: C,
        mode: "moment",
        text: " she fell ",
        safetyYes: true,
      }),
    ).toEqual({
      circleId: C,
      mode: "moment",
      text: "she fell",
      safetyYes: true,
    });
    expect(parseGuidanceInput({ circleId: C, mode: "moment" })).toBeNull();
    expect(
      parseGuidanceInput({ circleId: C, mode: "moment", text: "  " }),
    ).toBeNull();
    expect(
      parseGuidanceInput({ circleId: C, mode: "moment", tagKey: "nope" }),
    ).toBeNull();
    expect(
      parseGuidanceInput({
        circleId: C,
        mode: "moment",
        text: "x".repeat(2001),
      }),
    ).toBeNull();
  });
  it("is logged as a card pick without words and as free text with words; words turn the notice red", async () => {
    const calls: Record<string, unknown>[] = [];
    const db = {
      from: (table: string) => {
        const rows =
          table === "scenario_cards"
            ? [{ ...bath, options: undefined }]
            : table === "scenario_card_options"
              ? bath.options.map((o) => ({
                  id: o.id,
                  card_id: bath.id,
                  position: o.position,
                  option_text: o.option_text,
                  preference_template: null,
                  source_id: source.id,
                }))
              : table === "knowledge_sources"
                ? [source]
                : [];
        return {
          select: () => Promise.resolve({ data: rows, error: null }),
        };
      },
      rpc: (fn: string, args: Record<string, unknown>) => {
        if (fn === "guidance_record_signals")
          return Promise.resolve({ data: {}, error: null });
        if (fn === "guidance_consent")
          return Promise.resolve({
            data: [{ personalized_guidance: false }],
            error: null,
          });
        calls.push(args);
        return Promise.resolve({ data: ID, error: null });
      },
    };
    const tagOnly = await runGuidance(db as never, {
      circleId: C,
      mode: "moment",
      tagKey: "distress_during_hygiene",
    });
    expect(tagOnly.ok).toBe(true);
    expect(tagOnly.response.matchedCardId).toBe("c-bath");
    expect(tagOnly.response.escalationFirst).toBe(false);
    expect(calls[0]).toMatchObject({
      p_input_mode: "scenario_card",
      p_question_text: null,
    });
    const words = await runGuidance(db as never, {
      circleId: C,
      mode: "moment",
      tagKey: "distress_during_hygiene",
      text: "she fell in the bath",
    });
    expect(words.response.escalationFirst).toBe(true);
    expect(words.response.builtInFlags).toContain("Fall or injury");
    expect(calls[1]).toMatchObject({
      p_input_mode: "free_text",
      p_question_text: "she fell in the bath",
    });
  });
});

describe("the moment routes' body checks", () => {
  it("one tap: a known tag and ids only", () => {
    expect(
      parseQuickLog({ circleId: C, clientId: ID, tagKey: "felt_close" }),
    ).toEqual({
      circleId: C,
      clientId: ID,
      tagKey: "felt_close",
      shiftId: null,
      taskEntryId: null,
    });
    expect(
      parseQuickLog({ circleId: C, clientId: ID, tagKey: "x" }),
    ).toBeNull();
    expect(
      parseQuickLog({ circleId: C, clientId: "no", tagKey: "agitation" }),
    ).toBeNull();
    expect(
      parseQuickLog({
        circleId: C,
        clientId: ID,
        tagKey: "agitation",
        shiftId: "bad",
      }),
    ).toBeNull();
  });
  it("details: the whole moment, with the urgent mark and the things checked", () => {
    const v = parseDetails({
      circleId: C,
      clientId: ID,
      expectedVersion: 2,
      behavior: "Pushed the towel away.",
      tagKeys: ["distress_during_hygiene", "distress_during_hygiene"],
      outcome: "not_sure",
      causeChecks: [{ area: "body", item_key: "tired", note: "  " }],
      urgent: true,
    });
    expect(v).not.toBeNull();
    expect(detailsArgs(v!)).toMatchObject({
      p_expected_version: 2,
      p_tag_keys: ["distress_during_hygiene"],
      p_outcome: "not_sure",
      p_cause_checks: [{ area: "body", item_key: "tired", note: null }],
      p_safety_answer_yes: true,
      p_observed_at: null,
    });
    for (const bad of [
      { outcome: "worked" },
      { causeChecks: [{ area: "mood", item_key: "x" }] },
      { causeChecks: [{ area: "body", item_key: "Bad Key" }] },
      { tagKeys: ["nope"] },
      { behavior: "x".repeat(2001) },
      { expectedVersion: 0 },
      { urgent: "yes" },
    ])
      expect(
        parseDetails({ circleId: C, clientId: ID, ...bad }),
        JSON.stringify(bad),
      ).toBeNull();
  });
  it("tip: a tip needs the response it was shown in", () => {
    expect(
      parseTip({
        observationId: ID,
        expectedVersion: 3,
        requestId: ID,
        optionId: ID,
      }),
    ).toMatchObject({ requestId: ID, optionId: ID, outcome: null });
    expect(
      parseTip({ observationId: ID, expectedVersion: 3, optionId: ID }),
    ).toBeNull();
    expect(parseTip({ observationId: ID, requestId: ID })).toBeNull();
    expect(
      parseTip({
        observationId: ID,
        expectedVersion: 3,
        requestId: null,
        outcome: "calm",
      }),
    ).toBeNull();
  });
  it("database errors map to codes without the database message", () => {
    expect(mapMomentError({ hint: "version_conflict", code: "P0001" })).toEqual(
      {
        status: 409,
        code: "VERSION_CONFLICT",
      },
    );
    expect(mapMomentError({ code: "42501" }).status).toBe(404);
    expect(mapMomentError({ code: "22023", hint: "tag_unknown" })).toEqual({
      status: 422,
      code: "VALIDATION_FAILED",
      reason: "tag_unknown",
    });
    expect(mapMomentError({ code: "08006" }).status).toBe(503);
  });
});

describe("words that label the person (R6.6)", () => {
  it("are noticed, and descriptions are not", () => {
    expect(hasJudgmentalWord("She was stubborn about the bath")).toBe(true);
    expect(hasJudgmentalWord("noncompliant again")).toBe(true);
    expect(hasJudgmentalWord("Pushed the towel away and said no")).toBe(false);
  });
});

describe("the server's own red-flag check of a moment's words (review on #137)", () => {
  const keyword = {
    id: "r1",
    slug: "approved-fall",
    category: "Fall or injury",
    kind: "keyword" as const,
    pattern_or_params: { any: ["slipped on the rug"] },
  };
  const signal = {
    id: "r2",
    slug: "open-tasks",
    category: "Record",
    kind: "record" as const,
    pattern_or_params: { signal: "unresolved_tasks" },
  };
  it("a built-in red-flag phrase marks the moment, even with no approved rules", () => {
    expect(wordsRaiseRedFlag("He is not himself today.", [])).toBe(true);
  });
  it("an approved keyword rule marks the moment", () => {
    expect(wordsRaiseRedFlag("She slipped on the rug.", [keyword])).toBe(true);
  });
  it("calm words, empty words and circle-wide record rules do not", () => {
    expect(
      wordsRaiseRedFlag("Sang along to the radio.", [keyword, signal]),
    ).toBe(false);
    expect(wordsRaiseRedFlag("   ", [keyword])).toBe(false);
  });
});
