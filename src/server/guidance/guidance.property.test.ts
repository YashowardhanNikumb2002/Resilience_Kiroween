/**
 * Task 4.7: property tests for guidance (design properties 5 E, 8 H and 11 K), with fast-check.
 *
 * Each run builds a random library and random input, and calls the real service (runGuidance)
 * against a fake database that returns what row-level security would return: approved cards,
 * their options and approved sources only. The fake can also leak an option whose source is not
 * readable, and can fail any read, so the properties cover the engine's own filtering and its
 * fail-closed paths. The database half of each property is in supabase/rls (4.6).
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BUILT_IN_KEYWORD_RULES, type ResponseItem } from "./engine";
import { runGuidance, type GuidanceInput } from "./respond";

const CIRCLE = "00000000-0000-4000-8000-000000000000";
const READABLE_TABLES = new Set([
  "scenario_cards",
  "scenario_card_options",
  "knowledge_sources",
  "red_flag_rules",
  "profile_fields",
  "person_profiles",
]);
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
const KEYWORDS = ["store", "bath", "go out", "walk", "lunch", "tea"];

const uuid = fc.uuid({ version: 4 });
const source = fc.record({
  id: uuid,
  title: fc.constantFrom("Bathing", "Wandering", "Meals"),
  publisher: fc.constant("Test publisher"),
  url_or_citation: fc.constant("https://www.example.org/page"),
  published_or_reviewed_on: fc.constant("2026-11-26"),
});
/** A library: sources the caregiver can read, and cards whose options may point at any source. */
const library = fc
  .tuple(
    fc.array(source, { minLength: 0, maxLength: 4 }),
    fc.array(source, { minLength: 0, maxLength: 2 }), // not readable (draft): must never show
  )
  .chain(([readable, hidden]) => {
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
      cards: fc.array(card, { maxLength: 4 }),
    });
  });
type Library = {
  readable: { id: string }[];
  cards: (Record<string, unknown> & {
    id: string;
    options: Record<string, unknown>[];
  })[];
};
type Failure =
  | null
  | { table: string }
  | { rpc: "guidance_record_signals" | "guidance_consent"; code?: string }
  | { badSignals: true };

/** The fake database. Records every table read and every function call. */
function fakeDb(
  lib: Library,
  failure: Failure,
  signals: Record<string, boolean>,
) {
  const tables: string[] = [];
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rows = (table: string): unknown => {
    if (table === "scenario_cards")
      return lib.cards.map((c) => {
        const { options: _options, ...rest } = c;
        return rest;
      });
    if (table === "scenario_card_options")
      return lib.cards.flatMap((c) => c.options);
    if (table === "knowledge_sources") return lib.readable;
    return [];
  };
  const result = (name: string) => {
    if (failure && "table" in failure && failure.table === name)
      return { data: null, error: { code: "XX000", message: "x" } };
    if (failure && "rpc" in failure && failure.rpc === name)
      return {
        data: null,
        error: { code: failure.code ?? "XX000", message: "x" },
      };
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
          return Promise.resolve({
            data: "00000000-0000-4000-8000-000000000001",
            error: null,
          });
        return Promise.resolve(result(fn));
      },
    } as never,
  };
}

const calmText = fc
  .array(fc.constantFrom(...CALM), { minLength: 1, maxLength: 12 })
  .map((w) => w.join(" "));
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
  ),
  fc.constant({ badSignals: true as const }),
);
const kinds = (items: ResponseItem[]) => items.map((i) => i.kind);

describe("Property E: guidance is grounded (R7.2 to R7.5)", () => {
  it("every option cites a readable source, comes from one card, and there are at most three", async () => {
    await fc.assert(
      fc.asyncProperty(library, calmText, async (lib, text) => {
        const db = fakeDb(lib, null, {});
        const r = await runGuidance(db.client, input(text));
        const readable = new Set(lib.readable.map((s) => s.id));
        const options = r.response.items.filter((i) => i.kind === "option");
        expect(options.length).toBeLessThanOrEqual(3);
        for (const o of options)
          expect(o.kind === "option" && readable.has(o.source.id)).toBe(true);
        if (options.length > 0) {
          const card = lib.cards.find(
            (c) => c.id === r.response.matchedCardId,
          )!;
          const ids = new Set(card.options.map((o) => o.id));
          for (const o of options)
            expect(o.kind === "option" && ids.has(o.optionId)).toBe(true);
          expect(card.scenario_key).not.toBe("general_safety");
        } else {
          // No idea without a source: either a matched card whose options were all unreadable,
          // or the "no approved match" safety response.
          expect(kinds(r.response.items)).toEqual(
            expect.arrayContaining(["uncertainty", "seek_help", "disclaimer"]),
          );
        }
        // Only the approved library tables, the profile and the red-flag rules are read.
        for (const t of db.tables) expect(READABLE_TABLES.has(t), t).toBe(true);
      }),
      { numRuns: 300 },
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
      { numRuns: 200 },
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
          if (!r.ok && r.reason === "not_allowed") {
            expect(records).toHaveLength(0);
            return;
          }
          expect(records).toHaveLength(1);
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
      { numRuns: 300 },
    );
  });
});

describe("Property K: escalation comes first (R7.9, R14.6, S-3)", () => {
  const phrase = fc
    .constantFrom(...BUILT_IN_KEYWORD_RULES)
    .chain((r) => fc.constantFrom(...r.any));
  it("a red-flag phrase anywhere in the note puts the notice first, in the response and the record", async () => {
    await fc.assert(
      fc.asyncProperty(
        library,
        calmText,
        calmText,
        phrase,
        async (lib, before, after, flag) => {
          const db = fakeDb(lib, null, {});
          const r = await runGuidance(
            db.client,
            input(`${before} ${flag} ${after}`),
          );
          expect(r.response.items[0].kind).toBe("escalation");
          expect(r.response.escalationFirst).toBe(true);
          const record = db.calls.find(
            (c) => c.fn === "record_guidance_request",
          )!;
          const snap = record.args.p_output_snapshot as {
            items: ResponseItem[];
            escalation_first: boolean;
          };
          expect(snap.items[0].kind).toBe("escalation");
          expect(snap.escalation_first).toBe(true);
        },
      ),
      { numRuns: 300 },
    );
  });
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
            .filter((f) => f !== null && !("code" in f && f.code === "42501"))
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
      { numRuns: 300 },
    );
  });
});
