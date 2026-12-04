/**
 * Task 5.3, 2026-12-02: where an AI pattern may show (design "Patterns and inferences",
 * placement check, R8.27), and the drop codes the server logs for a dropped section or pattern.
 * Fictional facts only.
 */
import { describe, expect, it } from "vitest";
import { buildLogLine } from "@/server/safe-log";
import type { Claim, ClaimCondition } from "./claims";
import { dropCode, TREND_DROP_CODES, trendDrops } from "./drops";
import type { MomentFact, TaskDayFact, WeekFacts } from "./facts";
import { checkPlacement, INFERENCE_SECTIONS } from "./placement";
import { applyTrendOutput, validateTrendOutput } from "./validate";
import { fixedSections } from "./sections";
import { selectNeedsChange } from "./select";

const claim = (
  subject: Claim["subject"],
  ...where: ClaimCondition[]
): Claim => ({ subject, where, count: null, compare: null });
const c = (field: string, ...values: string[]) =>
  ({ field, values }) as ClaimCondition;

describe("checkPlacement (R8.27)", () => {
  it("accepts any verified claim in the summary", () => {
    for (const cl of [
      claim("task_entries", c("status", "not_done")),
      claim("moments", c("moment_polarity", "hard")),
      claim("moments"),
    ])
      expect(checkPlacement(cl, "summary")).toBe(true);
  });

  it("puts only tasks that went ahead, own choices, good moments or calmer moments in What went well", () => {
    expect(
      checkPlacement(
        claim("task_entries", c("status", "completed")),
        "went_well",
      ),
    ).toBe(true);
    expect(
      checkPlacement(
        claim(
          "task_entries",
          c("status", "own_choice"),
          c("time_group", "morning"),
        ),
        "went_well",
      ),
    ).toBe(true);
    expect(
      checkPlacement(
        claim("moments", c("moment_polarity", "good")),
        "went_well",
      ),
    ).toBe(true);
    expect(
      checkPlacement(
        claim(
          "moments",
          c("moment_polarity", "hard"),
          c("outcome", "more_comfortable"),
        ),
        "went_well",
      ),
    ).toBe(true);
    // Nothing positive selected.
    expect(
      checkPlacement(claim("moments", c("time_group", "evening")), "went_well"),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("moments", c("moment_polarity", "good", "hard")),
        "went_well",
      ),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("moments", c("outcome", "more_comfortable", "more_upset")),
        "went_well",
      ),
    ).toBe(false);
  });

  it("never puts a not-done condition in What went well, not even inside after", () => {
    expect(
      checkPlacement(
        claim("task_entries", c("status", "completed", "not_done")),
        "went_well",
      ),
    ).toBe(false);
    expect(
      checkPlacement(
        claim(
          "task_entries",
          c("status", "own_choice"),
          c("not_done_choice", "tired"),
        ),
        "went_well",
      ),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("moments", c("moment_polarity", "good"), {
          field: "after",
          subject: "task_entries",
          where: [c("status", "not_done")] as never,
        }),
        "went_well",
      ),
    ).toBe(false);
  });

  it("puts only tasks that did not happen in What might need a change", () => {
    expect(
      checkPlacement(
        claim("task_entries", c("status", "not_done")),
        "needs_change",
      ),
    ).toBe(true);
    expect(
      checkPlacement(
        claim("task_entries", c("status", "not_done", "completed")),
        "needs_change",
      ),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("task_entries", c("not_done_choice", "tired")),
        "needs_change",
      ),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("moments", c("moment_polarity", "hard")),
        "needs_change",
      ),
    ).toBe(false);
  });

  it("puts only claims with a time of day in Times of day", () => {
    expect(
      checkPlacement(
        claim("moments", c("time_group", "afternoon")),
        "times_of_day",
      ),
    ).toBe(true);
    expect(
      checkPlacement(claim("moments", c("weekday", "monday")), "times_of_day"),
    ).toBe(false);
    expect(
      checkPlacement(
        claim("moments", {
          field: "after",
          subject: "moments",
          where: [c("time_group", "morning")] as never,
        }),
        "times_of_day",
      ),
    ).toBe(false);
  });
});

// ---- In the validator and on the screen ---------------------------------------------------------
const D = ["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26"];
const done = (d: string, id: string): TaskDayFact => ({
  day: d,
  completed: true,
  notDone: false,
  ownChoice: false,
  supportLevel: null,
  notDoneChoices: [],
  recordedBy: ["owner"],
  entryIds: [id],
});
const good = (id: string, d: string): MomentFact => ({
  entryId: id,
  day: d,
  time: "10:00",
  timeGroup: "morning",
  kind: "good",
  tagKeys: ["felt_close"],
  outcome: null,
  tipTried: false,
  escalation: false,
  recordedBy: "owner",
});
const facts: WeekFacts = {
  period: { from: D[0], to: D[3], days: 4 },
  tasks: [
    {
      taskKey: "task_1",
      timeGroup: "morning",
      noSuggestion: false,
      days: D.map((d, i) => done(d, `t-${i}`)),
    },
  ],
  moments: D.map((d, i) => good(`m-${i}`, d)),
  carriedOver: [],
  continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
  escalationEntryIds: [],
};
const ctx = {
  facts,
  fixed: fixedSections(facts),
  selection: selectNeedsChange(facts),
  approvedCards: [],
};
const goodMornings = {
  subject: "moments",
  where: [
    { field: "moment_polarity", values: ["good"] },
    { field: "time_group", values: ["morning"] },
  ],
  count: null,
  compare: null,
};
const MOMENT_IDS = ["m-0", "m-1", "m-2", "m-3"];
const wentWellKey = () =>
  ctx.fixed.wentWell.status === "ok" ? ctx.fixed.wentWell.items[0] : null;
const answer = (inferences: unknown[], withWentWell = true) => {
  const item = wentWellKey();
  return {
    summary: "Mornings went well for {person}.",
    went_well:
      withWentWell && item
        ? [
            {
              key: item.key,
              title: "Good mornings",
              text: "Mornings went well for {person}.",
              entry_ids: item.entryIds.slice(0, 1),
            },
          ]
        : [],
    needs_change: [],
    times_of_day: { text: "Good moments came in the morning." },
    inferences,
  };
};
const inf = (
  section: string,
  text = "Mornings may be a good time for {person}.",
) => ({
  section,
  text,
  claim: goodMornings,
  entry_ids: MOMENT_IDS,
});

describe("inferences by section (R8.27)", () => {
  it("shows each inference in its own section and drops a misfit", () => {
    const r = validateTrendOutput(
      answer([
        inf("went_well"),
        inf("needs_change", "Mornings may stand out for {person}."),
        inf("times_of_day", "Mornings seem to be a good time for {person}."),
        inf("elsewhere", "Mornings might be a good time for {person}."),
      ]),
      ctx,
    );
    expect(r.output.went_well).not.toBeNull();
    expect(r.output.inferences.map((i) => i.section)).toEqual([
      "went_well",
      "times_of_day",
    ]);
    expect(r.droppedInferences).toEqual([
      { index: 1, reason: "misplaced", section: "needs_change" },
      { index: 3, reason: "misplaced", section: null },
    ]);
    const screen = applyTrendOutput(ctx.fixed, r.output, []);
    const inferencesOf = (s: { status: string; inferences?: unknown[] }) =>
      s.status === "ok" ? (s.inferences ?? []) : [];
    expect(inferencesOf(screen.summary)).toEqual([]);
    expect(inferencesOf(screen.wentWell)).toEqual([
      {
        text: "Mornings may be a good time for {person}.",
        entryIds: MOMENT_IDS,
        // What it is based on: built by code from the checked claim (claim-words.ts).
        basis: [
          "Moments where:",
          "Kind of moment: Good moment",
          "Part of the day: Morning",
        ],
      },
    ]);
    expect(inferencesOf(screen.timesOfDay)).toHaveLength(1);
    expect(inferencesOf(screen.needsChange)).toEqual([]);
  });

  it("drops every inference when the screen shows the fixed sentences (R8.19)", () => {
    const r = validateTrendOutput(answer([inf("went_well")], false), ctx);
    expect(r.complete).toBe(false);
    expect(r.output.inferences).toEqual([]);
    expect(r.droppedInferences).toEqual([
      { index: 0, reason: "screen_fixed", section: "went_well" },
    ]);
  });
});

describe("drop codes for the log (S-8)", () => {
  it("maps every reason to a short fixed code that the safe logger accepts", () => {
    expect(dropCode("claim:entry_ids_not_matching")).toBe("claim_mismatch");
    expect(dropCode("claim:too_few")).toBe("too_few");
    expect(dropCode("claim:unknown_value")).toBe("unknown_field");
    expect(dropCode("claim:count")).toBe("count_mismatch");
    expect(dropCode("misplaced")).toBe("misplaced");
    expect(dropCode("section_full")).toBe("over_limit");
    expect(dropCode("pattern:pronoun")).toBe("text_rule:pronoun");
    expect(dropCode("too_many_numbers")).toBe("text_rule:numbers_per_sentence");
    expect(dropCode("pattern:Rosa was here")).toBe("other");
    expect(dropCode("anything else")).toBe("other");
    for (const code of TREND_DROP_CODES) {
      const line = JSON.parse(
        buildLogLine("info", "ai_week_summary_dropped", { aiDrop: code }),
      );
      expect(line.aiDrop).toBe(code);
    }
    const free = JSON.parse(
      buildLogLine("info", "ai_week_summary_dropped", {
        aiDrop: "Rosa was tired",
      }),
    );
    expect(free.aiDrop).toBe("[redacted]");
  });

  it("lists one drop per dropped section and inference, without the not-enough sections", () => {
    const r = validateTrendOutput(
      {
        ...answer([inf("needs_change"), inf("summary", "Mornings are good.")]),
        summary: "{person} is in a late stage.",
      },
      ctx,
    );
    const drops = trendDrops(r);
    expect(drops).toContainEqual({
      item: "section",
      section: "summary",
      code: "text_rule:condition-claims",
    });
    expect(drops).toContainEqual({
      item: "inference",
      section: "needs_change",
      code: "misplaced",
    });
    expect(drops).toContainEqual({
      item: "inference",
      section: "summary",
      code: "text_rule:hedge",
    });
    for (const d of drops) {
      expect(INFERENCE_SECTIONS as readonly string[]).toContain(d.section);
      expect(TREND_DROP_CODES as readonly string[]).toContain(d.code);
    }
  });
});
