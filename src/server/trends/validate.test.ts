/**
 * Task 5.3, 2026-12-02 (after the live test): AI text must say what the week was like in plain
 * words, not read the form back. These rejections send a section back to its fixed sentences.
 */
import { describe, expect, it } from "vitest";
import { PROGRESS_LABELS } from "@/content/progress-labels";
import {
  applyTrendOutput,
  checkAiText,
  withCaveat,
  withoutCaveat,
  type ValidTrendOutput,
} from "./validate";
import type { TrendSections } from "./sections";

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
