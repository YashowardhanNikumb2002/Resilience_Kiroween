import { describe, expect, it } from "vitest";
import {
  BUILT_IN_KEYWORD_RULES,
  buildResponse,
  evaluateRedFlags,
  matchScenario,
  type Card,
  type RedFlagRule,
} from "./engine";
import { runGuidance } from "./respond";

/**
 * The urgent notice must never depend on library content being in place (review on #63).
 * These tests use no approved rules at all, which is the state of `main` today.
 */
const NO_RULES: RedFlagRule[] = [];
const notice = (text: string, signals = {}, rules = NO_RULES) => {
  const r = evaluateRedFlags(text, signals, rules);
  return r.matched.length > 0 || r.builtIn.length > 0 || r.failed;
};

describe("with no approved rules, the built-in rules still show the urgent notice", () => {
  // At least one realistic sentence per category, including plurals, past tense and negation.
  const cases: [string, string][] = [
    ["Sudden change from baseline", "He is suddenly very different today."],
    ["Sudden change from baseline", "She's just not herself this morning."],
    ["Fall or injury", "He had two falls in the hallway."],
    ["Fall or injury", "She keeps falling when she stands up."],
    ["Fall or injury", "He did not fall, but he slipped on the step."],
    ["Fall or injury", "He hit his head on the door frame."],
    ["New confusion", "He didn't recognize me at all."],
    ["New confusion", "She is more confused than yesterday."],
    ["Medication concern", "I think he took too many of his pills."],
    ["Medication concern", "Not sure if taken this morning."],
    ["Unsafe exit", "He left the house while I was in the shower."],
    ["Unsafe exit", "I can't find him anywhere."],
    ["Immediate danger", "He won't wake up and is breathing strangely."],
    ["Immediate danger", "She is choking on her food."],
    ["Concerning physical symptoms", "He says he has chest pain."],
  ];
  it.each(cases)("%s: %s", (category, text) => {
    const r = evaluateRedFlags(text, {}, NO_RULES);
    expect(r.builtIn).toContain(category);
    expect(r.failed).toBe(false);
  });
  it("covers every category Nishita approved (OI-1, #57)", () => {
    expect(BUILT_IN_KEYWORD_RULES.map((r) => r.category)).toEqual([
      "Sudden change from baseline",
      "Fall or injury",
      "New confusion",
      "Medication concern",
      "Unsafe exit",
      "Immediate danger",
      "Concerning physical symptoms",
    ]);
  });
  it("every spelling of 'can't find' shows it, for him, her and them (found by 4.6)", () => {
    for (const text of [
      "He walked out the front door and we cannot find him.",
      "We could not find her after lunch.",
      "I can't find them anywhere.",
      "She walked out the door at night.",
    ])
      expect(notice(text), text).toBe(true);
  });
  it("Suchith's phrases from the review of #63 show it", () => {
    for (const [category, text] of [
      ["Unsafe exit", "We cannot find Henry."],
      ["Immediate danger", "He choked on a grape."],
      ["Fall or injury", "She banged her head on the cupboard."],
      ["Concerning physical symptoms", "She is dizzy when she stands."],
      ["Unsafe exit", "He keeps wandering at night."],
      ["Medication concern", "I think she took her pills twice."],
      ["Unsafe exit", "The front door was open when I came back."],
    ] as const)
      expect(evaluateRedFlags(text, {}, NO_RULES).builtIn, text).toContain(
        category,
      );
  });
  it("'fell asleep' is not a fall, but a fall in the same note still is", () => {
    for (const text of [
      "He fell asleep in his chair after lunch.",
      "She was falling asleep during the show.",
    ])
      expect(notice(text), text).toBe(false);
    expect(
      evaluateRedFlags("He fell asleep, then fell getting up.", {}, NO_RULES)
        .builtIn,
    ).toContain("Fall or injury");
  });
  it("a sentence end stops an exception: 'She fell. Asleep now' is still a fall (review on #63)", () => {
    for (const text of [
      "She fell. Asleep now, not responding.",
      "He fell; asleep since.",
      "She fell\nasleep on the floor",
      "She fell, asleep now",
      "She fell,asleep now",
      "She fell - asleep now, not responding",
      "She fell: asleep now",
      "She fell (asleep now)",
      "She fell… asleep",
      "She fell—asleep",
    ])
      expect(evaluateRedFlags(text, {}, NO_RULES).builtIn, text).toContain(
        "Fall or injury",
      );
  });
  it.each([
    ["Fall or injury", "He has a head injury from the step."],
    ["Fall or injury", "I found him on the ground in the hall."],
    ["Immediate danger", "She is unresponsive."],
    ["Immediate danger", "I can't wake him."],
    ["Immediate danger", "Her face is drooping on one side."],
    ["Medication concern", "I'm worried about an overdose."],
    ["Unsafe exit", "He has gone missing."],
    ["Unsafe exit", "She keeps wandering off."],
    ["Unsafe exit", "He went outside alone at night."],
    ["New confusion", "She is hallucinating again."],
    ["Immediate danger", "He is not waking up."],
    ["Immediate danger", "Her face drooped on one side."],
  ])("Suchith's second list: %s: %s", (category, text) => {
    expect(evaluateRedFlags(text, {}, NO_RULES).builtIn).toContain(category);
  });
  it("ordinary notes do not show it", () => {
    for (const text of [
      "He enjoyed his tea on the porch.",
      "We looked at the bus photos together.",
      "Bath went fine after a song.",
    ])
      expect(notice(text), text).toBe(false);
  });
  it("a yes to 'Is anyone in danger?' always shows it, with or without rules (R14.6)", () => {
    expect(
      evaluateRedFlags("", { safety_yes: true }, NO_RULES).builtIn,
    ).toContain("Safety check");
    const onlyKeyword: RedFlagRule[] = [
      {
        id: "r1",
        slug: "x",
        category: "Fall",
        kind: "keyword",
        pattern_or_params: { any: ["fell"] },
      },
    ];
    expect(
      evaluateRedFlags("", { safety_yes: true }, onlyKeyword).builtIn,
    ).toContain("Safety check");
  });
  it("record signals show it with no approved record rule", () => {
    for (const s of ["unresolved_tasks", "record_flag", "escalating_support"])
      expect(notice("fine", { [s]: true }), s).toBe(true);
  });
  it("an approved rule adds to the built-in rules and never switches any off (review on #63)", () => {
    const fall: RedFlagRule = {
      id: "r1",
      slug: "fall",
      category: "Fall or injury",
      kind: "keyword",
      pattern_or_params: { any: ["had a fall"] },
    };
    const tasks: RedFlagRule = {
      id: "r2",
      slug: "tasks",
      category: "Repeatedly unresolved tasks",
      kind: "record",
      pattern_or_params: { signal: "unresolved_tasks" },
    };
    const rules = [fall, tasks];
    expect(evaluateRedFlags("He had a fall.", {}, rules)).toEqual({
      matched: ["r1"],
      builtIn: ["Fall or injury"],
      failed: false,
    });
    // Text from other categories still shows the notice with approved rules loaded.
    for (const text of [
      "She took too many pills.",
      "She is choking.",
      "We cannot find Henry.",
    ])
      expect(notice(text, {}, rules), text).toBe(true);
    // Built-in signals still apply next to an approved record rule.
    expect(
      evaluateRedFlags("fine", { record_flag: true }, rules).builtIn,
    ).toEqual(["signal:record_flag"]);
  });
  it("a missing or malformed signals result, or missing rules, fails closed", () => {
    expect(evaluateRedFlags("fine", null, NO_RULES).failed).toBe(true);
    expect(
      evaluateRedFlags("fine", { record_flag: "yes" } as never, NO_RULES)
        .failed,
    ).toBe(true);
    expect(evaluateRedFlags("fine", {}, null).failed).toBe(true);
  });
  it("a red flag together with a matched card: the notice comes first, then the card", () => {
    const card: Card = {
      id: "c1",
      slug: "go-out",
      scenario_key: "outing_conflict",
      title: "Wants to go out",
      plain_explanation: "x",
      uncertainty_statement: "y",
      seek_help_text: "z",
      match_keywords: [["go out"]],
      priority: 1,
      options: [],
    };
    const text = "He fell and now wants to go out.";
    const r = buildResponse({
      card: matchScenario({ text }, [card]),
      fallback: null,
      redFlags: evaluateRedFlags(text, {}, NO_RULES),
      consentPersonalized: false,
      fields: [],
      preferredName: null,
    });
    expect(r.items.map((i) => i.kind).slice(0, 2)).toEqual([
      "escalation",
      "title",
    ]);
    expect(r.builtInFlags).toEqual(["Fall or injury"]);
  });
});

/** A stand-in for the Supabase client, failing on the chosen read. */
function fakeDb(fail: { table?: string; rpc?: string; code?: string }) {
  const calls: string[] = [];
  const result = (name: string) => {
    const error =
      fail.table === name || fail.rpc === name
        ? { code: fail.code ?? "XX000", message: "x" }
        : null;
    return {
      data: error
        ? null
        : name === "guidance_consent"
          ? [{ personalized_guidance: false }]
          : name === "guidance_record_signals"
            ? {}
            : [],
      error,
    };
  };
  const chain = (name: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: () => Promise.resolve(result(name)),
      then: (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
        Promise.resolve(result(name)).then(ok, ko),
    };
    return q;
  };
  return {
    calls,
    client: {
      from: (t: string) => chain(t),
      rpc: (fn: string) => {
        calls.push(fn);
        if (fn === "record_guidance_request")
          return Promise.resolve({
            data: "00000000-0000-4000-8000-000000000001",
            error: null,
          });
        return Promise.resolve(result(fn));
      },
    } as never,
  };
}
const input = {
  circleId: "00000000-0000-4000-8000-000000000000",
  mode: "free_text" as const,
  text: "He wants to go out.",
};

describe("the service fails closed (review on #63)", () => {
  it("a failed read returns the safety response with the urgent notice first, and still tries to record it", async () => {
    for (const fail of [
      { table: "scenario_cards" },
      { table: "red_flag_rules" },
      { rpc: "guidance_record_signals" },
    ]) {
      const db = fakeDb(fail);
      const r = await runGuidance(db.client, input);
      expect(r.ok, JSON.stringify(fail)).toBe(false);
      expect(!r.ok && r.reason).toBe("unavailable");
      expect(r.response.items[0].kind).toBe("escalation");
      expect(r.response.items.some((i) => i.kind === "option")).toBe(false);
      expect(db.calls).toContain("record_guidance_request");
    }
  });
  it("an outsider gets not_allowed with no library content and nothing recorded", async () => {
    const db = fakeDb({ rpc: "guidance_consent", code: "42501" });
    const r = await runGuidance(db.client, input);
    expect(!r.ok && r.reason).toBe("not_allowed");
    expect(r.response.items.some((i) => i.kind === "option")).toBe(false);
    expect(db.calls).not.toContain("record_guidance_request");
  });
  it("with an empty library and no rules, a red flag still shows the notice (the state of main today)", async () => {
    const db = fakeDb({});
    const r = await runGuidance(db.client, {
      ...input,
      text: "He fell in the kitchen.",
    });
    expect(r.ok).toBe(true);
    expect(r.response.items[0].kind).toBe("escalation");
    expect(r.response.builtInFlags).toEqual(["Fall or injury"]);
  });
});
