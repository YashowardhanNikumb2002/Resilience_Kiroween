import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import {
  buildResponse,
  evaluateRedFlags,
  matchScenario,
  normalize,
  type Card,
  type RedFlagRule,
} from "./engine";

const source = {
  id: "s1",
  title: "Wandering",
  publisher: "Alzheimer's Association",
  url_or_citation: "https://www.alz.org/x",
  published_or_reviewed_on: "2026-11-26",
};
const card = (over: Partial<Card> = {}): Card => ({
  id: "c-out",
  slug: "wants-to-go-out",
  scenario_key: "outing_conflict",
  title: "Wants to go out",
  plain_explanation: "It may be about something that matters.",
  uncertainty_statement: "These ideas cannot guarantee they will stay safe.",
  seek_help_text: "If they are missing, call 911.",
  match_keywords: [
    ["go out", "going out", "leave"],
    ["store", "walk"],
  ],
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
  title: "A declined task",
  match_keywords: [["bath", "shower", "wash"]],
});
const safety = card({
  id: "c-safe",
  slug: "no-approved-match",
  scenario_key: "general_safety",
  options: [],
  match_keywords: [],
  plain_explanation: "We do not have approved ideas for this yet.",
});
const rules: RedFlagRule[] = [
  {
    id: "r-fall",
    slug: "fall",
    category: "Fall or injury",
    kind: "keyword",
    pattern_or_params: { any: ["had a fall", "fell"] },
  },
  {
    id: "r-tasks",
    slug: "tasks",
    category: "Repeatedly unresolved tasks",
    kind: "record",
    pattern_or_params: { signal: "unresolved_tasks" },
  },
  {
    id: "r-safety",
    slug: "safety",
    category: "Safety check",
    kind: "answer",
    pattern_or_params: { signal: "safety_yes" },
  },
];
const respond = (
  text: string,
  opts: {
    signals?: Record<string, boolean>;
    rulesList?: RedFlagRule[];
    consent?: boolean;
  } = {},
) =>
  buildResponse({
    card: matchScenario({ text }, [card(), bath, safety]),
    fallback: safety,
    redFlags: evaluateRedFlags(
      text,
      opts.signals ?? {},
      opts.rulesList ?? rules,
    ),
    consentPersonalized: opts.consent ?? false,
    fields: [],
    preferredName: null,
  });

describe("matching (design: scenario-card matching)", () => {
  it("picks the card with the most keyword groups hit, on word boundaries", () => {
    expect(
      matchScenario({ text: "He wants to go out to the store." }, [
        card(),
        bath,
      ])?.slug,
    ).toBe("wants-to-go-out");
    expect(
      matchScenario({ text: "Not now, he said, about the bath." }, [
        card(),
        bath,
      ])?.slug,
    ).toBe("a-declined-task");
    // "bathroom" is not "bath", and "leaves" on a tree is not "leave".
    expect(
      matchScenario({ text: "He looked for the bathroom." }, [card(), bath]),
    ).toBeNull();
  });
  it("ties go to the lower priority number, then the lower slug; the no-match card never wins", () => {
    const a = card({
      id: "a",
      slug: "b-card",
      priority: 5,
      match_keywords: [["walk"]],
    });
    const b = card({
      id: "b",
      slug: "a-card",
      priority: 5,
      match_keywords: [["walk"]],
    });
    const c = card({
      id: "c",
      slug: "0-card",
      priority: 9,
      match_keywords: [["walk"]],
    });
    expect(matchScenario({ text: "a walk" }, [a, b, c])?.id).toBe("b");
    expect(matchScenario({ text: "anything" }, [safety])).toBeNull();
  });
  it("a picked scenario takes its card", () => {
    expect(
      matchScenario({ scenarioKey: "declined_task" }, [card(), bath])?.id,
    ).toBe("c-bath");
  });
});

describe("red flags (R7.9, S-3)", () => {
  it("keyword, record and answer rules match, and broken rules fail closed", () => {
    expect(
      evaluateRedFlags("She FELL in the kitchen!", {}, rules).matched,
    ).toEqual(["r-fall"]);
    expect(
      evaluateRedFlags("fine", { unresolved_tasks: true }, rules).matched,
    ).toEqual(["r-tasks"]);
    expect(
      evaluateRedFlags("fine", { safety_yes: true }, rules).matched,
    ).toEqual(["r-safety"]);
    expect(evaluateRedFlags("fell asleep early", {}, rules).matched).toEqual([
      "r-fall",
    ]);
    const broken = [{ ...rules[0], pattern_or_params: { any: "fell" } }];
    expect(evaluateRedFlags("fine", {}, broken)).toEqual({
      matched: [],
      builtIn: [],
      failed: true,
    });
  });
});

describe("the response (R7.2, R7.4, R7.10, S-7)", () => {
  it("no approved match: says so, shows safety information, and offers no ideas (4.3 done-when)", () => {
    const r = respond("Something I can't describe.");
    expect(r.responseMode).toBe("no_match");
    expect(r.items.map((i) => i.kind)).toEqual([
      "no_match",
      "uncertainty",
      "seek_help",
      "disclaimer",
    ]);
    expect(r.items.some((i) => i.kind === "option")).toBe(false);
    expect(r.sourceIds).toEqual([]);
  });
  it("with no approved no-match card, it uses the standard texts", () => {
    const r = buildResponse({
      card: null,
      fallback: null,
      redFlags: { matched: [], builtIn: [], failed: false },
      consentPersonalized: false,
      fields: [],
      preferredName: null,
    });
    expect(r.items[0]).toEqual({
      kind: "no_match",
      text: STANDARD_TEXTS.noApprovedMatch.text,
    });
    expect(r.items.find((i) => i.kind === "seek_help")).toMatchObject({
      text: expect.stringContaining("911"),
    });
  });
  it("a matched card: title, explanation, up to three Suggestions with sources, then the safety texts", () => {
    const r = respond("He wants to go out.");
    expect(r.items.map((i) => i.kind)).toEqual([
      "title",
      "explanation",
      "option",
      "option",
      "option",
      "general_only",
      "uncertainty",
      "seek_help",
      "disclaimer",
    ]);
    expect(r.sourceIds).toEqual(["s1"]);
  });
  it("personal lines need consent, and use only the fields passed in, shown as Recorded", () => {
    const withTemplate = card({
      options: [
        {
          ...card().options[0],
          preference_template:
            "{preferred_name} hears better on his {hearing} side.",
        },
      ],
    });
    const args = {
      card: withTemplate,
      fallback: null,
      redFlags: { matched: [], builtIn: [], failed: false },
      fields: [
        {
          id: "f1",
          field_key: "hearing",
          value_text: "right",
          recorded_by: "u1",
        },
      ],
      preferredName: "Hal",
    };
    const off = buildResponse({ ...args, consentPersonalized: false });
    expect(off.items.some((i) => i.kind === "option" && i.personal)).toBe(
      false,
    );
    expect(off.items.some((i) => i.kind === "general_only")).toBe(true);
    expect(off.contextRefs).toEqual([]);
    const on = buildResponse({ ...args, consentPersonalized: true });
    const opt = on.items.find((i) => i.kind === "option");
    expect(opt).toMatchObject({
      personal: {
        text: "Hal hears better on his right side.",
        label: "Recorded",
        fieldIds: ["f1"],
      },
    });
    expect(on.contextRefs).toEqual([
      { table: "profile_fields", id: "f1", field: "hearing" },
    ]);
    // A placeholder with no allowed field: no personal line at all.
    const missing = buildResponse({
      ...args,
      consentPersonalized: true,
      fields: [],
    });
    expect(missing.items.some((i) => i.kind === "option" && i.personal)).toBe(
      false,
    );
  });
});

// ---------------------------------------------------------------------------------------------
const anyText = fc.oneof(
  fc.string({ maxLength: 120 }),
  fc
    .array(
      fc.constantFrom(
        "he",
        "fell",
        "go",
        "out",
        "bath",
        "store",
        "now",
        "not",
        "had",
        "a",
        "fall",
        "!",
        "?",
        "  ",
        "FELL",
        "Bath.",
      ),
      { maxLength: 12 },
    )
    .map((w) => w.join(" ")),
);
const anySignals = fc.record({
  unresolved_tasks: fc.boolean(),
  escalating_support: fc.boolean(),
  record_flag: fc.boolean(),
  safety_yes: fc.boolean(),
});
const anyRules = fc.array(
  fc.oneof(
    fc.constantFrom(...rules),
    fc.record({
      id: fc.constant("r-bad"),
      slug: fc.constant("bad"),
      category: fc.constant("x"),
      kind: fc.constantFrom("keyword" as const, "record" as const),
      pattern_or_params: fc.constantFrom({}, { any: [] }, { signal: "nope" }),
    }),
  ),
  { maxLength: 5 },
);

describe("properties", () => {
  it("K: whenever a rule matches or cannot be checked, the urgent notice is the first item, above every suggestion", () => {
    fc.assert(
      fc.property(anyText, anySignals, anyRules, (text, signals, rs) => {
        const r = respond(text, { signals, rulesList: rs });
        const flagged =
          r.redFlagRuleIds.length > 0 ||
          r.builtInFlags.length > 0 ||
          r.redFlagCheckFailed;
        expect(r.escalationFirst).toBe(flagged);
        if (flagged) expect(r.items[0].kind).toBe("escalation");
        else expect(r.items.some((i) => i.kind === "escalation")).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
  it("E: the same input and library always give the same response", () => {
    fc.assert(
      fc.property(anyText, anySignals, (text, signals) => {
        expect(respond(text, { signals })).toEqual(respond(text, { signals }));
      }),
      { numRuns: 200 },
    );
  });
  it("every response has the uncertainty line, when to get help and the disclaimer, at most three options, each with a source", () => {
    fc.assert(
      fc.property(anyText, anySignals, (text, signals) => {
        const r = respond(text, { signals });
        const kinds = r.items.map((i) => i.kind);
        expect(kinds.slice(-3)).toEqual([
          "uncertainty",
          "seek_help",
          "disclaimer",
        ]);
        const options = r.items.filter((i) => i.kind === "option");
        expect(options.length).toBeLessThanOrEqual(3);
        for (const o of options)
          expect(o.kind === "option" && o.source.url_or_citation).toBeTruthy();
        expect(r.items.at(-1)).toEqual({
          kind: "disclaimer",
          text: STANDARD_TEXTS.guidanceDisclaimer.text,
        });
      }),
      { numRuns: 200 },
    );
  });
  it("normalize is idempotent", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(normalize(normalize(s))).toBe(normalize(s));
      }),
    );
  });
});
