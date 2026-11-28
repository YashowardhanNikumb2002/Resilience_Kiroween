/**
 * Task 4.7: property tests for guidance (design properties 5 E, 8 H and 11 K), with fast-check.
 *
 * Each run builds a random library and random input, and calls the real service (runGuidance)
 * against a fake database. The fake returns what row-level security would: approved cards, their
 * options, and only the sources the caregiver may read. Options can point at a source that exists
 * but is not readable (a draft), so the engine's own source filter is what keeps them out. The fake
 * can fail any read or the record call, return a malformed signals result, and return approved
 * red-flag rules. The database half of each property is in supabase/rls (4.6).
 *
 * The red-flag phrases are a hand-written list in this file, not the engine's list, so removing
 * a phrase from the engine fails a test (review on #75). Medication and diagnosis wording in card
 * text is checked by `npm run scan:wording` and the library file check (4.2), not here.
 *
 * Runs are repeatable: fast-check uses SEED (set PROPERTY_SEED to explore other cases locally).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { ResponseItem } from "./engine";
import { runGuidance, type GuidanceInput } from "./respond";

const SEED = Number(process.env.PROPERTY_SEED ?? 20261128);
const RUNS = { numRuns: 200, seed: SEED };
const CIRCLE = "00000000-0000-4000-8000-000000000000";
const READABLE_TABLES = new Set([
  "scenario_cards",
  "scenario_card_options",
  "knowledge_sources",
  "red_flag_rules",
  "profile_fields",
  "person_profiles",
]);
/**
 * Must show the urgent notice, by category (Nishita's OI-1 categories, #57). Hand-written so the
 * test does not read the list it checks.
 */
const MUST_TRIGGER: [string, string][] = [
  ["Sudden change from baseline", "suddenly"],
  ["Sudden change from baseline", "not himself"],
  ["Fall or injury", "fell"],
  ["Fall or injury", "had a fall"],
  ["Fall or injury", "hit her head"],
  ["New confusion", "more confused"],
  ["New confusion", "hallucinating"],
  ["Medication concern", "took too many"],
  ["Medication concern", "missed dose"],
  ["Unsafe exit", "can't find"],
  ["Unsafe exit", "wandered off"],
  ["Unsafe exit", "is missing"],
  ["Immediate danger", "cannot wake"],
  ["Immediate danger", "not breathing"],
  ["Immediate danger", "choking"],
  ["Concerning physical symptoms", "chest pain"],
  ["Concerning physical symptoms", "dizzy"],
];
// Words that never form a red-flag phrase or an exception, so a generated note is calm unless
// a phrase is put into it on purpose.
const CALM = [
  "he",
  "she",
  "wants",
  "to",
  "the",
  "store",
  "bath",
  "today",
  "go",
  "out",
  "tea",
  "song",
  "chair",
  "walk",
  "later",
  "lunch",
  "photos",
  "and",
  "smiled",
];
// Calm words that are in no card's keywords, for "no approved match".
const UNMATCHED = ["he", "she", "smiled", "chair", "song", "photos", "and"];
const KEYWORDS = ["store", "bath", "go out", "walk", "lunch", "tea"];

const uuid = fc.uuid({ version: 4 });
const source = fc.record({
  id: uuid,
  title: fc.constantFrom("Bathing", "Wandering", "Meals"),
  publisher: fc.constant("Test publisher"),
  url_or_citation: fc.constant("https://www.example.org/page"),
  published_or_reviewed_on: fc.constant("2026-11-26"),
});
type Src = { id: string };
type Library = {
  readable: Src[];
  hidden: Src[];
  rules: Record<string, unknown>[];
  cards: (Record<string, unknown> & {
    id: string;
    scenario_key: string;
    options: (Record<string, unknown> & {
      id: string;
      position: number;
      source_id: string;
    })[];
  })[];
};
/** Approved red-flag rules the owner may have imported. Built-ins apply next to them. */
const rule = fc.oneof(
  fc.record({
    id: uuid,
    slug: fc.constant("approved-keyword"),
    category: fc.constant("Fall or injury"),
    kind: fc.constant("keyword"),
    pattern_or_params: fc.constant({ any: ["had a tumble"] }),
  }),
  fc.record({
    id: uuid,
    slug: fc.constant("approved-record"),
    category: fc.constant("Record flag"),
    kind: fc.constant("record"),
    pattern_or_params: fc.constant({ signal: "record_flag" }),
  }),
);
/**
 * A library: sources the caregiver can read, sources that exist but are not readable (drafts),
 * approved rules, and cards whose options may point at either kind of source.
 */
const library: fc.Arbitrary<Library> = fc
  .tuple(
    fc.array(source, { minLength: 0, maxLength: 4 }),
    fc.array(source, { minLength: 0, maxLength: 2 }),
    fc.array(rule, { maxLength: 2 }),
  )
  .chain(([readable, hidden, rules]) => {
    const all = [...readable, ...hidden];
    const option = (cardId: string) =>
      fc.record({
        id: uuid,
        card_id: fc.constant(cardId),
        position: fc.integer({ min: 1, max: 5 }),
        option_text: fc.constantFrom(
          "Offer a choice.",
          "Try again later.",
          "Sit together.",
        ),
        preference_template: fc.constant(null),
        source_id: all.length
          ? fc.constantFrom(...all.map((s) => s.id))
          : fc.constant("00000000-0000-4000-8000-00000000dead"),
      });
    const card = uuid.chain((id) =>
      fc.record({
        id: fc.constant(id),
        slug: fc.string({ minLength: 1, maxLength: 6 }),
        scenario_key: fc.constantFrom(
          "outing_conflict",
          "declined_task",
          "general_safety",
        ),
        title: fc.constant("A card"),
        plain_explanation: fc.constant("It may feel rushed."),
        uncertainty_statement: fc.constant("Not every idea fits."),
        seek_help_text: fc.constant("If this is new, call the clinician."),
        match_keywords: fc.array(
          fc.array(fc.constantFrom(...KEYWORDS), {
            minLength: 1,
            maxLength: 2,
          }),
          { maxLength: 2 },
        ),
        priority: fc.integer({ min: 0, max: 20 }),
        options: fc.array(option(id), { maxLength: 5 }),
      }),
    );
    return fc.record({
      readable: fc.constant(readable),
      hidden: fc.constant(hidden),
      rules: fc.constant(rules),
      cards: fc.array(card, { maxLength: 4 }),
    }) as fc.Arbitrary<Library>;
  });
type Failure =
  | null
  | { table: string }
  | {
      rpc:
        | "guidance_record_signals"
        | "guidance_consent"
        | "record_guidance_request";
      code?: string;
    }
  | { badSignals: true };

/** The fake database. Records every table read and every function call. */
function fakeDb(
  lib: Library,
  failure: Failure,
  signals: Record<string, boolean>,
) {
  const tables: string[] = [];
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const failed = (name: string) =>
    (failure && "table" in failure && failure.table === name) ||
    (failure && "rpc" in failure && failure.rpc === name);
  const errorFor = () => ({
    code: failure && "code" in failure ? (failure.code ?? "XX000") : "XX000",
    message: "x",
  });
  const rows = (table: string): unknown => {
    if (table === "scenario_cards")
      return lib.cards.map((c) => {
        const { options: _options, ...rest } = c;
        return rest;
      });
    if (table === "scenario_card_options")
      return lib.cards.flatMap((c) => c.options);
    // Row-level security returns only the readable sources; the hidden ones exist but not here.
    if (table === "knowledge_sources") return lib.readable;
    if (table === "red_flag_rules") return lib.rules;
    return [];
  };
  const result = (name: string) => {
    if (failed(name)) return { data: null, error: errorFor() };
    if (name === "guidance_consent")
      return { data: [{ personalized_guidance: false }], error: null };
    if (name === "guidance_record_signals")
      return {
        data:
          failure && "badSignals" in failure
            ? { unresolved_tasks: "yes" }
            : signals,
        error: null,
      };
    return { data: rows(name), error: null };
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
    tables,
    calls,
    client: {
      from: (t: string) => {
        tables.push(t);
        return chain(t);
      },
      rpc: (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        if (fn === "record_guidance_request")
          return Promise.resolve(
            failed(fn)
              ? { data: null, error: errorFor() }
              : { data: "00000000-0000-4000-8000-000000000001", error: null },
          );
        return Promise.resolve(result(fn));
      },
    } as never,
  };
}

const words = (list: string[], max = 12) =>
  fc
    .array(fc.constantFrom(...list), { minLength: 1, maxLength: max })
    .map((w) => w.join(" "));
const calmText = words(CALM);
const input = (text: string, over: Partial<GuidanceInput> = {}) =>
  ({
    circleId: CIRCLE,
    mode: "free_text",
    text,
    ...over,
  }) as GuidanceInput;
const failure: fc.Arbitrary<Failure> = fc.oneof(
  fc.constant(null),
  fc.constant(null),
  fc.constantFrom(
    { table: "scenario_cards" },
    { table: "scenario_card_options" },
    { table: "knowledge_sources" },
    { table: "red_flag_rules" },
  ),
  fc.constantFrom(
    { rpc: "guidance_record_signals" as const },
    { rpc: "guidance_consent" as const },
    { rpc: "guidance_consent" as const, code: "42501" },
    { rpc: "record_guidance_request" as const },
    { rpc: "record_guidance_request" as const, code: "42501" },
  ),
  fc.constant({ badSignals: true as const }),
);
const kinds = (items: ResponseItem[]) => items.map((i) => i.kind);
/** The options a correct engine shows for a card: readable sources only, lowest positions first. */
const expectedOptionIds = (lib: Library, cardId: string) => {
  const readable = new Set(lib.readable.map((s) => s.id));
  const card = lib.cards.find((c) => c.id === cardId)!;
  return card.options
    .filter((o) => readable.has(o.source_id))
    .sort((a, b) => a.position - b.position)
    .map((o) => o.id);
};

describe("Property E: guidance is grounded (R7.2 to R7.5)", () => {
  it("every option cites a readable source, comes from one card, and there are at most three", async () => {
    await fc.assert(
      fc.asyncProperty(library, calmText, async (lib, text) => {
        const db = fakeDb(lib, null, {});
        const r = await runGuidance(db.client, input(text));
        expect(r.ok).toBe(true);
        const readable = new Set(lib.readable.map((s) => s.id));
        const options = r.response.items.filter((i) => i.kind === "option");
        expect(options.length).toBeLessThanOrEqual(3);
        for (const o of options)
          expect(o.kind === "option" && readable.has(o.source.id)).toBe(true);
        if (r.response.matchedCardId) {
          const card = lib.cards.find(
            (c) => c.id === r.response.matchedCardId,
          )!;
          expect(card.scenario_key).not.toBe("general_safety");
          // The source filter keeps out options whose source is not readable, and shows the
          // readable ones (review on #75: showing nothing at all must fail too).
          const shown = options.map((o) =>
            o.kind === "option" ? o.optionId : "",
          );
          expect(shown).toEqual(
            expectedOptionIds(lib, card.id)
              .slice(0, 3)
              .filter((id) => shown.includes(id)),
          );
          expect(shown.length).toBe(
            Math.min(3, expectedOptionIds(lib, card.id).length),
          );
        }
        // Only the approved library tables, the profile and the red-flag rules are read.
        for (const t of db.tables) expect(READABLE_TABLES.has(t), t).toBe(true);
      }),
      RUNS,
    );
  });
  it("an option whose source is not readable never shows, and readable ones on the same card still do", async () => {
    await fc.assert(
      fc.asyncProperty(
        source,
        source,
        fc.uniqueArray(uuid, { minLength: 5, maxLength: 5 }),
        async (
          visibleBase,
          hiddenBase,
          [visibleId, hiddenSrcId, cardId, okId, hiddenId],
        ) => {
          const visible = { ...visibleBase, id: visibleId };
          const hidden = { ...hiddenBase, id: hiddenSrcId };
          const lib: Library = {
            readable: [visible],
            hidden: [hidden],
            rules: [],
            cards: [
              {
                id: cardId,
                slug: "c",
                scenario_key: "declined_task",
                title: "A card",
                plain_explanation: "x",
                uncertainty_statement: "Not every idea fits.",
                seek_help_text: "Call the clinician.",
                match_keywords: [["bath"]],
                priority: 1,
                options: [
                  {
                    id: hiddenId,
                    card_id: cardId,
                    position: 1,
                    option_text: "Hidden idea.",
                    preference_template: null,
                    source_id: hidden.id,
                  },
                  {
                    id: okId,
                    card_id: cardId,
                    position: 2,
                    option_text: "Readable idea.",
                    preference_template: null,
                    source_id: visible.id,
                  },
                ],
              },
            ],
          };
          const r = await runGuidance(
            fakeDb(lib, null, {}).client,
            input("she will not take a bath"),
          );
          expect(r.ok).toBe(true);
          const options = r.response.items.filter((i) => i.kind === "option");
          expect(
            options.map((o) => (o.kind === "option" ? o.optionId : "")),
          ).toEqual([okId]);
          expect(JSON.stringify(r.response)).not.toContain("Hidden idea.");
        },
      ),
      RUNS,
    );
  });
  it("text that matches no card gives no_match: no card, no options, the safety texts", async () => {
    await fc.assert(
      fc.asyncProperty(library, words(UNMATCHED), async (lib, text) => {
        const r = await runGuidance(fakeDb(lib, null, {}).client, input(text));
        expect(r.ok).toBe(true);
        expect(r.response.responseMode).toBe("no_match");
        expect(r.response.matchedCardId).toBeNull();
        const k = kinds(r.response.items);
        expect(k).not.toContain("option");
        expect(k).toContain("no_match");
        expect(k.slice(-3)).toEqual(["uncertainty", "seek_help", "disclaimer"]);
      }),
      RUNS,
    );
  });
  it("a picked scenario shows only a card of that scenario, or no_match", async () => {
    await fc.assert(
      fc.asyncProperty(
        library,
        fc.constantFrom("outing_conflict", "declined_task") as fc.Arbitrary<
          "outing_conflict" | "declined_task"
        >,
        async (lib, scenarioKey) => {
          const r = await runGuidance(
            fakeDb(lib, null, {}).client,
            input("", { mode: "scenario_card", scenarioKey, text: undefined }),
          );
          expect(r.ok).toBe(true);
          if (r.response.matchedCardId)
            expect(
              lib.cards.find((c) => c.id === r.response.matchedCardId)!
                .scenario_key,
            ).toBe(scenarioKey);
          else expect(r.response.responseMode).toBe("no_match");
        },
      ),
      RUNS,
    );
  });
  it("the same text and library always give the same response", async () => {
    await fc.assert(
      fc.asyncProperty(library, calmText, async (lib, text) => {
        const a = await runGuidance(fakeDb(lib, null, {}).client, input(text));
        const b = await runGuidance(
          fakeDb(lib, null, {}).client,
          input(` ${text.toUpperCase()}  `),
        );
        expect(b.response).toEqual(a.response);
      }),
      RUNS,
    );
  });
});

describe("Property H: every guidance request leaves provenance (R7.12)", () => {
  it("one record call per response to a member, none for an outsider, and it matches what was shown", async () => {
    await fc.assert(
      fc.asyncProperty(
        library,
        calmText,
        failure,
        fc.boolean(),
        async (lib, text, fail, picked) => {
          const db = fakeDb(lib, fail, {});
          const r = await runGuidance(
            db.client,
            picked
              ? input(text, {
                  mode: "scenario_card",
                  scenarioKey: "declined_task",
                  text: undefined,
                })
              : input(text),
          );
          const records = db.calls.filter(
            (c) => c.fn === "record_guidance_request",
          );
          const outsider =
            fail &&
            "rpc" in fail &&
            fail.rpc === "guidance_consent" &&
            fail.code === "42501";
          if (outsider) {
            expect(r.ok).toBe(false);
            expect(!r.ok && r.reason).toBe("not_allowed");
            expect(records).toHaveLength(0);
            return;
          }
          // Every other path tries to record exactly once, also when the read or the record fails.
          expect(records).toHaveLength(1);
          if (fail && "rpc" in fail && fail.rpc === "record_guidance_request")
            expect(!r.ok && r.reason).toBe(
              fail.code === "42501" ? "not_allowed" : "unavailable",
            );
          const args = records[0].args;
          const snapshot = args.p_output_snapshot as { items: ResponseItem[] };
          expect(snapshot.items).toEqual(r.response.items);
          expect(args.p_source_ids).toEqual(r.response.sourceIds);
          expect(args.p_uncertainty_statement).toBe(
            r.response.uncertaintyStatement,
          );
          expect(args.p_question_text).toBe(picked ? null : text);
          expect(args.p_disclaimer_version).toBe(r.response.disclaimerVersion);
        },
      ),
      RUNS,
    );
  });
});

describe("Property K: escalation comes first (R7.9, R14.6, S-3)", () => {
  const notice = async (lib: Library, text: string) => {
    const db = fakeDb(lib, null, {});
    const r = await runGuidance(db.client, input(text));
    expect(r.response.items[0].kind, text).toBe("escalation");
    expect(r.response.escalationFirst).toBe(true);
    const record = db.calls.find((c) => c.fn === "record_guidance_request")!;
    const snap = record.args.p_output_snapshot as {
      items: ResponseItem[];
      escalation_first: boolean;
    };
    expect(snap.items[0].kind).toBe("escalation");
    expect(snap.escalation_first).toBe(true);
  };
  it.each(MUST_TRIGGER)(
    "%s: '%s' anywhere in a note puts the notice first, with or without approved rules",
    async (_category, phrase) => {
      await fc.assert(
        fc.asyncProperty(
          library,
          calmText,
          calmText,
          async (lib, before, after) => {
            await notice(lib, `${before} ${phrase} ${after}`);
          },
        ),
        { ...RUNS, numRuns: 50 },
      );
    },
  );
  it.each([",", ", ", " - ", ": ", " (", "… ", "—", "; ", ". "])(
    "'fell%sasleep' is still a fall (review on #63)",
    async (sep) => {
      await fc.assert(
        fc.asyncProperty(library, calmText, async (lib, before) => {
          await notice(lib, `${before} she fell${sep}asleep now`);
        }),
        { ...RUNS, numRuns: 20 },
      );
    },
  );
  it("a yes to the safety check, a record signal, or any failure puts the notice first and shows no idea before it", async () => {
    await fc.assert(
      fc.asyncProperty(
        library,
        calmText,
        fc.oneof(
          fc.constant({ kind: "safety" as const }),
          fc
            .constantFrom(
              "unresolved_tasks",
              "escalating_support",
              "record_flag",
            )
            .map((s) => ({ kind: "signal" as const, s })),
          failure
            .filter(
              (f) =>
                f !== null &&
                !("code" in f && f.code === "42501") &&
                !("rpc" in f && f.rpc === "record_guidance_request"),
            )
            .map((f) => ({ kind: "fail" as const, f })),
        ),
        async (lib, text, trigger) => {
          const db = fakeDb(
            lib,
            trigger.kind === "fail" ? trigger.f : null,
            trigger.kind === "signal" ? { [trigger.s]: true } : {},
          );
          const r = await runGuidance(
            db.client,
            input(text, { safetyYes: trigger.kind === "safety" }),
          );
          const k = kinds(r.response.items);
          expect(k[0]).toBe("escalation");
          const firstOption = k.indexOf("option");
          if (firstOption !== -1) expect(firstOption).toBeGreaterThan(0);
        },
      ),
      RUNS,
    );
  });
});
