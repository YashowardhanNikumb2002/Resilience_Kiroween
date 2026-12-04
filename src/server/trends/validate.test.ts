/**
 * Task 5.3, 2026-12-02 (after the live test): AI text must say what the week was like in plain
 * words, not read the form back. A rejected text drops its item. The screen shows the AI text
 * only when every section passed, else the fixed sentences in all four (R8.19, all or nothing).
 */
import { describe, expect, it } from "vitest";
import { PROGRESS_LABELS } from "@/content/progress-labels";
import { trendDrops } from "./drops";
import type { TaskDayFact, WeekFacts } from "./facts";
import { fixedSections, type TrendSections } from "./sections";
import { selectNeedsChange } from "./select";
import {
  applyTrendOutput,
  checkAiText,
  validateTrendOutput,
  withCaveat,
  withoutCaveat,
  type ValidTrendOutput,
  namesOnlyOwnTask,
} from "./validate";

const ctx = {
  taskKeys: new Set(["task_1", "task_2", "task_3"]),
  numbers: new Set([0, 1, 2, 3, 5, 7]),
};
const check = (text: string) => checkAiText(text, { maxWords: 80 }, ctx);
const CAVEAT = PROGRESS_LABELS.sentences.timesOfDayCaveat;

describe("AI text in plain words (R8.18, terminology)", () => {
  it("accepts the target tone", () => {
    expect(
      check(
        "{person}'s mornings were the steadiest part of the week, with most tasks completed. {task:task_1} and {task:task_2} got done on most days. Afternoons were less settled: both hard moments came then, and so did most of the tasks that did not happen, when {person} often seemed worn out. {person} said no to {task:task_3} on two days, and that choice was respected. After one hard moment, {person} was calmer later on.",
      ),
    ).toBeNull();
    expect(
      check("{task:task_3} got done with a bit more help on some days."),
    ).toBeNull();
  });

  it("rejects the sentences from the live call", () => {
    expect(
      check(
        "{person} completed {task:task_1} on 5 recorded days and {task:task_2} on 3.",
      ),
    ).not.toBeNull();
    expect(
      check(
        "{task:task_3} was completed on 2 days with partial physical assistance; on 2 other days, {person} made their own choice not to do it.",
      ),
    ).not.toBeNull();
  });

  it("accepts completed, Nishita's word for a task that got done (2026-12-03)", () => {
    expect(check("{task:task_1} was completed most mornings.")).toBeNull();
  });
  it.each([
    "It got done on most recorded days.",
    "The entries show a calm week.",
    "The status changed.",
    "The support level was the same.",
    "{person} was independent at breakfast.",
    "{task:task_1} got done after a verbal cue.",
    "{task:task_1} got done with a visual cue.",
    "{task:task_1} got done with full assistance.",
    "{task:task_1} was not attempted.",
    "{task:task_1} was postponed.",
    "{task:task_1} was offered.",
    "{task:task_1} needs follow-up.",
  ])("rejects a form word: %s", (text) => {
    expect(check(text)).toBe("pattern:form-words");
  });

  it.each([
    "He had a calm morning.",
    "she said no.",
    "They had a good moment.",
    "It was their choice.",
    "His mornings were calm.",
    "A walk with her daughter.",
    "Time in the garden suited him.",
  ])("rejects a pronoun: %s", (text) => {
    expect(check(text)).toBe("pattern:pronoun");
  });

  it.each([
    "{task:task_1} did not happen, and Tired was chosen most times.",
    "Tired was given as the reason.",
    "The reason given was noise.",
    "A hard moment was tagged in the afternoon.",
  ])("rejects a quoted form label (R8.28): %s", (text) => {
    expect(check(text)).toBe("pattern:form-labels");
  });

  it("keeps words that only contain a pronoun", () => {
    expect(check("This was the theme of the morning, here and there.")).toBe(
      null,
    );
  });

  it("rejects help next to two tasks or tasks in general, with no number", () => {
    expect(check("{task:task_1} and {task:task_2} got done with help.")).toBe(
      "help_across_tasks",
    );
    expect(check("Most tasks got done with some support.")).toBe(
      "help_across_tasks",
    );
    // Two tasks without help, or help with one task, are fine.
    expect(check("{task:task_1} and {task:task_2} got done.")).toBeNull();
  });

  it("rejects more than one number in a sentence, digits or words", () => {
    expect(check("It got done on 1 day and 0 days.")).toBe("too_many_numbers");
    expect(check("It got done one day and 2 mornings.")).toBe(
      "too_many_numbers",
    );
    expect(check("It got done on 2 days. It did not on 3 days.")).toBeNull();
  });
});

describe("groups, not lists (prompt v7)", () => {
  it("rejects more than two task names in one sentence", () => {
    expect(
      check("{task:task_1}, {task:task_2} and {task:task_3} got done."),
    ).toBe("too_many_tasks");
    // Two per sentence, the same task twice, or three across sentences are fine.
    expect(check("{task:task_1} and {task:task_2} got done.")).toBeNull();
    expect(
      check(
        "{task:task_1} got done, and {task:task_1} was steady, with no hard moments.",
      ),
    ).toBeNull();
    expect(
      check(
        "{task:task_1} and {task:task_2} got done. {task:task_3} was steady, with no hard moments.",
      ),
    ).toBeNull();
  });
});

/** A fictional week: the bath and the walk did not happen on 3 afternoons each. */
function weekFacts(): WeekFacts {
  const day = (
    d: string,
    done: boolean,
    id: string,
    choices: TaskDayFact["notDoneChoices"] = [],
  ): TaskDayFact => ({
    day: d,
    completed: done,
    notDone: !done,
    ownChoice: false,
    supportLevel: done ? "independent" : null,
    notDoneChoices: choices,
    recordedBy: ["owner"],
    entryIds: [id],
  });
  const days = ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"];
  return {
    period: { from: "2026-11-24", to: "2026-11-30", days: 7 },
    tasks: [
      {
        taskKey: "task_1",
        timeGroup: "afternoon",
        noSuggestion: false,
        days: days.map((d, i) =>
          day(d, i === 3, `bath-${i}`, i === 3 ? [] : ["tired"]),
        ),
      },
      {
        taskKey: "task_2",
        timeGroup: "afternoon",
        noSuggestion: false,
        days: days.map((d, i) =>
          day(d, i === 3, `walk-${i}`, i === 3 ? [] : ["tired"]),
        ),
      },
      {
        taskKey: "task_3",
        timeGroup: "morning",
        noSuggestion: false,
        days: days.map((d, i) => day(d, true, `breakfast-${i}`)),
      },
    ],
    moments: [],
    carriedOver: [],
    continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
    escalationEntryIds: [],
  };
}

describe("one bad item is dropped; the screen is AI only when every part passed (R8.19)", () => {
  const facts = weekFacts();
  const fixed = fixedSections(facts);
  const selection = selectNeedsChange(facts);
  const vctx = { facts, fixed, selection, approvedCards: [] };
  if (fixed.wentWell.status !== "ok") throw new Error("expected ok");
  const wentWellItems = fixed.wentWell.items.map((i) => ({
    key: i.key,
    title: "Steady mornings",
    text: "The morning routine got done on most days.",
    entry_ids: i.entryIds.slice(0, 1),
  }));
  const bath = {
    task_key: "task_1",
    title: "Bath in the afternoon",
    text: "{task:task_1} often did not happen in the afternoon, when {person} seemed worn out.",
    entry_ids: ["bath-0", "bath-1", "bath-2"],
    suggestion: {
      text: "On the days {task:task_1} got done, the time of day may give an idea for when to do it.",
      source: "own_pattern",
    },
  };
  const walk = {
    task_key: "task_2",
    title: "Afternoon walk",
    text: "{task:task_2} did not happen on some afternoons.",
    entry_ids: ["walk-0", "walk-1", "walk-2"],
    suggestion: null,
  };
  const answer = (
    needs_change: unknown[],
    went_well: unknown[] = wentWellItems,
  ) => ({
    summary: "{person} had a steady week of tasks and moments.",
    went_well,
    needs_change,
    times_of_day: { text: "Most hard moments came in the afternoon." },
    inferences: [],
  });

  it("shows every section's AI text when every part passed", () => {
    const r = validateTrendOutput(answer([bath, walk]), vctx);
    expect(r.complete).toBe(true);
    expect(r.missingNeedsChange).toEqual([]);
    const shown = applyTrendOutput(fixed, r.output, []);
    expect(shown.source).toBe("ai");
    expect(Object.values(shown.sectionSources)).toEqual([
      "ai",
      "ai",
      "ai",
      "ai",
    ]);
    if (shown.needsChange.status !== "ok") throw new Error("expected ok");
    expect(shown.needsChange.items.map((i) => i.text)).toEqual([
      bath.text,
      walk.text,
    ]);
  });

  it("a selected item without AI text keeps the whole screen fixed, never a mix", () => {
    expect(selection.map((s) => s.taskKey)).toEqual(["task_1", "task_2"]);
    // "offered" is a form word: only the walk's wording is dropped.
    const r = validateTrendOutput(
      answer([
        bath,
        {
          ...walk,
          suggestion: {
            text: "{task:task_2} may go more easily when it is offered earlier.",
            source: "own_pattern",
          },
        },
      ]),
      vctx,
    );
    expect(r.output.needs_change?.map((i) => i.task_key)).toEqual(["task_1"]);
    expect(r.rejected.needsChange).toBeUndefined();
    expect(r.droppedItems).toEqual([
      { section: "needs_change", index: 1, reason: "pattern:form-words" },
    ]);
    expect(trendDrops(r)).toContainEqual({
      item: "item",
      section: "needs_change",
      code: "text_rule:form-words",
    });
    expect(r.complete).toBe(false);
    expect(r.missingNeedsChange).toEqual(["task_2"]);
    expect(trendDrops(r)).toContainEqual({
      item: "item",
      section: "needs_change",
      code: "missing_item",
    });
    // The summary, "What went well" and "Times of day" passed, but none of them shows.
    expect(r.output.summary).not.toBeNull();
    expect(applyTrendOutput(fixed, r.output, [])).toEqual(fixed);
  });

  it("a state word needs its recorded value in the item's own entries (R8.24)", () => {
    // "worn out" stands for Tired: the walk's entries recorded it, breakfast's did not.
    const worn = (key: string) => ({
      ...walk,
      task_key: key,
      text: `{task:${key}} did not happen when {person} seemed worn out.`,
    });
    const ok = validateTrendOutput(answer([bath, worn("task_2")]), vctx);
    expect(ok.complete).toBe(true);
    const laugh = validateTrendOutput(
      answer([
        bath,
        {
          ...walk,
          text: "{task:task_2} did not happen, and {person} laughed instead.",
        },
      ]),
      vctx,
    );
    expect(laugh.droppedItems).toEqual([
      { section: "needs_change", index: 1, reason: "state_word" },
    ]);
    // A word no recorded value stands for always fails.
    const anxious = validateTrendOutput(
      {
        ...answer([bath, walk]),
        summary: "{person} seemed anxious this week.",
      },
      vctx,
    );
    expect(anxious.rejected.summary).toBe("state_word");
    expect(anxious.complete).toBe(false);
  });

  it("drops a needs-change item for a task that was not selected, and a second copy", () => {
    const r = validateTrendOutput(
      answer([bath, { ...walk, task_key: "task_3" }, bath]),
      vctx,
    );
    expect(r.output.needs_change?.map((i) => i.task_key)).toEqual(["task_1"]);
    expect(r.droppedItems.map((d) => d.reason)).toEqual([
      "items_differ",
      "duplicate",
    ]);
  });

  it("no passing needs-change item: the whole screen is fixed", () => {
    const r = validateTrendOutput(
      answer([
        { ...bath, text: "{task:task_1} did not happen on 3 of 4 days." },
        { ...walk, entry_ids: ["breakfast-0"] },
      ]),
      vctx,
    );
    expect(r.output.needs_change).toBeNull();
    expect(r.rejected.needsChange).toBe("no_item_passed");
    expect(r.droppedItems.map((d) => d.reason)).toEqual([
      "too_many_numbers",
      "entry_id",
    ]);
    expect(applyTrendOutput(fixed, r.output, [])).toEqual(fixed);
  });

  it("keeps the passing went-well items and drops a list of task names", () => {
    if (fixed.wentWell.status !== "ok") throw new Error("expected ok");
    const keys = fixed.wentWell.items.map((i) => i.key);
    expect(keys).toContain("tasks_done");
    const items = fixed.wentWell.items.map((i) => ({
      key: i.key,
      title: "Steady mornings",
      text: "The morning routine got done on most days.",
      entry_ids: i.entryIds.slice(0, 1),
    }));
    items[0] = {
      ...items[0],
      text: "{task:task_1}, {task:task_2} and {task:task_3} got done on some days.",
    };
    const r = validateTrendOutput(answer([bath, walk], items), vctx);
    expect(r.output.went_well?.map((i) => i.key)).toEqual(keys.slice(1));
    expect(r.droppedItems).toContainEqual({
      section: "went_well",
      index: 0,
      reason: "too_many_tasks",
    });
    if (keys.length === 1) expect(r.rejected.wentWell).toBe("no_item_passed");
  });
});

describe("the Times of day caveat is always the server's", () => {
  it("is taken out of the model's text and added back once", () => {
    expect(withoutCaveat(`Most came in the afternoon. ${CAVEAT}`)).toBe(
      "Most came in the afternoon.",
    );
    expect(withCaveat(`Most came in the afternoon. ${CAVEAT}`)).toBe(
      `Most came in the afternoon. ${CAVEAT}`,
    );
    expect(withCaveat("Most came in the afternoon.")).toBe(
      `Most came in the afternoon. ${CAVEAT}`,
    );
  });

  it("is added to the AI text on the screen even when the model left it out", () => {
    const fixed = {
      source: "fixed",
      sectionSources: {
        summary: "fixed",
        wentWell: "fixed",
        needsChange: "fixed",
        timesOfDay: "fixed",
      },
      summary: { status: "not_enough" },
      wentWell: { status: "not_enough" },
      needsChange: { status: "not_enough" },
      timesOfDay: {
        status: "ok",
        entryIds: [],
        bands: [],
        busiest: null,
        text: "Fixed.",
      },
    } as unknown as TrendSections;
    const valid: ValidTrendOutput = {
      summary: null,
      went_well: null,
      needs_change: null,
      times_of_day: { text: "Moments came throughout the day." },
      inferences: [],
    };
    const shown = applyTrendOutput(fixed, valid, []);
    expect(shown.sectionSources.timesOfDay).toBe("ai");
    expect((shown.timesOfDay as { text: string }).text).toBe(
      `Moments came throughout the day. ${CAVEAT}`,
    );
  });
});
describe("namesOnlyOwnTask (prompt v9 titles)", () => {
  it("accepts a title that names only its own task", () => {
    expect(namesOnlyOwnTask("{task:task_1}: a morning time", "task_1")).toBe(
      true,
    );
  });
  it("rejects a vague title, another task, or two tasks", () => {
    expect(namesOnlyOwnTask("Afternoon task", "task_1")).toBe(false);
    expect(namesOnlyOwnTask("{task:task_2}: a morning time", "task_1")).toBe(
      false,
    );
    expect(namesOnlyOwnTask("{task:task_1} and {task:task_2}", "task_1")).toBe(
      false,
    );
  });
});
