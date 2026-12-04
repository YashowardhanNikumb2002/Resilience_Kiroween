/**
 * Exploration, 2026-12-03: the group-and-compare detector (detect.ts) on generated, fictional
 * history (detect.fixtures.ts). One version has no pattern and must stay quiet, one has a planted
 * pattern and must be caught. Rates are counted over many seeds, because one run proves little.
 */
import { describe, expect, it } from "vitest";
import {
  benjaminiHochberg,
  buildFeatureRows,
  compareToBaseline,
  twoProportionPValue,
  type FeatureRow,
} from "./detect";
import { DEFAULT_HISTORY, generateHistory } from "./detect.fixtures";
import type { WeekFacts } from "./facts";

const SEEDS = Array.from({ length: 1000 }, (_, i) => i + 1);

describe("benjaminiHochberg", () => {
  it("keeps every p-value up to the largest rank under its line", () => {
    // Sorted: .005 .01 .03 .04 against .0125 .025 .0375 .05, so all four stay.
    expect(benjaminiHochberg([0.01, 0.04, 0.03, 0.005], 0.05)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    // Sorted: .001 .04 .5 .9 against .0125 .025 .0375 .05, so only the first stays.
    expect(benjaminiHochberg([0.5, 0.001, 0.9, 0.04], 0.05)).toEqual([
      false,
      true,
      false,
      false,
    ]);
  });
  it("counts a p-value of 1 in the number of comparisons", () => {
    // With m = 2 the line for rank 1 is .025, so .03 fails. With m = 1 it would pass.
    expect(benjaminiHochberg([0.03, 1], 0.05)).toEqual([false, false]);
    expect(benjaminiHochberg([0.03], 0.05)).toEqual([true]);
  });
  it("returns nothing for no comparisons", () => {
    expect(benjaminiHochberg([], 0.05)).toEqual([]);
  });
});

describe("twoProportionPValue", () => {
  it("is 1 for equal shares and when a test cannot run", () => {
    expect(twoProportionPValue(10, 100, 10, 100)).toBeCloseTo(1, 5);
    expect(twoProportionPValue(0, 0, 5, 10)).toBe(1);
    expect(twoProportionPValue(0, 50, 0, 50)).toBe(1);
  });
  it("is small for a large difference", () => {
    expect(twoProportionPValue(30, 50, 15, 200)).toBeLessThan(0.0001);
  });
});

describe("generateHistory", () => {
  it("gives the same rows for the same seed", () => {
    const a = generateHistory({ seed: 7, ...DEFAULT_HISTORY });
    const b = generateHistory({ seed: 7, ...DEFAULT_HISTORY });
    expect(a).toEqual(b);
    expect(a.baseline).toHaveLength(900);
    expect(a.period).toHaveLength(140);
  });
});

describe("compareToBaseline on generated history", () => {
  it("stays quiet when no pattern is planted", () => {
    const loud = SEEDS.filter(
      (seed) =>
        compareToBaseline(
          ...(([h]) => [h.period, h.baseline] as const)([
            generateHistory({ seed, ...DEFAULT_HISTORY }),
          ]),
        ).length > 0,
    );
    // Benjamini-Hochberg holds the false discovery rate at 5%, and the 10-point rule removes more.
    expect(loud.length / SEEDS.length).toBeLessThanOrEqual(0.06);
  });

  it("catches afternoon tasks not happening more often in the period", () => {
    let found = 0;
    let extra = 0;
    for (const seed of SEEDS) {
      const { period, baseline } = generateHistory({
        seed,
        ...DEFAULT_HISTORY,
        planted: { group: "afternoon", notDoneRate: 0.55 },
      });
      const result = compareToBaseline(period, baseline);
      if (
        result.some(
          (r) => r.dimension === "timeGroup" && r.group === "afternoon",
        )
      )
        found++;
      if (
        result.some(
          (r) => !(r.dimension === "timeGroup" && r.group === "afternoon"),
        )
      )
        extra++;
    }
    expect(found / SEEDS.length).toBeGreaterThanOrEqual(0.95);
    // Benjamini-Hochberg limits the share of false discoveries, not the chance of any extra one.
    expect(extra / SEEDS.length).toBeLessThanOrEqual(0.1);
  });

  it("does not report a hard moment earlier when only a part of the day has the pattern", () => {
    let mirrored = 0;
    for (const seed of SEEDS) {
      const { period, baseline } = generateHistory({
        seed,
        ...DEFAULT_HISTORY,
        planted: { group: "afternoon", notDoneRate: 0.55 },
      });
      if (
        compareToBaseline(period, baseline).some(
          (r) => r.dimension === "hardEarlierInBand",
        )
      )
        mirrored++;
    }
    expect(mirrored / SEEDS.length).toBeLessThanOrEqual(0.06);
  });

  it("catches tasks not happening more often after a hard moment earlier the same day", () => {
    let found = 0;
    for (const seed of SEEDS) {
      const { period, baseline } = generateHistory({
        seed,
        ...DEFAULT_HISTORY,
        hardRate: 0.4,
        plantedAfterHard: 0.6,
      });
      if (
        compareToBaseline(period, baseline).some(
          (r) => r.dimension === "hardEarlierInBand",
        )
      )
        found++;
    }
    expect(found / SEEDS.length).toBeGreaterThanOrEqual(0.9);
  });

  it("reports the planted pattern with counts and the entries behind it", () => {
    const { period, baseline } = generateHistory({
      seed: 3,
      ...DEFAULT_HISTORY,
      planted: { group: "afternoon", notDoneRate: 0.6 },
    });
    const [top] = compareToBaseline(period, baseline);
    expect(top).toMatchObject({ dimension: "timeGroup", group: "afternoon" });
    expect(top.pointsDifference).toBeGreaterThanOrEqual(10);
    expect(top.period.rows).toBe(42);
    expect(top.baseline.rows).toBe(270);
    expect(top.entryIds).toHaveLength(top.period.notDone);
    expect(top.entryIds.every((id) => id.startsWith("fixture-"))).toBe(true);
  });

  it("drops a significant difference smaller than 10 points", () => {
    const row = (notDone: boolean, i: number): FeatureRow => ({
      taskKey: "task_1",
      day: "2026-09-01",
      weekday: 2,
      timeGroup: "afternoon",
      completed: !notDone,
      notDone,
      hardEarlier: false,
      entryIds: [`e${i}`],
    });
    // 15% against 23%: 8 points, with enough rows to be significant.
    const baseline = Array.from({ length: 2000 }, (_, i) => row(i < 300, i));
    const period = Array.from({ length: 1000 }, (_, i) => row(i < 230, i));
    expect(twoProportionPValue(230, 1000, 300, 2000)).toBeLessThan(0.0001);
    expect(compareToBaseline(period, baseline)).toEqual([]);
  });

  it("shows nothing when the baseline is too thin or the period has too few entries", () => {
    const { period, baseline } = generateHistory({
      seed: 3,
      ...DEFAULT_HISTORY,
      planted: { group: "afternoon", notDoneRate: 0.6 },
    });
    expect(compareToBaseline(period, baseline.slice(0, 5))).toEqual([]);
    const fewNotDone = period.map((r) => ({
      ...r,
      notDone: false,
      completed: true,
    }));
    expect(compareToBaseline(fewNotDone, baseline)).toEqual([]);
  });
});

describe("buildFeatureRows", () => {
  it("flags a task that comes after a hard moment earlier the same day, and holds no text", () => {
    const facts = {
      period: { from: "2026-09-01", to: "2026-09-01", days: 1 },
      tasks: [
        {
          taskKey: "task_1",
          timeGroup: "morning",
          days: [
            {
              day: "2026-09-01",
              completed: true,
              notDone: false,
              entryIds: ["a"],
            },
          ],
        },
        {
          taskKey: "task_2",
          timeGroup: "afternoon",
          days: [
            {
              day: "2026-09-01",
              completed: false,
              notDone: true,
              entryIds: ["b"],
            },
          ],
        },
        {
          taskKey: "task_3",
          timeGroup: null,
          days: [
            {
              day: "2026-09-01",
              completed: true,
              notDone: false,
              entryIds: ["c"],
            },
          ],
        },
      ],
      moments: [
        { day: "2026-09-01", timeGroup: "morning", kind: "hard" },
        { day: "2026-09-01", timeGroup: "evening", kind: "good" },
      ],
    } as unknown as WeekFacts;
    const rows = buildFeatureRows(facts);
    expect(rows.map((r) => [r.taskKey, r.hardEarlier])).toEqual([
      ["task_1", false],
      ["task_2", true],
      ["task_3", false],
    ]);
    expect(rows[0].weekday).toBe(2);
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        "completed",
        "day",
        "entryIds",
        "hardEarlier",
        "notDone",
        "taskKey",
        "timeGroup",
        "weekday",
      ].sort(),
    );
  });
});
