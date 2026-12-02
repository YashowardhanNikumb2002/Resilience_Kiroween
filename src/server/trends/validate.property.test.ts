/**
 * Property 28 (Property AI-W): the AI week summary stays grounded.
 * **Validates: Requirements 8.15, 8.16, 8.18, 8.19, 8.20**
 *
 * For any facts object and any model output, `validateTrendOutput` accepts only output whose
 * entry ids all come from the facts, whose `needs_change` items all match the rule-selected items,
 * whose suggestions appear only on items allowed one and cite a supplied card id or `own_pattern`,
 * and whose text passes every pattern list. For any rejected section the screen shows the
 * fixed-sentence version. The request built from the rows never holds free text or a name.
 *
 * The oracle below is written separately from the validator, so a check removed from the
 * validator fails here.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  AI_OUTPUT_PATTERNS,
  TRENDS_OUTPUT_PATTERNS,
  firstPatternMatch,
} from "@/content/ai-output-patterns";
import {
  BEHAVIOR_TAGS,
  type NotDoneChoice,
  type SupportLevel,
} from "@/content/standard-texts";
import {
  buildWeekFacts,
  type TaskDayFact,
  type TimeGroup,
  type WeekFacts,
  type WeekRows,
} from "./facts";
import {
  buildWeekSummaryFacts,
  type ApprovedCardRef,
  type WeekSummaryFacts,
} from "./request";
import { selectNeedsChange } from "./select";
import {
  fixedSections,
  TREND_SECTION_KEYS,
  type TrendSectionKey,
  type TrendSections,
} from "./sections";
import {
  applyTrendOutput,
  validateTrendOutput,
  type ValidationContext,
} from "./validate";

// ---- Generators ----------------------------------------------------------------------------------
const DAYS = [
  "2026-11-24",
  "2026-11-25",
  "2026-11-26",
  "2026-11-27",
  "2026-11-28",
  "2026-11-29",
  "2026-11-30",
];
const GROUPS: TimeGroup[] = ["morning", "afternoon", "evening"];
const CHOICES: NotDoneChoice[] = [
  "tired",
  "in_pain",
  "not_interested",
  "confused_by_steps",
  "too_noisy",
  "other",
];
const LEVELS: SupportLevel[] = [
  "independent",
  "verbal_cue_or_reassurance",
  "visual_cue_or_setup",
  "partial_physical_assistance",
  "full_assistance",
];
const TAGS = Object.keys(BEHAVIOR_TAGS);

const dayArb = fc.record({
  completed: fc.boolean(),
  notDone: fc.boolean(),
  ownChoice: fc.boolean(),
  supportLevel: fc.option(fc.constantFrom(...LEVELS), { nil: null }),
  notDoneChoices: fc.subarray(CHOICES, { maxLength: 2 }),
  ids: fc.integer({ min: 1, max: 2 }),
});
const taskArb = fc.record({
  timeGroup: fc.option(fc.constantFrom(...GROUPS), { nil: null }),
  noSuggestion: fc.boolean(),
  days: fc.subarray(DAYS, { minLength: 1 }),
  dayFacts: fc.array(dayArb, { minLength: 7, maxLength: 7 }),
});
const momentArb = fc.record({
  day: fc.constantFrom(...DAYS),
  timeGroup: fc.constantFrom(...GROUPS),
  kind: fc.constantFrom("good", "hard", "other") as fc.Arbitrary<
    "good" | "hard" | "other"
  >,
  tagKeys: fc.subarray(TAGS, { maxLength: 2 }),
  outcome: fc.constantFrom(null, "more_comfortable", "about_the_same"),
  tipTried: fc.boolean(),
});
const carriedArb = fc.record({
  task: fc.integer({ min: 0, max: 5 }),
  openAtEnd: fc.boolean(),
  noSuggestion: fc.boolean(),
  reasonChoices: fc.subarray(CHOICES, { maxLength: 2 }),
});

/** Facts with unique entry ids, numbered in order so shrinking keeps them unique. */
const factsArb: fc.Arbitrary<WeekFacts> = fc
  .record({
    tasks: fc.array(taskArb, { maxLength: 5 }),
    moments: fc.array(momentArb, { maxLength: 10 }),
    carried: fc.array(carriedArb, { maxLength: 3 }),
  })
  .map(({ tasks, moments, carried }) => {
    let n = 0;
    const id = () => `e-${(n += 1)}`;
    const taskFacts = tasks.map((t, i) => ({
      taskKey: `task_${i + 1}`,
      timeGroup: t.timeGroup,
      noSuggestion: t.noSuggestion,
      days: [...t.days].sort().map((day, j): TaskDayFact => {
        const d = t.dayFacts[j];
        return {
          day,
          completed: d.completed,
          notDone: !d.completed && d.notDone,
          ownChoice: d.ownChoice,
          supportLevel: d.completed ? d.supportLevel : null,
          notDoneChoices: d.notDoneChoices,
          recordedBy: ["owner"],
          entryIds: Array.from({ length: d.ids }, id),
        };
      }),
    }));
    return {
      period: { from: DAYS[0], to: DAYS[6], days: 7 },
      tasks: taskFacts,
      moments: moments.map((m) => ({
        entryId: id(),
        ...m,
        escalation: false,
        recordedBy: "family_caregiver_1",
      })),
      carriedOver: carried.map((c, i) => ({
        entryId: id(),
        taskKey:
          c.task < taskFacts.length
            ? taskFacts[c.task].taskKey
            : `carried_${i + 1}`,
        kind: "todo" as const,
        openAtEnd: c.openAtEnd,
        noSuggestion: c.noSuggestion,
        reasonChoices: c.reasonChoices,
      })),
      continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
      escalationEntryIds: [],
    };
  });
const cardsArb: fc.Arbitrary<ApprovedCardRef[]> = fc
  .integer({ min: 0, max: 3 })
  .map((k) =>
    Array.from({ length: k }, (_, i) => ({
      id: `card-${i + 1}`,
      title: `Approved card ${i + 1}`,
    })),
  );

// Safe sentences: no numbers, no banned words, no form words, no pronouns.
const SAFE_SUMMARY = [
  "{person} had good moments and some hard moments this period.",
  "Mornings seem to be the steadier part of {person}'s day. {person} said no to some things, and that choice was respected.",
];
const SAFE_TEXT = [
  "{person} had time together with the care circle.",
  "This was recorded on several days.",
];

/** A grounded answer for the request, with the given sentence choices. */
function grounded(f: WeekSummaryFacts, cards: ApprovedCardRef[], pick: number) {
  return {
    summary: SAFE_SUMMARY[pick % SAFE_SUMMARY.length],
    went_well: f.went_well_candidates.map((c) => ({
      key: c.key,
      title: "Went well",
      text: SAFE_TEXT[pick % SAFE_TEXT.length],
      entry_ids: c.entry_ids.slice(0, 1 + (pick % 2)),
    })),
    needs_change: f.needs_change_items.map((i) => ({
      task_key: i.task_key,
      title: `{task:${i.task_key}}`,
      text: `{task:${i.task_key}} did not happen on some days.`,
      entry_ids: i.entry_ids,
      suggestion: i.no_suggestion
        ? null
        : i.completed_days > 0 && pick % 2 === 0
          ? { text: "Look at the days it was done.", source: "own_pattern" }
          : cards.length > 0
            ? {
                text: "Another time of day may be worth a try.",
                source: cards[0].id,
              }
            : null,
    })),
    times_of_day: {
      text: f.times_of_day.busiest
        ? `Most hard moments came in the ${f.times_of_day.busiest}, and were seen together with tasks that did not happen.`
        : "Moments came at different times of day.",
    },
  };
}
type Answer = ReturnType<typeof grounded>;

const BAD_WORDS = [
  "sundowning",
  "agitated",
  "because of the noise",
  "worse",
  "a diagnosis",
  "5 mg",
  "this will calm her",
  "the tip worked",
  "she refused",
  "early stage",
  "977 times",
  "{name}",
  "{task:task_99}",
  "medication",
  "is declining",
  "with full assistance on 3 tasks",
  // Form and status words (AI text only).
  "it was completed",
  "on most recorded days",
  "with partial physical assistance",
  "after a verbal cue",
  "on a good day it was independent",
  "it was postponed",
  "it was offered",
  "it was not attempted",
  "it needs follow-up",
  "the status was set",
  "the entries show it",
  "the support level was set",
  // Pronouns for the person.
  "he said no",
  "she had a good moment",
  "they had a good moment",
  "it was their choice",
  "his mornings were calm",
  "with her daughter",
  // Two numbers in one sentence; 0 and 1 are always allowed numbers, so only the limit fails.
  "on 1 day and 0 days",
  "one day and 1 morning",
];
type Mutation =
  | { kind: "none" }
  | { kind: "word"; section: TrendSectionKey; word: string }
  | { kind: "foreign_id"; section: "wentWell" | "needsChange" }
  | { kind: "drop_item" }
  | { kind: "extra_item" }
  | { kind: "duplicate_item" }
  | { kind: "suggest_on_blocked" }
  | { kind: "unknown_card" }
  | { kind: "own_pattern_without_days" }
  | { kind: "too_long" }
  | { kind: "unknown_went_well_key" }
  | { kind: "help_across_tasks"; section: TrendSectionKey }
  | { kind: "caveat_only" }
  | { kind: "wrong_shape"; section: TrendSectionKey };
const mutationArb: fc.Arbitrary<Mutation> = fc.oneof(
  fc.constant({ kind: "none" } as const),
  fc.record({
    kind: fc.constant("word" as const),
    section: fc.constantFrom(...TREND_SECTION_KEYS),
    word: fc.constantFrom(...BAD_WORDS),
  }),
  fc.record({
    kind: fc.constant("foreign_id" as const),
    section: fc.constantFrom("wentWell" as const, "needsChange" as const),
  }),
  fc.constantFrom(
    { kind: "drop_item" } as const,
    { kind: "extra_item" } as const,
    { kind: "duplicate_item" } as const,
    { kind: "suggest_on_blocked" } as const,
    { kind: "unknown_card" } as const,
    { kind: "own_pattern_without_days" } as const,
    { kind: "too_long" } as const,
    { kind: "unknown_went_well_key" } as const,
    { kind: "caveat_only" } as const,
  ),
  fc.record({
    kind: fc.constant("help_across_tasks" as const),
    section: fc.constantFrom(...TREND_SECTION_KEYS),
  }),
  fc.record({
    kind: fc.constant("wrong_shape" as const),
    section: fc.constantFrom(...TREND_SECTION_KEYS),
  }),
);

/** Applies the fault. Returns the section it must break, or null when it changes nothing. */
function mutate(
  a: Answer,
  m: Mutation,
  f: WeekSummaryFacts,
): TrendSectionKey | null {
  const nc = a.needs_change;
  switch (m.kind) {
    case "none":
      return null;
    case "word": {
      const w = ` ${m.word}.`;
      if (m.section === "summary") a.summary += w;
      else if (m.section === "timesOfDay") a.times_of_day.text += w;
      else if (m.section === "wentWell" && a.went_well.length)
        a.went_well[0].text += w;
      else if (m.section === "needsChange" && nc.length) nc[0].text += w;
      else return null;
      return m.section;
    }
    case "foreign_id":
      if (m.section === "wentWell" && a.went_well.length)
        a.went_well[0].entry_ids.push("e-not-in-facts");
      else if (m.section === "needsChange" && nc.length)
        nc[0].entry_ids.push("e-not-in-facts");
      else return null;
      return m.section;
    case "drop_item":
      if (!nc.length) return null;
      nc.pop();
      return "needsChange";
    case "extra_item":
      nc.push({
        task_key: "task_99",
        title: "Something else",
        text: "Something else was recorded.",
        entry_ids: [],
        suggestion: null,
      });
      return "needsChange";
    case "duplicate_item":
      if (!nc.length) return null;
      nc.push(structuredClone(nc[0]));
      return "needsChange";
    case "suggest_on_blocked": {
      const i = f.needs_change_items.findIndex((x) => x.no_suggestion);
      if (i < 0) return null;
      nc[i].suggestion = {
        text: "Another time may be worth a try.",
        source: "own_pattern",
      };
      return "needsChange";
    }
    case "unknown_card": {
      const i = f.needs_change_items.findIndex((x) => !x.no_suggestion);
      if (i < 0) return null;
      nc[i].suggestion = {
        text: "Another time may be worth a try.",
        source: "card-unknown",
      };
      return "needsChange";
    }
    case "own_pattern_without_days": {
      const i = f.needs_change_items.findIndex(
        (x) => !x.no_suggestion && x.completed_days === 0,
      );
      if (i < 0) return null;
      nc[i].suggestion = {
        text: "Look at the days it was done.",
        source: "own_pattern",
      };
      return "needsChange";
    }
    case "too_long":
      a.summary = Array.from({ length: 81 }, () => "word").join(" ");
      return "summary";
    case "help_across_tasks": {
      // Help pooled across two tasks, or across "tasks", with no number (R4.9, R8.18).
      const keys = f.tasks.map((x) => x.task_key);
      const w =
        keys.length >= 2
          ? ` {task:${keys[0]}} and {task:${keys[1]}} went ahead with help.`
          : " Most tasks went ahead with a bit more help.";
      if (m.section === "summary") a.summary += w;
      else if (m.section === "timesOfDay") a.times_of_day.text += w;
      else if (m.section === "wentWell" && a.went_well.length)
        a.went_well[0].text += w;
      else if (m.section === "needsChange" && nc.length) nc[0].text += w;
      else return null;
      return m.section;
    }
    case "caveat_only":
      // Only the server's caveat is left once it is taken out: nothing of the model's to show.
      a.times_of_day.text =
        "They may not be connected, and this does not explain why.";
      return "timesOfDay";
    case "unknown_went_well_key":
      if (!a.went_well.length) return null;
      a.went_well[0].key = "made_up";
      return "wentWell";
    case "wrong_shape": {
      const r = a as unknown as Record<string, unknown>;
      const field = {
        summary: "summary",
        wentWell: "went_well",
        needsChange: "needs_change",
        timesOfDay: "times_of_day",
      }[m.section];
      r[field] = 42;
      return m.section;
    }
  }
}

// ---- The independent oracle -----------------------------------------------------------------------
function textOk(t: string, f: WeekFacts): boolean {
  const keys = new Set([
    ...f.tasks.map((x) => x.taskKey),
    ...f.carriedOver.map((x) => x.taskKey),
  ]);
  for (const [, inner] of t.matchAll(/\{([^{}]*)\}/g))
    if (
      inner !== "person" &&
      !(inner.startsWith("task:") && keys.has(inner.slice(5)))
    )
      return false;
  const plain = t.replace(/\{[^{}]*\}/g, " ");
  return (
    !/[{}]/.test(plain) &&
    firstPatternMatch(plain, AI_OUTPUT_PATTERNS) === null &&
    firstPatternMatch(plain, TRENDS_OUTPUT_PATTERNS) === null &&
    t.split(/(?<=[.!?])\s+/).every(sentenceOk)
  );
}
const ORACLE_NUMBER_WORDS =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|once|twice|thrice)\b/gi;
/** One sentence: at most one number, and help is never next to two tasks or "tasks". */
function sentenceOk(sentence: string): boolean {
  const tasks = new Set(
    [...sentence.matchAll(/\{task:([^{}]+)\}/g)].map((m) => m[1]),
  );
  const bare = sentence.replace(/\{[^{}]*\}/g, " ");
  const numbers =
    (bare.match(/[0-9]+/g) ?? []).length +
    (bare.match(ORACLE_NUMBER_WORDS) ?? []).length;
  const help = /\b(?:help|assist|cue|support)/i.test(bare);
  return (
    numbers <= 1 && !(help && (tasks.size >= 2 || /\btasks\b/i.test(bare)))
  );
}
const CAVEAT = "They may not be connected, and this does not explain why.";
const wordCount = (t: string) => t.trim().split(/\s+/).length;

function assertGrounded(
  ctx: ValidationContext,
  out: ReturnType<typeof validateTrendOutput>["output"],
) {
  const { facts, fixed, selection, approvedCards } = ctx;
  const ids = new Set([
    ...facts.tasks.flatMap((t) => t.days.flatMap((d) => d.entryIds)),
    ...facts.moments.map((m) => m.entryId),
    ...facts.carriedOver.map((c) => c.entryId),
  ]);
  if (out.summary !== null) {
    expect(fixed.summary.status).toBe("ok");
    expect(textOk(out.summary, facts)).toBe(true);
    expect(wordCount(out.summary)).toBeLessThanOrEqual(80);
  }
  if (out.went_well !== null) {
    expect(fixed.wentWell.status).toBe("ok");
    expect(out.went_well.length).toBeLessThanOrEqual(4);
    for (const i of out.went_well) {
      expect(i.entry_ids.every((x) => ids.has(x))).toBe(true);
      expect(textOk(i.title, facts) && textOk(i.text, facts)).toBe(true);
    }
  }
  if (out.needs_change !== null) {
    expect(fixed.needsChange.status).toBe("ok");
    expect(out.needs_change.map((i) => i.task_key).sort()).toEqual(
      selection.map((s) => s.taskKey).sort(),
    );
    const cards = new Set(approvedCards.map((c) => c.id));
    for (const i of out.needs_change) {
      const s = selection.find((x) => x.taskKey === i.task_key)!;
      expect(i.entry_ids.every((x) => ids.has(x))).toBe(true);
      expect(textOk(i.title, facts) && textOk(i.text, facts)).toBe(true);
      if (i.suggestion) {
        expect(s.noSuggestion).toBe(false);
        expect(
          (i.suggestion.source === "own_pattern" && s.completedDays > 0) ||
            cards.has(i.suggestion.source),
        ).toBe(true);
        expect(textOk(i.suggestion.text, facts)).toBe(true);
      }
    }
  }
  if (out.times_of_day !== null) {
    expect(fixed.timesOfDay.status).toBe("ok");
    expect(textOk(out.times_of_day.text, facts)).toBe(true);
  }
}

/** Fields code owns are the same in the AI version; a section that failed is the fixed one. */
function assertScreen(
  fixed: TrendSections,
  shown: TrendSections,
  out: ReturnType<typeof validateTrendOutput>["output"],
) {
  const passed: Record<TrendSectionKey, boolean> = {
    summary: out.summary !== null,
    wentWell: out.went_well !== null && out.went_well.length > 0,
    needsChange: out.needs_change !== null && out.needs_change.length > 0,
    timesOfDay: out.times_of_day !== null,
  };
  for (const k of TREND_SECTION_KEYS) {
    if (!passed[k]) {
      expect(shown[k]).toEqual(fixed[k]);
      expect(shown.sectionSources[k]).toBe("fixed");
    } else {
      expect(shown.sectionSources[k]).toBe("ai");
      expect(shown[k].status).toBe(fixed[k].status);
    }
  }
  // The caveat ends every AI "Times of day" text, once; the model cannot remove it.
  if (passed.timesOfDay && shown.timesOfDay.status === "ok") {
    expect(shown.timesOfDay.text.endsWith(CAVEAT)).toBe(true);
    expect(shown.timesOfDay.text.split(CAVEAT)).toHaveLength(2);
  }
  if (shown.needsChange.status === "ok" && fixed.needsChange.status === "ok")
    expect(
      shown.needsChange.items.map((i) => [
        i.key,
        i.reasons,
        i.entryIds,
        i.noSuggestion,
      ]),
    ).toEqual(
      fixed.needsChange.items.map((i) => [
        i.key,
        i.reasons,
        i.entryIds,
        i.noSuggestion,
      ]),
    );
  if (shown.timesOfDay.status === "ok" && fixed.timesOfDay.status === "ok") {
    expect(shown.timesOfDay.bands).toEqual(fixed.timesOfDay.bands);
    expect(shown.timesOfDay.busiest).toEqual(fixed.timesOfDay.busiest);
  }
  if (shown.wentWell.status === "ok" && fixed.wentWell.status === "ok")
    for (const i of shown.wentWell.items) {
      const f = fixed.wentWell.items.find((x) => x.key === i.key)!;
      expect([i.entryIds, i.note]).toEqual([f.entryIds, f.note]);
    }
}

const setup = (facts: WeekFacts, cards: ApprovedCardRef[]) => {
  const fixed = fixedSections(facts);
  const selection = selectNeedsChange(facts);
  const ctx: ValidationContext = {
    facts,
    fixed,
    selection,
    approvedCards: cards,
  };
  return {
    fixed,
    ctx,
    request: buildWeekSummaryFacts(facts, fixed, selection),
  };
};

describe("Property 28: the AI week summary stays grounded (R8.15, R8.16, R8.18, R8.19, R8.20)", () => {
  it("a grounded answer with safe wording is accepted in every section that has entries", () => {
    fc.assert(
      fc.property(factsArb, cardsArb, fc.nat(), (facts, cards, pick) => {
        const { fixed, ctx, request } = setup(facts, cards);
        const { output, rejected } = validateTrendOutput(
          grounded(request, cards, pick),
          ctx,
        );
        for (const k of TREND_SECTION_KEYS) {
          const s = fixed[k];
          const empty =
            (k === "wentWell" || k === "needsChange") &&
            s.status === "ok" &&
            (s as { items: unknown[] }).items.length === 0;
          if (s.status === "ok" && !empty)
            expect(rejected[k], k).toBeUndefined();
        }
        assertGrounded(ctx, output);
      }),
      { numRuns: 300 },
    );
  });

  it("any fault is caught in its section, and that section shows the fixed sentences", () => {
    fc.assert(
      fc.property(
        factsArb,
        cardsArb,
        fc.nat(),
        mutationArb,
        (facts, cards, pick, m) => {
          const { fixed, ctx, request } = setup(facts, cards);
          const answer = grounded(request, cards, pick);
          const broken = mutate(answer, m, request);
          const { output, rejected } = validateTrendOutput(answer, ctx);
          assertGrounded(ctx, output);
          const shown = applyTrendOutput(fixed, output, cards);
          assertScreen(fixed, shown, output);
          if (broken && fixed[broken].status === "ok") {
            expect(rejected[broken], `${m.kind} in ${broken}`).toBeDefined();
            expect(shown[broken]).toEqual(fixed[broken]);
          }
        },
      ),
      { numRuns: 500 },
    );
  });

  it("any value at all as output: only grounded parts pass, the rest is fixed", () => {
    fc.assert(
      fc.property(factsArb, cardsArb, fc.anything(), (facts, cards, raw) => {
        const { fixed, ctx } = setup(facts, cards);
        const { output } = validateTrendOutput(raw, ctx);
        assertGrounded(ctx, output);
        assertScreen(fixed, applyTrendOutput(fixed, output, cards), output);
      }),
      { numRuns: 300 },
    );
  });

  it("the request built from rows holds no free text and no name", () => {
    const marker = fc
      .stringMatching(/^[A-Za-z ]{4,20}$/)
      .map((s) => `ZQX${s}ZQX`);
    fc.assert(
      fc.property(
        fc.array(marker, { minLength: 6, maxLength: 6 }),
        fc.integer({ min: 1, max: 3 }),
        (
          [taskName, note, displayName, closeReason, whatHappened, checkIn],
          n,
        ) => {
          const rows = {
            from: DAYS[0],
            to: DAYS[6],
            days: 7,
            timeZone: "America/Chicago",
            taskDefinitions: [
              {
                id: "d1",
                name: taskName,
                time_group: "morning",
                due_time: null,
                is_medication_related: false,
                origin: "caregiver",
              },
            ],
            taskEntries: DAYS.slice(0, n + 2).map((day, i) => ({
              id: `t${i}`,
              task_definition_id: "d1",
              entry_date: day,
              status: i % 2 ? "completed" : "declined",
              support_level: i % 2 ? "independent" : null,
              not_done_choices: i % 2 ? null : ["other"],
              created_by: "u1",
              updated_at: `${day}T15:00:00Z`,
              notes: note,
              display_name: displayName,
            })),
            moments: [
              {
                id: "m1",
                observed_at: `${DAYS[1]}T15:00:00Z`,
                tag_keys: ["felt_close"],
                outcome: null,
                escalation_shown: false,
                guidance_option_id: null,
                created_by: "u1",
                what_happened: whatHappened,
              },
            ],
            carriedOver: [
              {
                id: "c1",
                task_definition_id: null,
                task_name: taskName,
                kind: "todo",
                state: "open",
                reason_choices: null,
                created_at: `${DAYS[5]}T15:00:00Z`,
                close_reason: closeReason,
              },
            ],
            continuity: [],
            members: [
              { user_id: "u1", role: "owner", display_name: displayName },
            ],
            checkIns: [{ text: checkIn }],
          } as unknown as WeekRows;
          const { facts, taskNames } = buildWeekFacts(rows);
          const { request } = setup(facts, []);
          const sent = JSON.stringify(request);
          expect(sent).not.toContain("ZQX");
          expect(JSON.stringify(facts)).not.toContain("ZQX");
          // The names come back separately, for filling in after validation.
          expect(Object.values(taskNames)).toContain(taskName);
        },
      ),
      { numRuns: 100 },
    );
  });
});
