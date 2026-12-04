/**
 * Property 28 (Property AI-W): the AI week summary stays grounded.
 * **Validates: Requirements 8.15, 8.16, 8.18, 8.19, 8.20, 8.22, 8.23, 8.24, 8.25, 8.27, 8.28**
 *
 * For any facts object and any model output, `validateTrendOutput` accepts only output whose
 * entry ids all come from the facts, whose `needs_change` items each match a rule-selected item
 * (at most once), whose suggestions appear only on items allowed one and cite a supplied card id
 * or `own_pattern`, and whose text passes every pattern list (at most one number and two task
 * names per sentence). A failing list item is dropped and the passing items stay. All or nothing
 * (R8.19): for any first and repair outputs, the screen shows AI text in all four sections or the
 * fixed sentences in all four, never a mix, and every rule-selected "What might need a change"
 * item appears in the version shown. At most one repair call is made, and it carries nothing
 * beyond the original request, the failed parts as the model wrote them and their rule codes. A
 * word for the person's state is shown only when the entries behind the text recorded a value it
 * stands for (R8.24). The request built from the rows never holds free text, a name, who
 * recorded an entry or a caregiver role key. An inference is shown only when `verifyClaim`
 * accepts its claim and an independent evaluation of the claim agrees (task 5.3, 2026-12-02):
 * mismatched ids, fewer than 3 matching entries, an unknown field or value, or a wrong count or
 * contrast is never shown, and nothing is shown in its place. An inference is shown only in a
 * section where the placement rules accept its claim (R8.27, checked against a separate placement
 * oracle), only under that section's AI text, and no section ever shows more than 2.
 *
 * The oracle below is written separately from the validator, so a check removed from the
 * validator fails here.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  AI_OUTPUT_PATTERNS,
  INFERENCE_STATE_WORDS,
  INFERENCE_OUTPUT_PATTERNS,
  INFERENCE_STATE_WORDS_NEVER,
  NO_SUGGESTION_ITEM_PATTERNS,
  TRENDS_OUTPUT_PATTERNS,
  firstPatternMatch,
} from "@/content/ai-output-patterns";
import type {
  GuidanceModel,
  SummarizeWeekOptions,
} from "@/server/guidance/model";
import { TREND_DROP_CODES } from "./drops";
import { weekSummarySections } from "./week-summary";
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
  buildWeekSummaryRequest,
  resolveEntryIds,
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
import { verifyClaim } from "./claims";
import { describeClaim } from "./claim-words";
import type { Claim } from "./claims";
import {
  applyTrendOutput,
  validateTrendOutput,
  type ValidationContext,
  namesOnlyOwnTask,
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
  /** Minutes into the part of the day, so the local time fits the time group. */
  offset: fc.integer({ min: 0, max: 299 }),
});
const BAND_START = { morning: 6 * 60, afternoon: 12 * 60, evening: 17 * 60 };
const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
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
      moments: moments.map(({ offset, ...m }) => ({
        entryId: id(),
        ...m,
        time: hhmm(BAND_START[m.timeGroup] + offset),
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
  "{person} had good moments and some hard moments this week.",
  "Mornings seem to be the steadier part of {person}'s day, with most tasks completed. {person} said no to some things, and that choice was respected.",
];
const SAFE_TEXT = [
  "{person} had time together with the care circle.",
  "This was recorded on several days.",
];

/**
 * A grounded answer for the request, with the given sentence choices. It cites the request's
 * entry keys, as the model does, and comes back with them turned into entry ids, as the
 * pipeline does before the checks (week-summary.ts).
 */
function grounded(
  f: WeekSummaryFacts,
  entryIds: string[],
  cards: ApprovedCardRef[],
  pick: number,
) {
  return resolveEntryIds(keyedAnswer(f, cards, pick), entryIds) as ReturnType<
    typeof keyedAnswer
  >;
}
function keyedAnswer(
  f: WeekSummaryFacts,
  cards: ApprovedCardRef[],
  pick: number,
) {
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
        : "Moments came throughout the day.",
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
  // Form and status words (AI text only). "Completed" is allowed (Nishita, 2026-12-03).
  "it went ahead",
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
  // Proposed 2026-12-03 (review on #11), for Nishita: condition, end-of-life and cause words.
  "it may be Alzheimer's",
  "some memory loss",
  "is deteriorating",
  "the time left",
  "talk of hospice",
  "is dying",
  "noise may be a trigger",
  "as a result of the noise",
  "a result of the noise",
  "since the room was loud",
  "this may explain it",
  "brought on by the noise",
  "the walk helps",
  "ninety days",
  // Hidden and look-alike characters (a zero-width space, a Cyrillic letter, a soft hyphen).
  "an early st\u200Bage",
  "an early st\u0430ge",
  "an early sta\u00ADge",
];
type Mutation =
  | { kind: "none" }
  | { kind: "word"; section: TrendSectionKey; word: string }
  | { kind: "foreign_id"; section: "wentWell" | "needsChange" }
  | { kind: "drop_item" }
  | { kind: "extra_item" }
  | { kind: "duplicate_item" }
  | { kind: "suggest_on_blocked" }
  | { kind: "timing_on_blocked" }
  | { kind: "unknown_card" }
  | { kind: "own_pattern_without_days" }
  | { kind: "too_long" }
  | { kind: "unknown_went_well_key" }
  | { kind: "help_across_tasks"; section: TrendSectionKey }
  | { kind: "caveat_only" }
  | { kind: "three_tasks"; section: TrendSectionKey }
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
    { kind: "timing_on_blocked" } as const,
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
    kind: fc.constant("three_tasks" as const),
    section: fc.constantFrom(...TREND_SECTION_KEYS),
  }),
  fc.record({
    kind: fc.constant("wrong_shape" as const),
    section: fc.constantFrom(...TREND_SECTION_KEYS),
  }),
);

/**
 * What a fault must break: a whole section, or one item of "What went well" or "What might need
 * a change" (by its key), which is dropped while the other items stay. `duplicate` means the
 * second copy of an item is dropped and the first stays.
 */
type Broken =
  | { section: TrendSectionKey; item?: undefined }
  | { section: "wentWell" | "needsChange"; item: string; duplicate?: boolean };
/** Applies the fault. Returns what it must break, or null when it changes nothing. */
function mutate(a: Answer, m: Mutation, f: WeekSummaryFacts): Broken | null {
  const nc = a.needs_change;
  /** Adds text to the section, or to the first item of a list; says what that breaks. */
  const addText = (section: TrendSectionKey, w: string): Broken | null => {
    if (section === "summary") a.summary += w;
    else if (section === "timesOfDay") a.times_of_day.text += w;
    else if (section === "wentWell" && a.went_well.length) {
      a.went_well[0].text += w;
      return { section, item: a.went_well[0].key };
    } else if (section === "needsChange" && nc.length) {
      nc[0].text += w;
      return { section, item: nc[0].task_key };
    } else return null;
    return { section };
  };
  switch (m.kind) {
    case "none":
      return null;
    case "word":
      return addText(m.section, ` ${m.word}.`);
    case "foreign_id":
      if (m.section === "wentWell" && a.went_well.length) {
        a.went_well[0].entry_ids.push("e-not-in-facts");
        return { section: m.section, item: a.went_well[0].key };
      }
      if (m.section === "needsChange" && nc.length) {
        nc[0].entry_ids.push("e-not-in-facts");
        return { section: m.section, item: nc[0].task_key };
      }
      return null;
    case "drop_item": {
      // Not a fault of the item: the missing item keeps its fixed sentence on the screen.
      const gone = nc.pop();
      return gone ? { section: "needsChange", item: gone.task_key } : null;
    }
    case "extra_item":
      nc.push({
        task_key: "task_99",
        title: "Something else",
        text: "Something else was recorded.",
        entry_ids: [],
        suggestion: null,
      });
      return { section: "needsChange", item: "task_99" };
    case "duplicate_item":
      if (!nc.length) return null;
      nc.push(structuredClone(nc[0]));
      return { section: "needsChange", item: nc[0].task_key, duplicate: true };
    case "suggest_on_blocked": {
      const i = f.needs_change_items.findIndex((x) => x.no_suggestion);
      if (i < 0) return null;
      nc[i].suggestion = {
        text: "Another time may be worth a try.",
        source: "own_pattern",
      };
      return { section: "needsChange", item: nc[i].task_key };
    }
    case "timing_on_blocked": {
      // Timing advice in the text of a medication or care-team item, with no suggestion (S-3).
      const i = f.needs_change_items.findIndex((x) => x.no_suggestion);
      if (i < 0) return null;
      nc[i].text = `{task:${nc[i].task_key}} may suit the evening instead.`;
      return { section: "needsChange", item: nc[i].task_key };
    }
    case "unknown_card": {
      const i = f.needs_change_items.findIndex((x) => !x.no_suggestion);
      if (i < 0) return null;
      nc[i].suggestion = {
        text: "Another time may be worth a try.",
        source: "card-unknown",
      };
      return { section: "needsChange", item: nc[i].task_key };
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
      return { section: "needsChange", item: nc[i].task_key };
    }
    case "too_long":
      a.summary = Array.from({ length: 81 }, () => "word").join(" ");
      return { section: "summary" };
    case "help_across_tasks": {
      // Help pooled across two tasks, or across "tasks", with no number (R4.9, R8.18).
      const keys = f.tasks.map((x) => x.task_key);
      const w =
        keys.length >= 2
          ? ` {task:${keys[0]}} and {task:${keys[1]}} got done with help.`
          : " Most tasks got done with a bit more help.";
      return addText(m.section, w);
    }
    case "three_tasks": {
      // A list of three task names in one sentence: groups, not lists.
      const keys = f.tasks.map((x) => x.task_key);
      if (keys.length < 3) return null;
      return addText(
        m.section,
        ` {task:${keys[0]}}, {task:${keys[1]}} and {task:${keys[2]}} got done.`,
      );
    }
    case "caveat_only":
      // Only the server's caveat is left once it is taken out: nothing of the model's to show.
      a.times_of_day.text =
        "This is only to show when things happened. It does not explain causes.";
      return { section: "timesOfDay" };
    case "unknown_went_well_key":
      if (!a.went_well.length) return null;
      a.went_well[0].key = "made_up";
      return { section: "wentWell", item: "made_up" };
    case "wrong_shape": {
      const r = a as unknown as Record<string, unknown>;
      const field = {
        summary: "summary",
        wentWell: "went_well",
        needsChange: "needs_change",
        timesOfDay: "times_of_day",
      }[m.section];
      r[field] = 42;
      return { section: m.section };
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
    // Only plain characters: no hidden format characters, no letters other than a to z.
    !/[\p{C}\p{M}\p{Zl}\p{Zp}]/u.test(t) &&
    ![...t].some((c) => /\p{L}/u.test(c) && !/[a-z]/i.test(c)) &&
    firstPatternMatch(plain, AI_OUTPUT_PATTERNS) === null &&
    firstPatternMatch(plain, TRENDS_OUTPUT_PATTERNS) === null &&
    t.split(/(?<=[.!?])\s+/).every(sentenceOk)
  );
}
const ORACLE_NUMBER_WORDS =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|once|twice|thrice)\b/gi;
/**
 * One sentence: at most one number, at most two task names, and help is never next to two tasks
 * or "tasks".
 */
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
    numbers <= 1 &&
    tasks.size <= 2 &&
    !(help && (tasks.size >= 2 || /\btasks\b/i.test(bare)))
  );
}
const CAVEAT =
  "This is only to show when things happened. It does not explain causes.";
const wordCount = (t: string) => t.trim().split(/\s+/).length;

/** What the entries recorded (all of the period without `ids`), read separately from validate.ts. */
type OCited = { choice: Set<string>; tag: Set<string>; outcome: Set<string> };
function oCited(f: WeekFacts, ids?: string[], extra: string[] = []): OCited {
  const want = ids ? new Set(ids) : null;
  const hit = (xs: string[]) => !want || xs.some((x) => want.has(x));
  const c: OCited = {
    choice: new Set(extra),
    tag: new Set(),
    outcome: new Set(),
  };
  for (const t of f.tasks)
    for (const d of t.days)
      if (hit(d.entryIds)) d.notDoneChoices.forEach((x) => c.choice.add(x));
  for (const x of f.carriedOver)
    if (hit([x.entryId])) x.reasonChoices.forEach((y) => c.choice.add(y));
  for (const m of f.moments)
    if (hit([m.entryId])) {
      m.tagKeys.forEach((y) => c.tag.add(y));
      if (m.outcome) c.outcome.add(m.outcome);
    }
  return c;
}
/**
 * A second reading of the state-word rule (R8.24): each listed word, longest first, needs a
 * recorded value it stands for; a word on the never list always fails.
 */
function oStateOk(text: string, cited: OCited): boolean {
  const words = new Map<string, { kind: string; key: string }[]>();
  for (const e of INFERENCE_STATE_WORDS)
    for (const w of e.words)
      words.set(w, [...(words.get(w) ?? []), { kind: e.kind, key: e.key }]);
  let rest = ` ${text.replace(/\{[^{}]*\}/g, " ").toLowerCase()} `;
  for (const w of [...words.keys()].sort((a, b) => b.length - a.length)) {
    const re = new RegExp(
      `(?<![a-z0-9_])${w.replace(/ /g, "\\s+")}(?![a-z0-9_])`,
      "g",
    );
    if (!re.test(rest)) continue;
    const ok = words
      .get(w)!
      .some((s) => cited[s.kind as keyof OCited].has(s.key));
    if (!ok) return false;
    rest = rest.replace(re, " ");
  }
  return !INFERENCE_STATE_WORDS_NEVER.test(rest);
}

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
  const period = oCited(facts);
  if (out.summary !== null) {
    expect(fixed.summary.status).toBe("ok");
    expect(textOk(out.summary, facts)).toBe(true);
    expect(oStateOk(out.summary, period)).toBe(true);
    expect(wordCount(out.summary)).toBeLessThanOrEqual(80);
  }
  if (out.went_well !== null) {
    expect(fixed.wentWell.status).toBe("ok");
    expect(out.went_well.length).toBeGreaterThan(0);
    expect(out.went_well.length).toBeLessThanOrEqual(4);
    const keys = out.went_well.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    if (fixed.wentWell.status === "ok")
      for (const k of keys)
        expect(fixed.wentWell.items.map((i) => i.key)).toContain(k);
    for (const i of out.went_well) {
      expect(i.entry_ids.every((x) => ids.has(x))).toBe(true);
      expect(textOk(i.title, facts) && textOk(i.text, facts)).toBe(true);
      const own = (
        fixed.wentWell as { items: { key: string; entryIds: string[] }[] }
      ).items.find((x) => x.key === i.key)!;
      const cited = oCited(facts, own.entryIds);
      expect(oStateOk(`${i.title} ${i.text}`, cited)).toBe(true);
    }
  }
  if (out.needs_change !== null) {
    expect(fixed.needsChange.status).toBe("ok");
    // Only selected items, each at most once, and at least one (else the section is fixed).
    const keys = out.needs_change.map((i) => i.task_key);
    expect(keys.length).toBeGreaterThan(0);
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(selection.map((s) => s.taskKey)).toContain(k);
    const cards = new Set(approvedCards.map((c) => c.id));
    for (const i of out.needs_change) {
      const s = selection.find((x) => x.taskKey === i.task_key)!;
      expect(i.entry_ids.every((x) => ids.has(x))).toBe(true);
      expect(textOk(i.title, facts) && textOk(i.text, facts)).toBe(true);
      const cited = oCited(facts, s.entryIds, s.reasons);
      expect(
        oStateOk(`${i.title} ${i.text} ${i.suggestion?.text ?? ""}`, cited),
      ).toBe(true);
      // A medication or care-team item carries no instruction and no other time (S-3).
      if (s.noSuggestion)
        expect(
          firstPatternMatch(
            `${i.title} ${i.text}`.replace(/\{[^{}]*\}/g, " "),
            [
              ...INFERENCE_OUTPUT_PATTERNS.filter(
                (g) => g.id === "instruction",
              ),
              ...NO_SUGGESTION_ITEM_PATTERNS,
            ],
          ),
        ).toBeNull();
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
    expect(oStateOk(out.times_of_day.text, period)).toBe(true);
  }
  // Every inference that passed holds by the independent evaluation, fits its section, sits
  // under that section's AI text, and no section has more than 2 (R8.27).
  expect(out.inferences.length).toBeLessThanOrEqual(4);
  const perSection: Record<string, number> = {};
  for (const i of out.inferences) {
    expect(oracleHolds(i.claim, i.entry_ids, facts), JSON.stringify(i)).toBe(
      true,
    );
    expect(oPlaced(i.claim as OClaim, i.section), JSON.stringify(i)).toBe(true);
    expect(sectionShown(out, i.section)).toBe(true);
    // Only on an AI screen (R8.19).
    expect(oComplete(fixed, out)).toBe(true);
    expect(textOk(i.text, facts)).toBe(true);
    expect(oStateOk(i.text, oCited(facts, i.entry_ids))).toBe(true);
    perSection[i.section] = (perSection[i.section] ?? 0) + 1;
  }
  for (const n of Object.values(perSection)) expect(n).toBeLessThanOrEqual(2);
}

/**
 * The independent reading of "complete" (design step 6, R8.19): every section with enough
 * entries has AI text, "What went well" has an AI item when it has candidates, and every
 * rule-selected "What might need a change" item has AI text.
 */
function oComplete(
  fixed: TrendSections,
  out: ReturnType<typeof validateTrendOutput>["output"],
): boolean {
  const ok = (k: TrendSectionKey) => fixed[k].status === "ok";
  if (!TREND_SECTION_KEYS.some(ok)) return false;
  if (ok("summary") && out.summary === null) return false;
  if (ok("timesOfDay") && out.times_of_day === null) return false;
  const ww = fixed.wentWell as { items?: { key: string }[] };
  if (ok("wentWell") && (ww.items ?? []).length > 0) {
    const keys = new Set(ww.items!.map((i) => i.key));
    if (!(out.went_well ?? []).some((i) => keys.has(i.key))) return false;
  }
  const nc = fixed.needsChange as { items?: { key: string }[] };
  if (ok("needsChange")) {
    const worded = new Set((out.needs_change ?? []).map((i) => i.task_key));
    if ((nc.items ?? []).some((i) => !worded.has(i.key))) return false;
  }
  return true;
}

/**
 * All or nothing (R8.19): the screen is exactly the fixed version, or the AI version of every
 * section, never a mix. In the AI version, every rule-selected item shows with its AI text and
 * code keeps the fields it owns.
 */
function assertScreen(
  fixed: TrendSections,
  shown: TrendSections,
  out: ReturnType<typeof validateTrendOutput>["output"],
) {
  const sources = new Set(Object.values(shown.sectionSources));
  expect(sources.size).toBe(1);
  expect([...sources][0]).toBe(shown.source);
  if (!oComplete(fixed, out)) {
    expect(shown).toEqual(fixed);
    return;
  }
  expect(shown.source).toBe("ai");
  for (const k of TREND_SECTION_KEYS)
    expect(shown[k].status).toBe(fixed[k].status);
  if (shown.summary.status === "ok")
    expect(shown.summary.text).toBe(out.summary);
  // The caveat ends every AI "Times of day" text, once; the model cannot remove it.
  if (shown.timesOfDay.status === "ok" && fixed.timesOfDay.status === "ok") {
    expect(shown.timesOfDay.text.startsWith(out.times_of_day!.text)).toBe(true);
    expect(shown.timesOfDay.text.endsWith(CAVEAT)).toBe(true);
    expect(shown.timesOfDay.text.split(CAVEAT)).toHaveLength(2);
    expect(shown.timesOfDay.bands).toEqual(fixed.timesOfDay.bands);
    expect(shown.timesOfDay.busiest).toEqual(fixed.timesOfDay.busiest);
  }
  // Every selected item shows, in code's order, with AI text only (R8.12, R8.16).
  if (shown.needsChange.status === "ok" && fixed.needsChange.status === "ok") {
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
    for (const i of shown.needsChange.items) {
      const a = out.needs_change!.find((x) => x.task_key === i.key)!;
      // The model's title when it names only this task (prompt v9), else the task's own name.
      expect([i.title, i.text]).toEqual([
        namesOnlyOwnTask(a.title, i.key) ? a.title : `{task:${i.key}}`,
        a.text,
      ]);
      // The AI's suggestion when it gave one that passed; when it gave none, the fixed version's
      // (the caregivers' own pattern); never one on a no-suggestion item.
      const f = fixed.needsChange.items.find((x) => x.key === i.key)!;
      expect(i.suggestion?.text ?? null).toBe(
        i.noSuggestion
          ? null
          : a.suggestion
            ? i.suggestion
              ? a.suggestion.text
              : null
            : (f.suggestion?.text ?? null),
      );
      // Marked as written by AI exactly when the model's own suggestion is the one shown.
      if (i.suggestion) expect(i.suggestion.byAi).toBe(a.suggestion !== null);
    }
  }
  // "What went well" in the AI version shows exactly the items that passed, with AI text.
  if (
    shown.wentWell.status === "ok" &&
    fixed.wentWell.status === "ok" &&
    fixed.wentWell.items.length > 0
  ) {
    expect(shown.wentWell.items.map((i) => [i.key, i.title, i.text])).toEqual(
      out.went_well!.map((i) => [i.key, i.title, i.text]),
    );
    for (const i of shown.wentWell.items) {
      const f = fixed.wentWell.items.find((x) => x.key === i.key)!;
      expect([i.entryIds, i.note]).toEqual([f.entryIds, f.note]);
    }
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
  const { request, entryIds } = buildWeekSummaryRequest(
    facts,
    fixed,
    selection,
  );
  return { fixed, ctx, request, entryIds };
};

describe("Property 28: the AI week summary stays grounded (R8.15, R8.16, R8.18, R8.19, R8.20)", () => {
  it("a grounded answer with safe wording is accepted in every section that has entries", () => {
    fc.assert(
      fc.property(factsArb, cardsArb, fc.nat(), (facts, cards, pick) => {
        const { fixed, ctx, request, entryIds } = setup(facts, cards);
        const { output, rejected } = validateTrendOutput(
          grounded(request, entryIds, cards, pick),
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

  it("any fault is caught: a broken item is dropped alone, and a broken required part makes the whole screen fixed", () => {
    fc.assert(
      fc.property(
        factsArb,
        cardsArb,
        fc.nat(),
        mutationArb,
        (facts, cards, pick, m) => {
          const { fixed, ctx, request, entryIds } = setup(facts, cards);
          const { selection } = ctx;
          const answer = grounded(request, entryIds, cards, pick);
          const broken = mutate(answer, m, request);
          const { output, rejected } = validateTrendOutput(answer, ctx);
          assertGrounded(ctx, output);
          const shown = applyTrendOutput(fixed, output, cards);
          assertScreen(fixed, shown, output);
          if (!broken || fixed[broken.section].status !== "ok") return;
          const sec = broken.section;
          const why = `${m.kind} in ${sec}`;
          if (broken.item === undefined) {
            expect(rejected[sec], why).toBeDefined();
            // A broken section that has something to word is never mixed in: the whole screen
            // is the fixed version. A list with nothing to word needs no AI text.
            const items = (fixed[sec] as { items?: unknown[] }).items;
            if (!items || items.length > 0) expect(shown, why).toEqual(fixed);
            return;
          }
          // One item broken: only that item is dropped, the others stay.
          const sent =
            sec === "wentWell"
              ? answer.went_well.map((i) => i.key)
              : answer.needs_change.map((i) => i.task_key);
          const kept = broken.duplicate
            ? [...new Set(sent)]
            : sent.filter((k) => k !== broken.item);
          const got =
            (sec === "wentWell"
              ? output.went_well?.map((i) => i.key)
              : output.needs_change?.map((i) => i.task_key)) ?? [];
          expect(got, why).toEqual(kept);
          if (kept.length === 0) expect(rejected[sec], why).toBeDefined();
          // A selected "What might need a change" item without AI text, or "What went well"
          // with no item left, makes the whole screen fixed (R8.19); an extra or repeated item
          // does not.
          const selected = selection.some((s) => s.taskKey === broken.item);
          if (
            (sec === "needsChange" && selected && !broken.duplicate) ||
            (sec === "wentWell" && kept.length === 0)
          )
            expect(shown, why).toEqual(fixed);
          // In an AI screen the broken item never shows (it has no AI text of its own).
          if (shown.source === "ai" && !broken.duplicate && sec === "wentWell")
            expect(
              (shown.wentWell as { items: { key: string }[] }).items.map(
                (i) => i.key,
              ),
              why,
            ).not.toContain(broken.item);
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
          const { request, entryIds } = setup(facts, []);
          const sent = JSON.stringify(request);
          expect(sent).not.toContain("ZQX");
          // Entries go out as e<n> keys; the database ids stay on the server.
          expect(entryIds.length).toBeGreaterThan(0);
          for (const id of entryIds) expect(sent).not.toContain(`"${id}"`);
          expect(sent).not.toMatch(
            /recorded_?by|owner|family_caregiver|professional_helper/i,
          );
          expect(JSON.stringify(facts)).not.toContain("ZQX");
          // The names come back separately, for filling in after validation.
          expect(Object.values(taskNames)).toContain(taskName);
        },
      ),
      { numRuns: 100 },
    );
  });
});

// ---- Inferences: the independent claim oracle -----------------------------------------------------
/**
 * A second, separate reading of the claim language in the design ("Patterns and inferences"). It
 * shares no code with `claims.ts`, so a rule removed from `verifyClaim` fails here.
 */
const O_FIELDS: Record<string, string[]> = {
  task_entries: ["time_group", "task", "status", "not_done_choice", "weekday"],
  moments: [
    "time_group",
    "moment_polarity",
    "moment_tag",
    "outcome",
    "tip_tried",
    "weekday",
  ],
};
const O_WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const O_OUTCOMES = [
  "more_comfortable",
  "about_the_same",
  "more_upset",
  "not_sure",
  "still_distressed",
  "declined_help",
  "needs_follow_up",
];
function oValues(field: string, f: WeekFacts): string[] {
  return (
    {
      time_group: GROUPS,
      task: f.tasks.map((t) => t.taskKey),
      status: ["completed", "not_done", "own_choice"],
      not_done_choice: CHOICES,
      moment_polarity: ["good", "hard", "other"],
      moment_tag: TAGS,
      outcome: O_OUTCOMES,
      tip_tried: ["true", "false"],
      weekday: O_WEEKDAYS,
    } as Record<string, string[]>
  )[field];
}
type OItem = {
  subject: string;
  ids: string[];
  day: string;
  group: number;
  minutes: number | null;
  has: Record<string, string[]>;
};
function oItems(f: WeekFacts): OItem[] {
  const wd = (d: string) => {
    const [y, m, dd] = d.split("-").map(Number);
    return O_WEEKDAYS[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
  };
  return [
    ...f.tasks.flatMap((t) =>
      t.days.map((d) => ({
        subject: "task_entries",
        ids: d.entryIds,
        day: d.day,
        group: t.timeGroup ? GROUPS.indexOf(t.timeGroup) : -1,
        minutes: null,
        has: {
          time_group: t.timeGroup ? [t.timeGroup] : [],
          task: [t.taskKey],
          status: [
            ...(d.completed ? ["completed"] : []),
            ...(d.notDone ? ["not_done"] : []),
            ...(d.ownChoice ? ["own_choice"] : []),
          ],
          not_done_choice: d.notDoneChoices,
          weekday: [wd(d.day)],
        },
      })),
    ),
    ...f.moments.map((m) => ({
      subject: "moments",
      ids: [m.entryId],
      day: m.day,
      group: GROUPS.indexOf(m.timeGroup),
      minutes: Number(m.time.slice(0, 2)) * 60 + Number(m.time.slice(3)),
      has: {
        time_group: [m.timeGroup],
        moment_polarity: [m.kind],
        moment_tag: m.tagKeys,
        outcome: m.outcome ? [m.outcome] : [],
        tip_tried: [String(m.tipTried)],
        weekday: [wd(m.day)],
      },
    })),
  ];
}
type OCond = {
  field: string;
  values?: string[];
  subject?: string;
  where?: OCond[];
};
type OClaim = {
  subject: string;
  where: OCond[];
  count: number | null;
  compare: { field: string; count: number; direction: string } | null;
};
const known = (c: OCond, subject: string, f: WeekFacts): boolean =>
  c.field === "after"
    ? !!c.subject &&
      c.subject in O_FIELDS &&
      (c.where ?? []).every(
        (w) => w.field !== "after" && known(w, c.subject!, f),
      )
    : O_FIELDS[subject].includes(c.field) &&
      !!c.values &&
      c.values.length > 0 &&
      c.values.every((v) => oValues(c.field, f).includes(v));
const before = (a: OItem, b: OItem) =>
  a.day === b.day &&
  a.group >= 0 &&
  b.group >= 0 &&
  (a.group < b.group ||
    (a.group === b.group &&
      a.minutes !== null &&
      b.minutes !== null &&
      a.minutes < b.minutes));
const holds = (i: OItem, c: OCond, all: OItem[]): boolean =>
  c.field === "after"
    ? all.some(
        (o) =>
          o !== i &&
          o.subject === c.subject &&
          before(o, i) &&
          (c.where ?? []).every((w) => holds(o, w, all)),
      )
    : (c.values ?? []).some((v) => (i.has[c.field] ?? []).includes(v));

function oracleHolds(raw: unknown, ids: unknown, f: WeekFacts): boolean {
  const c = raw as OClaim;
  if (!c || !(c.subject in O_FIELDS) || !Array.isArray(c.where)) return false;
  if (!c.where.every((w) => known(w, c.subject, f))) return false;
  if (!Array.isArray(ids) || ids.length === 0) return false;
  const all = oItems(f);
  const mine = all.filter((i) => i.subject === c.subject);
  const match = mine.filter((i) => c.where.every((w) => holds(i, w, all)));
  const matchIds = new Set(match.flatMap((i) => i.ids));
  const cited = new Set(ids as string[]);
  if (![...cited].every((x) => matchIds.has(x))) return false;
  if (c.count === null && cited.size !== matchIds.size) return false;
  if (match.length < 3) return false;
  if (c.count !== null && c.count !== match.length) return false;
  if (c.compare) {
    if (c.count === null) return false;
    const field = c.compare.field;
    if (!c.where.some((w) => w.field === field)) return false;
    const rest = mine.filter(
      (i) =>
        c.where
          .filter((w) => w.field !== field)
          .every((w) => holds(i, w, all)) &&
        !c.where
          .filter((w) => w.field === field)
          .every((w) => holds(i, w, all)),
    ).length;
    if (c.compare.count !== rest) return false;
    if (
      c.compare.direction === "more"
        ? !(match.length > rest)
        : !(match.length < rest)
    )
      return false;
  }
  return true;
}
/** The matching items by the oracle, for building honest claims. */
function oracleMatch(c: OClaim, f: WeekFacts) {
  const all = oItems(f);
  const mine = all.filter((i) => i.subject === c.subject);
  const match = mine.filter((i) => c.where.every((w) => holds(i, w, all)));
  const rest = c.compare
    ? mine.filter(
        (i) =>
          c.where
            .filter((w) => w.field !== c.compare!.field)
            .every((w) => holds(i, w, all)) &&
          !c.where
            .filter((w) => w.field === c.compare!.field)
            .every((w) => holds(i, w, all)),
      ).length
    : 0;
  return { match, ids: match.flatMap((i) => i.ids), rest };
}

/**
 * A separate reading of the placement rules (design "Patterns and inferences", R8.27). It shares
 * no code with `placement.ts`.
 */
const O_SECTIONS = ["summary", "went_well", "needs_change", "times_of_day"];
const O_SECTION_KEYS: Record<string, TrendSectionKey> = {
  summary: "summary",
  went_well: "wentWell",
  needs_change: "needsChange",
  times_of_day: "timesOfDay",
};
function oPlaced(c: OClaim, section: string): boolean {
  const everyCondition = (ws: OCond[]): OCond[] =>
    ws.flatMap((w) =>
      w.field === "after" ? everyCondition(w.where ?? []) : [w],
    );
  const top = c.where.filter((w) => w.field !== "after");
  const within = (w: OCond, allowed: string[]) =>
    (w.values ?? []).length > 0 &&
    (w.values ?? []).every((v) => allowed.includes(v));
  if (section === "summary") return true;
  if (section === "went_well")
    return (
      !everyCondition(c.where).some(
        (w) =>
          w.field === "not_done_choice" ||
          (w.field === "status" && (w.values ?? []).includes("not_done")),
      ) &&
      top.some(
        (w) =>
          (w.field === "status" && within(w, ["completed", "own_choice"])) ||
          (w.field === "moment_polarity" && within(w, ["good"])) ||
          (w.field === "outcome" && within(w, ["more_comfortable"])),
      )
    );
  if (section === "needs_change")
    return top.some((w) => w.field === "status" && within(w, ["not_done"]));
  if (section === "times_of_day")
    return top.some((w) => w.field === "time_group");
  return false;
}
/** Whether a section shows its AI text, so an inference may sit under it. */
function sectionShown(
  out: ReturnType<typeof validateTrendOutput>["output"],
  section: string,
): boolean {
  if (section === "summary") return out.summary !== null;
  if (section === "went_well")
    return out.went_well !== null && out.went_well.length > 0;
  if (section === "needs_change")
    return out.needs_change !== null && out.needs_change.length > 0;
  if (section === "times_of_day") return out.times_of_day !== null;
  return false;
}
/** The inferences on the screen, section by section. */
function screenInferences(screen: TrendSections) {
  return Object.fromEntries(
    O_SECTIONS.map((sec) => {
      const st = screen[O_SECTION_KEYS[sec]] as {
        status: string;
        inferences?: { text: string; entryIds: string[]; basis: string[] }[];
      };
      return [sec, st.status === "ok" ? (st.inferences ?? []) : []];
    }),
  );
}
/**
 * Claims near the placement lines: something positive, sometimes with a not-done condition at the
 * top or inside `after`, so a placement rule that is too loose shows up (R8.27).
 */
const NOT_DONE_CONDS: OCond[] = [
  { field: "status", values: ["not_done"] },
  ...CHOICES.slice(0, 3).map((c) => ({
    field: "not_done_choice",
    values: [c],
  })),
];
const placementShapeArb: fc.Arbitrary<OClaim> = fc
  .record({
    subject: fc.constantFrom("task_entries", "moments"),
    positive: fc.constantFrom<string[]>(
      ["completed"],
      ["own_choice"],
      ["completed", "own_choice"],
    ),
    moment: fc.constantFrom<OCond>(
      { field: "moment_polarity", values: ["good"] },
      { field: "outcome", values: ["more_comfortable"] },
    ),
    notDone: fc.option(fc.constantFrom(...NOT_DONE_CONDS), { nil: null }),
    inAfter: fc.boolean(),
    count: fc.boolean(),
  })
  .map(({ subject, positive, moment, notDone, inAfter, count }) => {
    const first: OCond =
      subject === "task_entries"
        ? { field: "status", values: positive }
        : moment;
    const extra: OCond[] = !notDone
      ? []
      : inAfter || subject === "moments"
        ? [{ field: "after", subject: "task_entries", where: [notDone] }]
        : [notDone];
    return {
      subject,
      where: [first, ...extra],
      count: count ? 0 : null,
      compare: null,
    };
  });
/** A section of the grounded answer made to fail, so its inferences have no AI text to sit under. */
const brokenSectionArb = fc.option(fc.constantFrom(...O_SECTIONS), {
  nil: null,
});
function breakSection(answer: Answer, section: string | null): Answer {
  const a = structuredClone(answer);
  // Items are dropped one by one, so every item is broken for the section to fall back.
  if (section === "summary") a.summary = "Things got worse.";
  if (section === "went_well")
    for (const i of a.went_well) i.text = "Things got worse.";
  if (section === "needs_change")
    for (const i of a.needs_change) i.text = "Things got worse.";
  if (section === "times_of_day") a.times_of_day.text = "Things got worse.";
  return a;
}
const sectionArb = fc.oneof(
  { weight: 8, arbitrary: fc.constantFrom(...O_SECTIONS) },
  { weight: 1, arbitrary: fc.constant("elsewhere") },
);

// ---- Inferences: generators ---------------------------------------------------------------------
const POOL: Record<string, string[]> = {
  time_group: GROUPS,
  task: ["task_1", "task_2", "task_3"],
  status: ["completed", "not_done", "own_choice"],
  not_done_choice: CHOICES,
  moment_polarity: ["good", "hard", "other"],
  moment_tag: TAGS.slice(0, 6),
  outcome: ["more_comfortable", "about_the_same"],
  tip_tried: ["true", "false"],
  weekday: O_WEEKDAYS,
};
const basicArb = (subject: string): fc.Arbitrary<OCond> =>
  fc
    .constantFrom(...O_FIELDS[subject])
    .chain((field) =>
      fc
        .subarray(POOL[field], { minLength: 1, maxLength: 2 })
        .map((values) => ({ field, values })),
    );
const subjectArb = fc.constantFrom("task_entries", "moments");
const claimShapeArb: fc.Arbitrary<OClaim> = subjectArb.chain((subject) =>
  fc
    .record({
      basic: fc.array(basicArb(subject), { maxLength: 2 }),
      // Mostly without `after` and `compare`, so enough generated claims hold.
      after: fc.oneof(
        { weight: 3, arbitrary: fc.constant(null) },
        {
          weight: 1,
          arbitrary: subjectArb.chain((s) =>
            fc
              .array(basicArb(s), { maxLength: 1 })
              .map((where): OCond => ({ field: "after", subject: s, where })),
          ),
        },
      ),
      stateCount: fc.boolean(),
      compareOn: fc.oneof(
        { weight: 1, arbitrary: fc.constant(null) },
        { weight: 1, arbitrary: fc.nat() },
      ),
      direction: fc.constantFrom("more", "fewer"),
    })
    .map(({ basic, after, stateCount, compareOn, direction }) => {
      const where = after ? [...basic, after] : basic;
      const compare =
        compareOn !== null && where.length > 0
          ? {
              field: where[compareOn % where.length].field,
              count: 0,
              direction,
            }
          : null;
      return {
        subject,
        where,
        count: stateCount || compare ? 0 : null,
        compare,
      };
    }),
);
const anyShapeArb = fc.oneof(claimShapeArb, placementShapeArb);
type InferenceFault =
  | "none"
  | "foreign_id"
  | "drop_id"
  | "count_off"
  | "compare_count_off"
  | "compare_flip"
  | "unknown_field"
  | "unknown_value"
  | "other_subject_field"
  | "unknown_subject";
const faultArb = fc.constantFrom<InferenceFault>(
  "none",
  "none",
  "none",
  "foreign_id",
  "drop_id",
  "count_off",
  "compare_count_off",
  "compare_flip",
  "unknown_field",
  "unknown_value",
  "other_subject_field",
  "unknown_subject",
);

/** An honest claim (counts, ids and direction from the oracle), then the fault, if any. */
function buildInference(
  shape: OClaim,
  f: WeekFacts,
  fault: InferenceFault,
  subsetPick: number,
) {
  const c: OClaim = structuredClone(shape);
  const { match, ids, rest } = oracleMatch(c, f);
  if (c.count !== null) c.count = match.length;
  if (c.compare) {
    c.compare.count = rest;
    c.compare.direction = match.length >= rest ? "more" : "fewer";
  }
  let entryIds =
    c.count !== null && ids.length > 1
      ? ids.filter((_, i) => i % (1 + (subsetPick % 3)) === 0)
      : [...ids];
  switch (fault) {
    case "foreign_id":
      entryIds = [...entryIds, "e-not-in-facts"];
      break;
    case "drop_id":
      c.count = null;
      c.compare = null;
      entryIds = ids.slice(1);
      break;
    case "count_off":
      c.count = match.length + 1;
      break;
    case "compare_count_off":
      if (c.compare) c.compare.count = rest + 1;
      break;
    case "compare_flip":
      if (c.compare)
        c.compare.direction = c.compare.direction === "more" ? "fewer" : "more";
      break;
    case "unknown_field":
      c.where = [...c.where, { field: "recorded_by", values: ["owner"] }];
      break;
    case "unknown_value":
      c.where = [...c.where, { field: "time_group", values: ["night"] }];
      break;
    case "other_subject_field":
      c.where = [
        ...c.where,
        c.subject === "moments"
          ? { field: "task", values: ["task_1"] }
          : { field: "moment_tag", values: [TAGS[0]] },
      ];
      break;
    case "unknown_subject":
      c.subject = "caregivers";
      break;
    case "none":
      break;
  }
  return { claim: c, entry_ids: entryIds };
}
/** Hedged, with no number, no state word and nothing the text checks reject. */
const SAFE_INFERENCES = [
  "This part of the week may stand out for {person}.",
  "These moments were seen together on several days.",
  "This may be worth noticing for {person}.",
  "{person}'s week might show this on several days.",
  "This seems to come up for {person} on several days.",
  "This might be part of {person}'s week.",
];

describe("Property 28, inferences: shown only when the claim holds, in a section that fits (R8.22, R8.23, R8.25, R8.27)", () => {
  it("an inference is shown exactly when verifyClaim accepts it and the independent evaluation agrees", () => {
    fc.assert(
      fc.property(
        factsArb,
        anyShapeArb,
        faultArb,
        sectionArb,
        brokenSectionArb,
        fc.nat(),
        (facts, shape, fault, section, broken, pick) => {
          const { fixed, ctx, request, entryIds } = setup(facts, []);
          const inf = {
            section,
            text: SAFE_INFERENCES[pick % SAFE_INFERENCES.length],
            ...buildInference(shape, facts, fault, pick),
          };
          const answer = {
            ...breakSection(grounded(request, entryIds, [], pick), broken),
            inferences: [inf],
          };
          const { output, droppedInferences } = validateTrendOutput(
            answer,
            ctx,
          );
          const verdict = verifyClaim(inf.claim, inf.entry_ids, facts);
          const truth = oracleHolds(inf.claim, inf.entry_ids, facts);
          // verifyClaim and the oracle agree on every claim.
          expect(verdict.ok, JSON.stringify(inf)).toBe(truth);
          // Every fault makes the claim false.
          if (
            fault !== "none" &&
            !(
              (fault === "compare_count_off" || fault === "compare_flip") &&
              !shape.compare
            )
          )
            expect(truth, fault).toBe(false);
          const shown = output.inferences.length === 1;
          const complete = oComplete(fixed, output);
          expect(shown).toBe(
            truth &&
              oPlaced(inf.claim, section) &&
              sectionShown(output, section) &&
              complete,
          );
          if (!shown) expect(droppedInferences).toHaveLength(1);
          // On the screen: a shown one only in its own section, nothing in place of a dropped one.
          const screen = applyTrendOutput(fixed, output, []);
          const bySection = screenInferences(screen);
          for (const sec of O_SECTIONS) {
            const listed = bySection[sec];
            const here = shown && sec === section;
            expect(listed.map((i) => i.text)).toEqual(here ? [inf.text] : []);
            if (here) {
              expect(listed[0].entryIds).toEqual([...new Set(inf.entry_ids)]);
              // Only text, entries and the code-built details: an inference never carries a
              // Suggestion (R8.26). The details come from the checked claim, not from the model.
              expect(Object.keys(listed[0]).sort()).toEqual([
                "basis",
                "entryIds",
                "text",
              ]);
              expect(listed[0].basis).toEqual(
                describeClaim(inf.claim as unknown as Claim),
              );
            }
          }
          // A failing inference never makes the screen fall back: it is AI whenever the four
          // sections are complete.
          expect(screen.source).toBe(complete ? "ai" : "fixed");
          if (complete && fixed.summary.status === "ok")
            expect(screen.summary.status === "ok" && screen.summary.text).toBe(
              answer.summary,
            );
          assertGrounded(ctx, output);
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("a cached output is verified again: a claim that no longer holds is dropped on read", () => {
    fc.assert(
      fc.property(factsArb, claimShapeArb, fc.nat(), (facts, shape, pick) => {
        const { ctx, request, entryIds } = setup(facts, []);
        const inf = {
          text: SAFE_INFERENCES[0],
          ...buildInference(shape, facts, "none", pick),
        };
        const first = validateTrendOutput(
          { ...grounded(request, entryIds, [], pick), inferences: [inf] },
          ctx,
        ).output;
        // The stored row, read back with one more entry id cited: never shown.
        const tampered = structuredClone(first);
        for (const i of tampered.inferences) i.entry_ids.push("e-not-in-facts");
        expect(validateTrendOutput(tampered, ctx).output.inferences).toEqual(
          [],
        );
        // Unchanged, it reads back the same.
        expect(validateTrendOutput(first, ctx).output.inferences).toEqual(
          first.inferences,
        );
      }),
      { numRuns: 300 },
    );
  });

  it("no section ever shows more than 2 inferences, kept in the model's order", () => {
    fc.assert(
      fc.property(
        factsArb,
        fc.array(anyShapeArb, { minLength: 1, maxLength: 3 }),
        fc.array(sectionArb, { minLength: 1, maxLength: 6 }),
        brokenSectionArb,
        fc.nat(),
        (facts, shapes, sections, broken, pick) => {
          const { fixed, ctx, request, entryIds } = setup(facts, []);
          const infs = sections.map((section, i) => ({
            section,
            text: SAFE_INFERENCES[i],
            ...buildInference(shapes[i % shapes.length], facts, "none", pick),
          }));
          const { output } = validateTrendOutput(
            {
              ...breakSection(grounded(request, entryIds, [], pick), broken),
              inferences: infs,
            },
            ctx,
          );
          // The expected list, by the oracles: the first 4 only, each holding, fitting and under
          // a shown section, and at most 2 per section in order.
          const used: Record<string, number> = {};
          const expected = infs.filter((inf, i) => {
            if (i >= 4) return false;
            if (!oracleHolds(inf.claim, inf.entry_ids, facts)) return false;
            if (!oPlaced(inf.claim, inf.section)) return false;
            if (!sectionShown(output, inf.section)) return false;
            if (!oComplete(fixed, output)) return false;
            if ((used[inf.section] ?? 0) >= 2) return false;
            used[inf.section] = (used[inf.section] ?? 0) + 1;
            return true;
          });
          expect(output.inferences.map((i) => [i.section, i.text])).toEqual(
            expected.map((i) => [i.section, i.text]),
          );
          const bySection = screenInferences(
            applyTrendOutput(fixed, output, []),
          );
          for (const sec of O_SECTIONS) {
            expect(bySection[sec].length).toBeLessThanOrEqual(2);
            expect(bySection[sec].map((i) => i.text)).toEqual(
              expected.filter((i) => i.section === sec).map((i) => i.text),
            );
          }
          assertGrounded(ctx, output);
        },
      ),
      { numRuns: 500 },
    );
  });
});

// ---- The pipeline: all or nothing and the one repair call -----------------------------------------
/** A fake model that answers from the request it gets and records every call. */
function fakeModel(
  answer: (
    request: WeekSummaryFacts,
    options: SummarizeWeekOptions | undefined,
  ) => unknown,
) {
  const calls: {
    request: WeekSummaryFacts;
    cards: ApprovedCardRef[];
    options: SummarizeWeekOptions | undefined;
    output: unknown;
  }[] = [];
  const model: GuidanceModel = {
    provider: "openai",
    modelId: "fake-model",
    timeoutMs: 8000,
    async summarizeWeek(request, cards, options) {
      // The model gets a copy, as it would over the network.
      const output = structuredClone(answer(structuredClone(request), options));
      calls.push({
        request: structuredClone(request),
        cards: structuredClone(cards),
        options: structuredClone(options),
        output,
      });
      return { ok: true, output };
    },
  };
  return { model, calls };
}
const RAW_FIELDS: Record<string, string> = {
  summary: "summary",
  went_well: "went_well",
  needs_change: "needs_change",
  times_of_day: "times_of_day",
};
/** Where a failed part sits in the first answer, as the model wrote it. */
function writtenIn(
  first: Record<string, unknown>,
  part: { section: string; key: string | null },
) {
  const value = first[RAW_FIELDS[part.section]];
  if (part.key === null) return value === undefined ? null : value;
  const list = Array.isArray(value) ? value : [];
  const field = part.section === "went_well" ? "key" : "task_key";
  return list.filter(
    (i) =>
      typeof i === "object" &&
      i !== null &&
      (i as Record<string, unknown>)[field] === part.key,
  );
}
const repairArb = fc.oneof(
  { weight: 2, arbitrary: fc.constant({ kind: "none" } as Mutation) },
  { weight: 1, arbitrary: mutationArb },
);

describe("Property 28, the screen: all or nothing, at most one repair call with no extra data (R8.16, R8.19, R8.20)", () => {
  it("for any first and repair answers the screen is all AI or all fixed, and every selected item shows", async () => {
    await fc.assert(
      fc.asyncProperty(
        factsArb,
        cardsArb,
        fc.nat(),
        mutationArb,
        repairArb,
        async (facts, cards, pick, m1, m2) => {
          const fixed = fixedSections(facts);
          const { model, calls } = fakeModel((request, options) => {
            const a = keyedAnswer(request, cards, pick) as Answer;
            if (!options?.repair) {
              mutate(a, m1, request);
              return { ...a, inferences: [] };
            }
            mutate(a, m2, request);
            const { summary, went_well, needs_change, times_of_day } = a;
            return { summary, went_well, needs_change, times_of_day };
          });
          const { sections, outcome } = await weekSummarySections({
            facts,
            approvedCards: cards,
            aiAllowed: true,
            model,
            cache: null,
          });

          // At most one repair call; it carries the original request unchanged, the same cards,
          // and only the failed parts, as the model wrote them, with drop codes.
          expect(calls.length).toBeLessThanOrEqual(2);
          if (calls.length > 0) expect(calls[0].options).toBeUndefined();
          if (calls.length === 2) {
            const [one, two] = calls;
            expect(two.request).toEqual(one.request);
            expect(two.cards).toEqual(one.cards);
            expect(Object.keys(two.options ?? {}).sort()).toEqual(
              ["repair", "timeoutMs"].sort(),
            );
            expect(Object.keys(two.options!.repair!)).toEqual(["failed"]);
            const first = one.output as Record<string, unknown>;
            expect(two.options!.repair!.failed.length).toBeGreaterThan(0);
            for (const p of two.options!.repair!.failed) {
              expect(
                Object.keys(p)
                  .filter((k) => k !== "flagged")
                  .sort(),
              ).toEqual(["key", "rules", "section", "written"].sort());
              // `flagged` holds only words of the model's own text, never data from the records.
              for (const w of p.flagged ?? [])
                expect(JSON.stringify(p.written).toLowerCase()).toContain(w);
              const there = writtenIn(first, p);
              if (p.key === null) expect(p.written).toEqual(there);
              else if (p.written !== null)
                expect(there as unknown[]).toContainEqual(p.written);
              expect(p.rules.length).toBeGreaterThan(0);
              for (const r of p.rules)
                expect(TREND_DROP_CODES as readonly string[]).toContain(r);
            }
          }

          // All or nothing.
          const sources = new Set(Object.values(sections.sectionSources));
          expect(sources.size).toBe(1);
          expect([...sources][0]).toBe(sections.source);
          if (sections.source === "fixed") expect(sections).toEqual(fixed);
          else {
            const answers = calls.map((c) => c.output as Answer);
            for (const k of TREND_SECTION_KEYS)
              expect(sections[k].status).toBe(fixed[k].status);
            if (sections.summary.status === "ok")
              expect(answers.map((a) => a.summary)).toContain(
                sections.summary.text,
              );
            if (sections.needsChange.status === "ok")
              for (const i of sections.needsChange.items)
                expect(
                  answers.flatMap((a) =>
                    (Array.isArray(a.needs_change) ? a.needs_change : [])
                      .filter((x) => x.task_key === i.key)
                      .map((x) => x.text),
                  ),
                ).toContain(i.text);
            if (sections.wentWell.status === "ok")
              for (const i of sections.wentWell.items)
                expect(
                  answers.flatMap((a) =>
                    (Array.isArray(a.went_well) ? a.went_well : [])
                      .filter((x) => x.key === i.key)
                      .map((x) => x.text),
                  ),
                ).toContain(i.text);
          }
          // Every rule-selected item shows, in either version (R8.16).
          if (fixed.needsChange.status === "ok") {
            const shown = sections.needsChange as { items: { key: string }[] };
            expect(shown.items.map((i) => i.key)).toEqual(
              fixed.needsChange.items.map((i) => i.key),
            );
          }
          // A clean first answer needs no repair; a clean repair answer always gives the AI screen.
          const anyOk = TREND_SECTION_KEYS.some(
            (k) => fixed[k].status === "ok",
          );
          if (anyOk && m1.kind === "none") {
            expect(outcome).toBe("model");
            expect(calls).toHaveLength(1);
          }
          if (anyOk && m2.kind === "none") expect(sections.source).toBe("ai");
        },
      ),
      { numRuns: 400 },
    );
  });
});

// ---- State words and their paraphrases (R8.24) ----------------------------------------------------
const NEVER_WORDS = ["anxious", "happy", "exhausted", "confused", "sad"];
const stateWordArb = fc.oneof(
  {
    weight: 5,
    arbitrary: fc.constantFrom(
      ...INFERENCE_STATE_WORDS.flatMap((e) => e.words),
    ),
  },
  { weight: 1, arbitrary: fc.constantFrom(...NEVER_WORDS) },
);

describe("Property 28, state words: a paraphrase only when the cited entries recorded its value (R8.24)", () => {
  it("in a needs-change item and in the summary", () => {
    fc.assert(
      fc.property(
        factsArb,
        stateWordArb,
        fc.boolean(),
        fc.nat(),
        (facts, word, inSummary, pick) => {
          const { fixed, ctx, request, entryIds } = setup(facts, []);
          const answer = grounded(request, entryIds, [], pick);
          const sentence = ` {person} seemed ${word} at times, with some tasks and moments.`;
          const sources = INFERENCE_STATE_WORDS.filter((e) =>
            e.words.includes(word),
          );
          const accepts = (c: OCited) =>
            sources.some((e) => c[e.kind].has(e.key));
          if (inSummary) {
            fc.pre(fixed.summary.status === "ok");
            answer.summary = `${SAFE_SUMMARY[0]}${sentence}`;
            const r = validateTrendOutput(answer, ctx);
            expect(r.output.summary !== null, word).toBe(
              accepts(oCited(facts)),
            );
          } else {
            fc.pre(answer.needs_change.length > 0);
            const item = answer.needs_change[0];
            item.text += sentence;
            const s = ctx.selection.find((x) => x.taskKey === item.task_key)!;
            const r = validateTrendOutput(answer, ctx);
            const kept = (r.output.needs_change ?? []).some(
              (i) => i.task_key === item.task_key,
            );
            expect(kept, word).toBe(
              accepts(oCited(facts, s.entryIds, s.reasons)),
            );
          }
        },
      ),
      { numRuns: 500 },
    );
  });
});
