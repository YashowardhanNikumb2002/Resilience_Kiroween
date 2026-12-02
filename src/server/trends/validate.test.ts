/**
 * Task 5.3, 2026-12-02 (after the live test): AI text must say what the week was like in plain
 * words, not read the form back. A rejected text drops its item, or its section when the section
 * has no items, and the fixed sentences show instead.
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
        "{person}'s mornings were the steadiest part of the week. {task:task_1} and {task:task_2} went ahead on most days. Afternoons were less settled: both hard moments came then, and so did most of the tasks that did not happen, often with tiredness given as the reason. {person} said no to {task:task_3} on two days, and that choice was respected. After one hard moment, {person} was recorded as calmer later on.",
      ),
    ).toBeNull();
    expect(
      check("{task:task_3} went ahead with a bit more help on some days."),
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

  it.each([
    "{task:task_1} was completed.",
    "It went ahead on most recorded days.",
    "The entries show a calm week.",
    "The status changed.",
    "The support level was the same.",
    "{person} was independent at breakfast.",
    "{task:task_1} went ahead after a verbal cue.",
    "{task:task_1} went ahead with a visual cue.",
    "{task:task_1} went ahead with full assistance.",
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

  it("keeps words that only contain a pronoun", () => {
    expect(check("This was the theme of the morning, here and there.")).toBe(
      null,
    );
  });

  it("rejects help next to two tasks or tasks in general, with no number", () => {
    expect(check("{task:task_1} and {task:task_2} went ahead with help.")).toBe(
      "help_across_tasks",
    );
    expect(check("Most tasks went ahead with some support.")).toBe(
      "help_across_tasks",
    );
    // Two tasks without help, or help with one task, are fine.
    expect(check("{task:task_1} and {task:task_2} went ahead.")).toBeNull();
  });

  it("rejects more than one number in a sentence, digits or words", () => {
    expect(check("It went ahead on 1 day and 0 days.")).toBe(
      "too_many_numbers",
    );
    expect(check("It went ahead one day and 2 mornings.")).toBe(
      "too_many_numbers",
    );
    expect(check("It went ahead on 2 days. It did not on 3 days.")).toBeNull();
  });
});

describe("groups, not lists (prompt v7)", () => {
  it("rejects more than two task names in one sentence", () => {
    expect(
      check("{task:task_1}, {task:task_2} and {task:task_3} went ahead."),
    ).toBe("too_many_tasks");
    // Two per sentence, the same task twice, or three across sentences are fine.
    expect(check("{task:task_1} and {task:task_2} went ahead.")).toBeNull();
    expect(
      check("{task:task_1} went ahead, and {task:task_1} was steady."),
    ).toBeNull();
    expect(
      check(
        "{task:task_1} and {task:task_2} went ahead. {task:task_3} was steady.",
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

describe("one bad item is dropped, not the whole list", () => {
  const facts = weekFacts();
  const fixed = fixedSections(facts);
  const selection = selectNeedsChange(facts);
  const vctx = { facts, fixed, selection, approvedCards: [] };
  const bath = {
    task_key: "task_1",
    title: "Bath in the afternoon",
    text: "{task:task_1} often did not happen in the afternoon, and Tired was chosen most times.",
    entry_ids: ["bath-0", "bath-1", "bath-2"],
    suggestion: {
      text: "On the days {task:task_1} went ahead, the time of day may give an idea for when to do it.",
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
  const answer = (needs_change: unknown[], went_well: unknown[] = []) => ({
    summary: "{person} had a steady week.",
    went_well,
    needs_change,
    times_of_day: { text: "Most hard moments came in the afternoon." },
    inferences: [],
  });

  it("keeps the passing needs-change item and shows the other one's fixed sentence", () => {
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
    const shown = applyTrendOutput(fixed, r.output, []);
    expect(shown.sectionSources.needsChange).toBe("ai");
    if (shown.needsChange.status !== "ok" || fixed.needsChange.status !== "ok")
      throw new Error("expected ok");
    expect(shown.needsChange.items.map((i) => i.key)).toEqual([
      "task_1",
      "task_2",
    ]);
    expect(shown.needsChange.items[0].text).toBe(bath.text);
    expect(shown.needsChange.items[1]).toEqual(fixed.needsChange.items[1]);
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

  it("falls back to the fixed sentences only when no item passes", () => {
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
    const shown = applyTrendOutput(fixed, r.output, []);
    expect(shown.needsChange).toEqual(fixed.needsChange);
    expect(shown.sectionSources.needsChange).toBe("fixed");
  });

  it("keeps the passing went-well items and drops a list of task names", () => {
    if (fixed.wentWell.status !== "ok") throw new Error("expected ok");
    const keys = fixed.wentWell.items.map((i) => i.key);
    expect(keys).toContain("tasks_done");
    const items = fixed.wentWell.items.map((i) => ({
      key: i.key,
      title: "Steady mornings",
      text: "The morning routine went ahead on most days.",
      entry_ids: i.entryIds.slice(0, 1),
    }));
    items[0] = {
      ...items[0],
      text: "{task:task_1}, {task:task_2} and {task:task_3} went ahead on some days.",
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
      times_of_day: { text: "Moments came at different times of day." },
      inferences: [],
    };
    const shown = applyTrendOutput(fixed, valid, []);
    expect(shown.sectionSources.timesOfDay).toBe("ai");
    expect((shown.timesOfDay as { text: string }).text).toBe(
      `Moments came at different times of day. ${CAVEAT}`,
    );
  });
});
