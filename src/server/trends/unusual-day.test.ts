/**
 * Exploration, 2026-12-03: the unusual-day detector (unusual-day.ts) on generated, fictional
 * history (detect.fixtures.ts). Rates are counted over many seeds. Day index 90 is the first day
 * of the period (14 days), so index 97 is in the middle of it.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_HISTORY, generateHistory } from "./detect.fixtures";
import { findUnusualDays } from "./unusual-day";

const SEEDS = Array.from({ length: 1000 }, (_, i) => i + 1);

function rate(
  badDay: Parameters<typeof generateHistory>[0]["badDay"],
  hit: (d: ReturnType<typeof findUnusualDays>[number]) => boolean,
  extra: Partial<Parameters<typeof generateHistory>[0]> = {},
): number {
  let count = 0;
  for (const seed of SEEDS) {
    const { period, baseline } = generateHistory({
      seed,
      ...DEFAULT_HISTORY,
      badDay,
      ...extra,
    });
    if (findUnusualDays(period, baseline).some(hit)) count++;
  }
  return count / SEEDS.length;
}

describe("findUnusualDays on generated history", () => {
  it("stays quiet when every day is ordinary", () => {
    expect(rate(undefined, () => true)).toBeLessThanOrEqual(0.06);
  });

  it("catches one day with most tasks not done", () => {
    const found = rate({ index: 97, notDoneRate: 0.8 }, (d) => d.rows === 10);
    expect(found).toBeGreaterThanOrEqual(0.9);
  });

  it("reports the day, the counts and the not-done entries behind it", () => {
    const { period, baseline } = generateHistory({
      seed: 4,
      ...DEFAULT_HISTORY,
      badDay: { index: 97, notDoneRate: 0.9 },
    });
    const [top] = findUnusualDays(period, baseline);
    expect(top.pointsDifference).toBeGreaterThanOrEqual(10);
    expect(top.entryIds).toHaveLength(top.notDone);
    expect(top.entryIds.every((id) => id.startsWith("fixture-97-"))).toBe(true);
    expect(top.typicalPercent).toBeGreaterThan(5);
    expect(top.typicalPercent).toBeLessThan(30);
  });

  it("shows nothing with too few earlier days", () => {
    const { period, baseline } = generateHistory({
      seed: 4,
      ...DEFAULT_HISTORY,
      baselineDays: 8,
      periodDays: 14,
      badDay: { index: 12, notDoneRate: 0.9 },
    });
    expect(findUnusualDays(period, baseline)).toEqual([]);
  });

  it("reports a day with almost nothing left undone as a fall, with the entries that went ahead", () => {
    const found = rate({ index: 97, notDoneRate: 0 }, () => true, {
      base: 0.5,
    });
    // A steady 50% not done makes a day with none stand out; it should nearly always be found.
    expect(found).toBeGreaterThan(0.8);
    const found1 = SEEDS.map((seed) => {
      const { period, baseline } = generateHistory({
        seed,
        ...DEFAULT_HISTORY,
        base: 0.5,
        badDay: { index: 97, notDoneRate: 0 },
      });
      return findUnusualDays(period, baseline);
    }).find((days) => days.length > 0);
    expect(found1).toBeDefined();
    expect(found1!.every((d) => d.pointsDifference < 0)).toBe(true);
    expect(found1![0].entryIds).toHaveLength(found1![0].rows);
  });
});
