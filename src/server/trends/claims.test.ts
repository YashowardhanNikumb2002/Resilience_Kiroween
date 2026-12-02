/**
 * Task 5.3, 2026-12-02: the claims behind the AI's patterns (design "Patterns and inferences",
 * R8.22 to R8.26). `verifyClaim` rules 1 to 6, `after` and `compare`, and the inference text
 * checks. Fictional facts only.
 */
import { describe, expect, it } from "vitest";
import { verifyClaim, weekdayOf } from "./claims";
import {
  buildWeekFacts,
  type MomentFact,
  type TaskDayFact,
  type WeekFacts,
} from "./facts";
import { fillTrendSections, fixedSections } from "./sections";
import { selectNeedsChange } from "./select";
import {
  applyTrendOutput,
  checkInference,
  validateTrendOutput,
  type ValidationContext,
} from "./validate";

const D = [
  "2026-11-23",
  "2026-11-24",
  "2026-11-25",
  "2026-11-26",
  "2026-11-27",
];
const day = (
  d: string,
  id: string,
  state: "completed" | "not_done",
  choices: TaskDayFact["notDoneChoices"] = [],
): TaskDayFact => ({
  day: d,
  completed: state === "completed",
  notDone: state === "not_done",
  ownChoice: false,
  supportLevel: null,
  notDoneChoices: choices,
  recordedBy: ["owner"],
  entryIds: [id],
});
const moment = (
  entryId: string,
  d: string,
  time: string,
  kind: MomentFact["kind"],
  extra: Partial<MomentFact> = {},
): MomentFact => {
  const h = Number(time.slice(0, 2));
  return {
    entryId,
    day: d,
    time,
    timeGroup: h < 12 ? "morning" : h < 17 ? "afternoon" : "evening",
    kind,
    tagKeys:
      kind === "hard" ? ["agitation"] : kind === "good" ? ["felt_close"] : [],
    outcome: null,
    tipTried: false,
    escalation: false,
    recordedBy: "family_caregiver_1",
    ...extra,
  };
};

/**
 * task_1 (morning) not done on days 1, 2 and 4 with "Tired", done on days 3 and 5.
 * task_2 (afternoon) done on days 1 to 3.
 * Hard moments: afternoons of days 1, 2, 4 and 5 (day 5 calmer after a tip), and one morning
 * moment on day 1 at 11:00. A good evening moment on day 2.
 */
const facts: WeekFacts = {
  period: { from: D[0], to: D[4], days: 5 },
  tasks: [
    {
      taskKey: "task_1",
      timeGroup: "morning",
      noSuggestion: false,
      days: [
        day(D[0], "t1-1", "not_done", ["tired"]),
        day(D[1], "t1-2", "not_done", ["tired"]),
        day(D[2], "t1-3", "completed"),
        day(D[3], "t1-4", "not_done", ["tired"]),
        day(D[4], "t1-5", "completed"),
      ],
    },
    {
      taskKey: "task_2",
      timeGroup: "afternoon",
      noSuggestion: false,
      days: [
        day(D[0], "t2-1", "completed"),
        day(D[1], "t2-2", "completed"),
        day(D[2], "t2-3", "completed"),
      ],
    },
  ],
  moments: [
    moment("m-1", D[0], "11:00", "hard"),
    moment("m-2", D[0], "14:00", "hard"),
    moment("m-3", D[1], "15:00", "hard"),
    moment("m-4", D[1], "18:00", "good"),
    moment("m-5", D[3], "13:30", "hard"),
    moment("m-6", D[4], "16:00", "hard", {
      tipTried: true,
      outcome: "more_comfortable",
    }),
  ],
  carriedOver: [],
  continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
  escalationEntryIds: [],
};

const hardAfternoon = {
  subject: "moments",
  where: [
    { field: "moment_polarity", values: ["hard"] },
    { field: "time_group", values: ["afternoon"] },
  ],
  count: null,
  compare: null,
};
const HARD_AFTERNOON_IDS = ["m-2", "m-3", "m-5", "m-6"];

describe("verifyClaim (design rules 1 to 6)", () => {
  it("accepts a claim whose cited ids are exactly the matching entries", () => {
    const v = verifyClaim(hardAfternoon, HARD_AFTERNOON_IDS, facts);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.matchedIds.sort()).toEqual(HARD_AFTERNOON_IDS);
  });

  it("rule 3: without a count the cited ids must be all of them; with a count a subset is fine", () => {
    expect(
      verifyClaim(hardAfternoon, HARD_AFTERNOON_IDS.slice(1), facts),
    ).toEqual({ ok: false, reason: "entry_ids_incomplete" });
    expect(
      verifyClaim({ ...hardAfternoon, count: 4 }, ["m-2", "m-6"], facts).ok,
    ).toBe(true);
    expect(
      verifyClaim(hardAfternoon, [...HARD_AFTERNOON_IDS, "m-1"], facts),
    ).toEqual({ ok: false, reason: "entry_ids_not_matching" });
    expect(
      verifyClaim(hardAfternoon, [...HARD_AFTERNOON_IDS, "x"], facts),
    ).toEqual({ ok: false, reason: "entry_ids_not_matching" });
    expect(verifyClaim(hardAfternoon, [], facts)).toEqual({
      ok: false,
      reason: "entry_ids_shape",
    });
  });

  it("rule 4: fewer than 3 matching entries fails", () => {
    const morning = {
      ...hardAfternoon,
      where: [
        { field: "moment_polarity", values: ["hard"] },
        { field: "time_group", values: ["morning"] },
      ],
    };
    expect(verifyClaim(morning, ["m-1"], facts)).toEqual({
      ok: false,
      reason: "too_few",
    });
  });

  it("rule 5: a stated count must equal the computed count", () => {
    expect(
      verifyClaim({ ...hardAfternoon, count: 5 }, HARD_AFTERNOON_IDS, facts),
    ).toEqual({ ok: false, reason: "count" });
    expect(
      verifyClaim({ ...hardAfternoon, count: 4 }, HARD_AFTERNOON_IDS, facts).ok,
    ).toBe(true);
  });

  it("rule 1: an unknown subject, field or value fails, and so does a field of the other subject", () => {
    const bad = (claim: unknown) =>
      verifyClaim(claim, HARD_AFTERNOON_IDS, facts);
    expect(bad({ ...hardAfternoon, subject: "caregivers" })).toEqual({
      ok: false,
      reason: "unknown_subject",
    });
    expect(
      bad({
        ...hardAfternoon,
        where: [{ field: "recorded_by", values: ["owner"] }],
      }),
    ).toEqual({ ok: false, reason: "unknown_field" });
    expect(
      bad({
        ...hardAfternoon,
        where: [{ field: "support_level", values: ["independent"] }],
      }),
    ).toEqual({ ok: false, reason: "unknown_field" });
    expect(
      bad({ ...hardAfternoon, where: [{ field: "task", values: ["task_1"] }] }),
    ).toEqual({ ok: false, reason: "field_not_for_subject" });
    expect(
      bad({
        ...hardAfternoon,
        where: [{ field: "time_group", values: ["night"] }],
      }),
    ).toEqual({ ok: false, reason: "unknown_value" });
    expect(
      bad({
        subject: "task_entries",
        where: [{ field: "task", values: ["task_9"] }],
        count: null,
        compare: null,
      }),
    ).toEqual({ ok: false, reason: "unknown_value" });
    expect(bad({ ...hardAfternoon, note: "extra" })).toEqual({
      ok: false,
      reason: "shape",
    });
  });

  it("rule 6, compare: both counts must be right and the contrast must hold in the stated direction", () => {
    // 4 hard moments in the afternoon against 1 in the rest of the day.
    const contrast = {
      ...hardAfternoon,
      count: 4,
      compare: { field: "time_group", count: 1, direction: "more" },
    };
    const ok = verifyClaim(contrast, HARD_AFTERNOON_IDS, facts);
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.counts).toEqual([4, 1]);
    expect(
      verifyClaim(
        { ...contrast, compare: { ...contrast.compare, count: 2 } },
        HARD_AFTERNOON_IDS,
        facts,
      ),
    ).toEqual({ ok: false, reason: "compare_count" });
    expect(
      verifyClaim(
        { ...contrast, compare: { ...contrast.compare, direction: "fewer" } },
        HARD_AFTERNOON_IDS,
        facts,
      ),
    ).toEqual({ ok: false, reason: "compare_direction" });
    expect(
      verifyClaim({ ...contrast, count: null }, HARD_AFTERNOON_IDS, facts),
    ).toEqual({ ok: false, reason: "compare_without_count" });
    expect(
      verifyClaim(
        { ...contrast, compare: { ...contrast.compare, field: "weekday" } },
        HARD_AFTERNOON_IDS,
        facts,
      ),
    ).toEqual({ ok: false, reason: "compare_field" });
  });

  it("after: an entry of the given kind earlier the same day", () => {
    // Hard moments after task_1 was not done that morning: days 1, 2 and 4 in the afternoon.
    // The 11:00 moment on day 1 is in the same part of the day as the task, so it is not after it.
    const afterNotDone = {
      subject: "moments",
      where: [
        { field: "moment_polarity", values: ["hard"] },
        {
          field: "after",
          subject: "task_entries",
          where: [{ field: "status", values: ["not_done"] }],
        },
      ],
      count: 3,
      compare: null,
    };
    const v = verifyClaim(afterNotDone, ["m-2", "m-3", "m-5"], facts);
    expect(v.ok).toBe(true);
    expect(verifyClaim(afterNotDone, ["m-1", "m-2", "m-3"], facts)).toEqual({
      ok: false,
      reason: "entry_ids_not_matching",
    });
    // The contrast: 3 hard moments after a task not done, 2 without one before it that day.
    expect(
      verifyClaim(
        {
          ...afterNotDone,
          compare: { field: "after", count: 2, direction: "more" },
        },
        ["m-2", "m-3", "m-5"],
        facts,
      ).ok,
    ).toBe(true);
    // A moment after a moment uses the local time: the good evening moment on day 2.
    expect(
      verifyClaim(
        {
          subject: "moments",
          where: [
            { field: "moment_polarity", values: ["good"] },
            {
              field: "after",
              subject: "moments",
              where: [{ field: "moment_polarity", values: ["hard"] }],
            },
          ],
          count: 1,
          compare: null,
        },
        ["m-4"],
        facts,
      ),
    ).toEqual({ ok: false, reason: "too_few" });
  });

  it("after uses the day and time in the circle's time zone, not UTC", () => {
    // Chicago: a hard moment at 14:00 and a good moment at 19:30 the same local day, which is
    // already the next day in UTC.
    const days = ["2026-11-24", "2026-11-25", "2026-11-26"];
    const { facts: zoned } = buildWeekFacts({
      from: "2026-11-23",
      to: "2026-11-29",
      days: 7,
      timeZone: "America/Chicago",
      taskDefinitions: [],
      taskEntries: [],
      moments: days.flatMap((d, i) => {
        const next = `2026-11-${String(25 + i).padStart(2, "0")}`;
        return [
          {
            id: `h${i}`,
            observed_at: `${d}T20:00:00Z`,
            tag_keys: ["agitation"],
            outcome: null,
            escalation_shown: false,
            guidance_option_id: null,
            created_by: "u1",
          },
          {
            id: `g${i}`,
            observed_at: `${next}T01:30:00Z`,
            tag_keys: ["felt_close"],
            outcome: null,
            escalation_shown: false,
            guidance_option_id: null,
            created_by: "u1",
          },
        ];
      }),
      carriedOver: [],
      continuity: [],
      members: [{ user_id: "u1", role: "owner" }],
    });
    expect(zoned.moments.find((m) => m.entryId === "g0")).toMatchObject({
      day: "2026-11-24",
      time: "19:30",
      timeGroup: "evening",
    });
    const claim = {
      subject: "moments",
      where: [
        { field: "moment_polarity", values: ["good"] },
        {
          field: "after",
          subject: "moments",
          where: [{ field: "moment_polarity", values: ["hard"] }],
        },
      ],
      count: null,
      compare: null,
    };
    expect(verifyClaim(claim, ["g0", "g1", "g2"], zoned).ok).toBe(true);
  });

  it("weekday is read from the day", () => {
    expect(weekdayOf("2026-11-26")).toBe("thursday");
    expect(
      verifyClaim(
        {
          subject: "task_entries",
          where: [
            { field: "weekday", values: ["monday", "tuesday", "wednesday"] },
          ],
          count: null,
          compare: null,
        },
        ["t1-1", "t1-2", "t1-3", "t2-1", "t2-2", "t2-3"],
        facts,
      ).ok,
    ).toBe(true);
  });
});

const tiredMornings = {
  subject: "task_entries",
  where: [{ field: "not_done_choice", values: ["tired"] }],
  count: 3,
  compare: null,
};
const TIRED_IDS = ["t1-1", "t1-2", "t1-4"];
const keys = new Set(["task_1", "task_2"]);
const inference = (text: string, claim: unknown = tiredMornings) =>
  checkInference(
    { section: "summary", text, claim, entry_ids: TIRED_IDS },
    facts,
    keys,
  );

describe("inference text (R8.24, R8.26)", () => {
  it("accepts a hedged pattern that uses a recorded state word", () => {
    expect(
      inference("Mornings may be a tiring time for {person}."),
    ).toMatchObject({
      text: "Mornings may be a tiring time for {person}.",
      entry_ids: TIRED_IDS,
    });
    expect(
      typeof inference(
        "{person} seemed tired on 3 mornings, which may be worth noticing.",
      ),
    ).toBe("object");
  });

  it("rejects a state word the cited entries did not record", () => {
    expect(inference("Mornings may be uncomfortable for {person}.")).toBe(
      "state_word",
    );
    expect(inference("{person} may feel anxious in the morning.")).toBe(
      "state_word",
    );
    expect(
      inference("{person} may be calmer later in the day.", hardAfternoon),
    ).toBe("claim:entry_ids_not_matching");
  });

  it("rejects instructions to the caregiver, talk about caregivers and unhedged claims", () => {
    expect(inference("{person} may be tired, so try a later time.")).toBe(
      "pattern:instruction",
    );
    expect(
      inference("Consider that mornings may be tiring for {person}."),
    ).toBe("pattern:instruction");
    expect(
      inference("Mornings may be tiring when one caregiver is there."),
    ).toBe("pattern:people");
    expect(inference("Mornings are tiring for {person}.")).toBe("not_hedged");
  });

  it("allows only the claim's own checked numbers, and the usual word checks", () => {
    expect(inference("{person} may be tired on 4 mornings.")).toBe("number");
    expect(inference("Mornings may be tiring because of the noise.")).toMatch(
      /^pattern:/,
    );
    expect(inference("Mornings may be tiring for her.")).toBe(
      "pattern:pronoun",
    );
  });
});

describe("inferences in the output and on the screen", () => {
  const fixed = fixedSections(facts);
  const selection = selectNeedsChange(facts);
  const ctx: ValidationContext = { facts, fixed, selection, approvedCards: [] };
  const good = {
    section: "summary",
    text: "Mornings may be a tiring time for {person}.",
    claim: tiredMornings,
    entry_ids: TIRED_IDS,
  };
  const wrong = { ...good, claim: { ...tiredMornings, count: 4 } };
  // A complete answer (every section worded), so the screen is the AI version (R8.19).
  const raw = (
    inferences: unknown[],
    summary = "{person} had good moments too.",
  ) => ({
    summary,
    went_well:
      fixed.wentWell.status === "ok"
        ? fixed.wentWell.items.map((i) => ({
            key: i.key,
            title: "Went well",
            text: "{person} had time together with the care circle.",
            entry_ids: i.entryIds.slice(0, 1),
          }))
        : [],
    needs_change: selection.map((s) => ({
      task_key: s.taskKey,
      title: `{task:${s.taskKey}}`,
      text: `{task:${s.taskKey}} did not happen on some days.`,
      entry_ids: s.entryIds,
      suggestion: null,
    })),
    times_of_day: {
      text: "Most hard moments came in the afternoon, and were seen together.",
    },
    inferences,
  });

  it("drops a failing inference with nothing in its place, and keeps the rest", () => {
    const { output, droppedInferences } = validateTrendOutput(
      raw([wrong, good]),
      ctx,
    );
    expect(output.inferences.map((i) => i.text)).toEqual([good.text]);
    expect(droppedInferences).toEqual([
      { index: 0, reason: "claim:count", section: "summary" },
    ]);
    const shown = fillTrendSections(applyTrendOutput(fixed, output, []), {
      person: "Rosa",
      taskNames: {},
    });
    expect(shown.summary).toMatchObject({
      inferences: [
        {
          text: "Mornings may be a tiring time for Rosa.",
          entryIds: TIRED_IDS,
        },
      ],
    });
  });

  it("reads at most 4, keeps at most 2 per section, and none when the section's AI text failed", () => {
    const many = Array.from({ length: 5 }, (_, i) => ({
      ...good,
      text: `Mornings may be a tiring time for {person}${".".repeat(i + 1)}`,
    }));
    const r = validateTrendOutput(raw(many), ctx);
    expect(r.output.inferences).toHaveLength(2);
    expect(r.droppedInferences).toEqual([
      { index: 2, reason: "section_full", section: "summary" },
      { index: 3, reason: "section_full", section: "summary" },
      { index: 4, reason: "too_many", section: "summary" },
    ]);
    const noSummary = validateTrendOutput(
      raw([good], "{person} is in a late stage."),
      ctx,
    );
    expect(noSummary.output.summary).toBeNull();
    expect(noSummary.output.inferences).toEqual([]);
    expect(applyTrendOutput(fixed, noSummary.output, []).summary).toEqual(
      fixed.summary,
    );
  });
});
