/**
 * Exploration, 2026-12-03: code-found patterns in the AI wording step (code-patterns.ts, the
 * request, and checkPatternText in validate.ts). Fictional facts only.
 */
import { describe, expect, it } from "vitest";
import { buildLogLine } from "@/server/safe-log";
import { trendDrops } from "./drops";
import type { GuidanceModel } from "@/server/guidance/model";
import type { WeekSummaryFacts } from "./request";
import { weekSummarySections } from "./week-summary";
import { buildCodePatternRefs, type CodePatternRef } from "./code-patterns";
import type { GroupDifference } from "./detect";
import type { ChangePoint } from "./change-point";
import type { TaskDayFact, WeekFacts } from "./facts";
import { mergeCodeFoundPatterns } from "./pattern-section";
import { buildWeekSummaryRequest } from "./request";
import { fixedSections } from "./sections";
import { selectNeedsChange } from "./select";
import {
  applyTrendOutput,
  checkPatternText,
  validateTrendOutput,
} from "./validate";

const day = (d: number, notDone: boolean, id: string): TaskDayFact => ({
  day: `2026-12-0${d}`,
  completed: !notDone,
  notDone,
  ownChoice: false,
  supportLevel: null,
  notDoneChoices: notDone ? ["tired"] : [],
  recordedBy: ["owner"],
  entryIds: [id],
});
const facts = {
  period: { from: "2026-12-01", to: "2026-12-07", days: 7 },
  tasks: [
    {
      taskKey: "task_1",
      timeGroup: "afternoon",
      noSuggestion: false,
      days: [1, 2, 3, 4, 5].map((d) => day(d, d <= 3, `a${d}`)),
    },
  ],
  moments: [],
  carriedOver: [],
  continuity: { handoffsSubmitted: [], carriedOverClosed: [] },
  escalationEntryIds: [],
} as unknown as WeekFacts;

const diff: GroupDifference = {
  dimension: "timeGroup",
  group: "afternoon",
  period: { rows: 28, notDone: 12 },
  baseline: { rows: 270, notDone: 41 },
  periodPercent: 43,
  baselinePercent: 15,
  pointsDifference: 28,
  pValue: 0.0001,
  // "old-1" is from before the period, so it is not in the facts.
  entryIds: ["a1", "a2", "a3", "old-1"],
};
const fall: ChangePoint = {
  group: "afternoon",
  startDay: "2026-12-04",
  before: { days: 60, rows: 180, notDone: 90 },
  after: { days: 10, rows: 30, notDone: 3 },
  beforePercent: 50,
  afterPercent: 10,
  pointsDifference: -40,
  pValue: 0.0001,
  entryIds: ["a4"],
};

const refs = (): CodePatternRef[] =>
  buildCodePatternRefs(facts, mergeCodeFoundPatterns([diff], []));

describe("buildCodePatternRefs", () => {
  it("keeps only entries that are in the period's facts, and numbers the patterns", () => {
    const [p] = refs();
    expect(p.id).toBe("p1");
    expect(p.section).toBe("needs_change");
    expect(p.direction).toBe("more_not_done");
    expect(p.entryIds).toEqual(["a1", "a2", "a3"]);
    expect(p.numbers).toEqual(
      expect.arrayContaining([28, 12, 43, 270, 41, 15]),
    );
    expect(p.basis[0]).toContain("12 of 28");
  });
  it("skips a pattern with no entry in the period", () => {
    const out = buildCodePatternRefs(
      facts,
      mergeCodeFoundPatterns([{ ...diff, entryIds: ["old-1"] }], []),
    );
    expect(out).toEqual([]);
  });
  it("sends a fall to 'What went well'", () => {
    const out = buildCodePatternRefs(facts, mergeCodeFoundPatterns([], [fall]));
    expect(out[0].section).toBe("went_well");
    expect(out[0].direction).toBe("fewer_not_done");
    expect(out[0].startDay).toBe("2026-12-04");
  });
});

describe("the request", () => {
  it("sends the patterns with entry keys, and an empty list when there are none", () => {
    const fixed = fixedSections(facts);
    const sel = selectNeedsChange(facts);
    const none = buildWeekSummaryRequest(facts, fixed, sel);
    expect(none.request.code_found_patterns).toEqual([]);
    const withOne = buildWeekSummaryRequest(facts, fixed, sel, refs());
    const [p] = withOne.request.code_found_patterns;
    expect(p).toMatchObject({
      id: "p1",
      section: "needs_change",
      time_group: "afternoon",
      direction: "more_not_done",
      points_difference: 28,
    });
    // Short keys, never the database ids.
    expect(p.entry_ids.every((k) => /^e\d+$/.test(k))).toBe(true);
    expect(JSON.stringify(p)).not.toContain("a1");
  });
});

describe("checkPatternText", () => {
  const taskKeys = new Set(["task_1"]);
  const check = (text: string, id = "p1", used = new Set<string>()) =>
    checkPatternText({ pattern_id: id, text }, refs(), facts, taskKeys, used);
  it("accepts a hedged sentence that names the part of the day and uses the pattern's numbers", () => {
    const out = check(
      "Afternoons may have had more tasks that did not happen than in the earlier days. This was seen together on 12 days.",
    );
    expect(typeof out).toBe("object");
    expect(out).toMatchObject({
      pattern_id: "p1",
      section: "needs_change",
      entry_ids: ["a1", "a2", "a3"],
    });
  });
  it("rejects an id code did not send, and a repeated id", () => {
    expect(check("Afternoons may be harder.", "p9")).toBe("unknown_pattern");
    expect(
      check(
        "Afternoons may be steadier, with more tasks completed.",
        "p1",
        new Set(["p1"]),
      ),
    ).toBe("duplicate");
  });
  it("rejects a number code did not give", () => {
    expect(check("Afternoons may have had 19 tasks that did not happen.")).toBe(
      "number",
    );
  });
  it("rejects a sentence that is not hedged, or names another part of the day", () => {
    expect(check("Afternoons had more tasks that did not happen.")).toBe(
      "not_hedged",
    );
    expect(check("Mornings may have had more tasks that did not happen.")).toBe(
      "not_about_pattern",
    );
  });
  it("rejects wording that says the opposite way round", () => {
    expect(
      check("Afternoons may have had fewer tasks that did not happen."),
    ).toBe("wrong_direction");
  });
  it("rejects a cause, an instruction and a feeling word the entries do not hold", () => {
    expect(
      check("Afternoons may be harder because {person} is tired."),
    ).toMatch(/^pattern:|state_word/);
    expect(
      check("Afternoons may need a change, so try a morning time."),
    ).not.toBeTypeOf("object");
    expect(
      check(
        "Afternoons may feel anxious for {person}, seen together with more tasks not done.",
      ),
    ).not.toBeTypeOf("object");
  });
  it("rejects a bad shape", () => {
    expect(checkPatternText("x", refs(), facts, taskKeys, new Set())).toBe(
      "shape",
    );
  });
});

describe("applyTrendOutput with pattern texts", () => {
  it("shows a code-found text before the AI's own, under its section, with its basis lines", () => {
    const fixed = fixedSections(facts);
    if (fixed.summary.status !== "ok" || fixed.timesOfDay.status !== "ok")
      throw new Error("fixture must have enough entries");
    const need = selectNeedsChange(facts);
    const [p] = refs();
    const valid = {
      summary: "A summary.",
      went_well:
        fixed.wentWell.status === "ok"
          ? fixed.wentWell.items.map((i) => ({
              key: i.key,
              title: "t",
              text: "t",
              entry_ids: i.entryIds,
            }))
          : [],
      needs_change: need.map((n) => ({
        task_key: n.taskKey,
        title: "x",
        text: "y",
        entry_ids: n.entryIds,
        suggestion: null,
      })),
      times_of_day: { text: "z" },
      inferences: [
        {
          section: "needs_change" as const,
          text: "An AI pattern.",
          claim: {
            subject: "task_entries" as const,
            where: [],
            count: 3,
            compare: null,
          },
          entry_ids: ["a1"],
        },
      ],
      pattern_texts: [
        {
          pattern_id: p.id,
          section: p.section,
          text: "Code-found text.",
          entry_ids: p.entryIds,
          basis: p.basis,
        },
      ],
    };
    const out = applyTrendOutput(
      fixed,
      valid as unknown as Parameters<typeof applyTrendOutput>[1],
      [],
    );
    expect(out.source).toBe("ai");
    const shown =
      out.needsChange.status === "ok" ? (out.needsChange.inferences ?? []) : [];
    expect(shown.map((i) => i.text)).toEqual([
      "Code-found text.",
      "An AI pattern.",
    ]);
    expect(shown[0].entryIds).toEqual(["a1", "a2", "a3"]);
    expect(shown[0].basis).toEqual(p.basis);
  });
});

describe("validateTrendOutput with pattern texts", () => {
  it("drops a pattern text while the AI version is not complete, and never makes the screen fall back", () => {
    const fixed = fixedSections(facts);
    const ctx = {
      facts,
      fixed,
      selection: selectNeedsChange(facts),
      approvedCards: [],
      codePatterns: refs(),
    };
    const raw = {
      summary: "x",
      went_well: [],
      needs_change: [],
      times_of_day: { text: "x" },
      inferences: [],
      pattern_texts: [
        {
          pattern_id: "p1",
          text: "Afternoons may have had more tasks not done.",
        },
      ],
    };
    const v = validateTrendOutput(raw, ctx);
    expect(v.output.pattern_texts ?? []).toEqual([]);
    // Whatever the screen shows, an incomplete output is the fixed version.
    expect(applyTrendOutput(fixed, v.output, []).source).toBe(fixed.source);
  });
  it("is unchanged when there are no code-found patterns", () => {
    const fixed = fixedSections(facts);
    const v = validateTrendOutput(
      {
        summary: "x",
        went_well: [],
        needs_change: [],
        times_of_day: { text: "x" },
        inferences: [],
        pattern_texts: [{ pattern_id: "p1", text: "y" }],
      },
      { facts, fixed, selection: selectNeedsChange(facts), approvedCards: [] },
    );
    expect(v.output.pattern_texts).toBeUndefined();
  });
});

describe("an AI pattern that repeats a code-found one (draft criterion 39)", () => {
  const fixed = fixedSections(facts);
  const base = () => {
    const need = selectNeedsChange(facts);
    const [p] = refs();
    const claim = (values: string[]) => ({
      subject: "task_entries" as const,
      where: [{ field: "time_group", values }],
      count: 3,
      compare: null,
    });
    return {
      summary: "A summary.",
      went_well:
        fixed.wentWell.status === "ok"
          ? fixed.wentWell.items.map((i) => ({
              key: i.key,
              title: "t",
              text: "t",
              entry_ids: i.entryIds,
            }))
          : [],
      needs_change: need.map((n) => ({
        task_key: n.taskKey,
        title: "x",
        text: "y",
        entry_ids: n.entryIds,
        suggestion: null,
      })),
      times_of_day: { text: "z" },
      inferences: [
        {
          section: "needs_change" as const,
          text: "About afternoons.",
          claim: claim(["afternoon"]),
          entry_ids: ["a1"],
        },
        {
          section: "needs_change" as const,
          text: "About mornings.",
          claim: claim(["morning"]),
          entry_ids: ["a2"],
        },
      ],
      pattern_texts: [
        {
          pattern_id: p.id,
          section: p.section,
          time_group: p.timeGroup,
          text: "Code-found text.",
          entry_ids: p.entryIds,
          basis: p.basis,
        },
      ],
    };
  };
  const shownTexts = (valid: ReturnType<typeof base>) => {
    const out = applyTrendOutput(
      fixed,
      valid as unknown as Parameters<typeof applyTrendOutput>[1],
      [],
    );
    return out.needsChange.status === "ok"
      ? (out.needsChange.inferences ?? []).map((i) => i.text)
      : [];
  };
  it("leaves out the AI pattern about the same part of the day", () => {
    expect(shownTexts(base())).toEqual(["Code-found text.", "About mornings."]);
  });
  it("keeps every AI pattern when there is no code-found one", () => {
    const valid = base();
    valid.pattern_texts = [];
    expect(shownTexts(valid)).toEqual(["About afternoons.", "About mornings."]);
  });
});

describe("drop codes for code-found pattern texts", () => {
  it("logs one code per dropped text, with its section and never any text", () => {
    const fixed = fixedSections(facts);
    const v = validateTrendOutput(
      {
        summary: "x",
        went_well: [],
        needs_change: [],
        times_of_day: { text: "x" },
        inferences: [],
        pattern_texts: [
          { pattern_id: "p9", text: "Afternoons may be harder." },
          {
            pattern_id: "p1",
            text: "Mornings may have had more tasks not done.",
          },
        ],
      },
      {
        facts,
        fixed,
        selection: selectNeedsChange(facts),
        approvedCards: [],
        codePatterns: buildCodePatternRefs(
          facts,
          mergeCodeFoundPatterns(
            [diff, { ...diff, group: "evening", pointsDifference: 20 }],
            [],
          ),
        ),
      },
    );
    const drops = trendDrops(v).filter((d) => d.item === "pattern");
    expect(drops).toEqual([
      { item: "pattern", section: "unknown", code: "unknown_pattern" },
      { item: "pattern", section: "needs_change", code: "not_about_pattern" },
    ]);
    // The safe logger accepts these fields.
    const line = buildLogLine("info", "ai_week_summary_dropped", {
      circleId: "c",
      aiItem: drops[0].item,
      aiSection: drops[0].section,
      aiDrop: drops[0].code,
    });
    expect(line).toContain("unknown_pattern");
  });
});

describe("an unusual day in the AI wording step", () => {
  const unusual = {
    day: "2026-12-02",
    weekday: 3,
    rows: 10,
    notDone: 7,
    percent: 70,
    typicalPercent: 15,
    pointsDifference: 55,
    zScore: 4.1,
    pValue: 0.0001,
    entryIds: ["a1", "a2", "a3"],
  };
  const unusualRefs = () =>
    buildCodePatternRefs(facts, mergeCodeFoundPatterns([], [], 2, [unusual]));
  it("is named by its weekday and never by a date, with its own numbers", () => {
    const [p] = unusualRefs();
    expect(p).toMatchObject({
      kind: "unusual_day",
      timeGroup: null,
      weekday: "wednesday",
      section: "needs_change",
    });
    expect(p.basis[0]).toContain("7 of 10");
    const ok = checkPatternText(
      {
        pattern_id: "p1",
        text: "Wednesday may have had more tasks that did not happen.",
      },
      unusualRefs(),
      facts,
      new Set(["task_1"]),
      new Set(),
    );
    expect(typeof ok).toBe("object");
  });
  it("rejects a sentence that does not name the weekday", () => {
    expect(
      checkPatternText(
        { pattern_id: "p1", text: "One day may have had more tasks not done." },
        unusualRefs(),
        facts,
        new Set(["task_1"]),
        new Set(),
      ),
    ).toBe("not_about_pattern");
  });
});

describe("repairing a failed sentence for a code-found pattern", () => {
  const answer = (req: WeekSummaryFacts, text: string) => ({
    summary: "A short summary.",
    went_well: req.went_well_candidates.map((c) => ({
      key: c.key,
      title: "Steady starts",
      text: "The routine got done.",
      entry_ids: c.entry_ids,
    })),
    needs_change: req.needs_change_items.map((n) => ({
      task_key: n.task_key,
      title: `{task:${n.task_key}}: a time`,
      text: `{task:${n.task_key}} did not happen on some days.`,
      entry_ids: n.entry_ids,
      suggestion: null,
    })),
    times_of_day: {
      text: "Most tasks that did not happen came in the afternoon.",
    },
    inferences: [],
    pattern_texts: [{ pattern_id: "p1", text }],
  });
  const run = async (first: string, second: string | null) => {
    const calls: { repair: unknown }[] = [];
    const model = {
      modelId: "test",
      timeoutMs: 1000,
      async summarizeWeek(
        req: WeekSummaryFacts,
        _cards: unknown,
        call?: { repair?: unknown },
      ) {
        calls.push({ repair: call?.repair });
        if (call?.repair)
          return {
            ok: true as const,
            output: {
              summary: null,
              went_well: [],
              needs_change: [],
              times_of_day: null,
              pattern_texts:
                second === null ? [] : [{ pattern_id: "p1", text: second }],
            },
          };
        return { ok: true as const, output: answer(req, first) };
      },
    } as unknown as GuidanceModel;
    const out = await weekSummarySections({
      facts,
      approvedCards: [],
      aiAllowed: true,
      model,
      cache: null,
      codeFound: mergeCodeFoundPatterns([diff], []),
    });
    const shown =
      out.sections.needsChange.status === "ok"
        ? (out.sections.needsChange.inferences ?? []).map((i) => i.text)
        : [];
    return { calls, outcome: out.outcome, source: out.sections.source, shown };
  };
  it("makes no second call when every sentence passes", async () => {
    const r = await run(
      "Afternoons may have had more tasks that did not happen than before.",
      null,
    );
    expect(r.calls).toHaveLength(1);
    expect(r.shown).toEqual([
      "Afternoons may have had more tasks that did not happen than before.",
    ]);
  });
  it("asks once more for only the failed sentence, and shows the rewrite", async () => {
    const r = await run(
      "Afternoons had more tasks that did not happen.",
      "Afternoons may have had more tasks that did not happen than before.",
    );
    expect(r.calls).toHaveLength(2);
    expect(JSON.stringify(r.calls[1].repair)).toContain("pattern_text");
    expect(r.outcome).toBe("repaired");
    expect(r.source).toBe("ai");
    expect(r.shown).toEqual([
      "Afternoons may have had more tasks that did not happen than before.",
    ]);
  });
  it("drops only that pattern when the rewrite also fails, and the screen stays the AI version", async () => {
    const r = await run(
      "Afternoons had more tasks that did not happen.",
      "Afternoons had more tasks still.",
    );
    expect(r.calls).toHaveLength(2);
    expect(r.source).toBe("ai");
    expect(r.shown).toEqual([]);
  });
});
