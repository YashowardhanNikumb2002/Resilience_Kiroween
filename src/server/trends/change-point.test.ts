/**
 * Exploration, 2026-12-03: the change-in-level detector (change-point.ts) on generated, fictional
 * history (detect.fixtures.ts). Rates are counted over many seeds. Day index 90 is the first day
 * of the period; a change that began before day index 76 is older than one period length.
 */
import { describe, expect, it } from "vitest";
import { capPerSection, findChangePoints } from "./change-point";
import { DEFAULT_HISTORY, generateHistory } from "./detect.fixtures";

const SEEDS = Array.from({ length: 1000 }, (_, i) => i + 1);
const dayNumber = (day: string) =>
  Math.round(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000);
const FIRST_DAY = dayNumber("2026-09-01");

function rate(
  shift: Parameters<typeof generateHistory>[0]["shift"],
  hit: (r: ReturnType<typeof findChangePoints>[number]) => boolean,
): number {
  let count = 0;
  for (const seed of SEEDS) {
    const { period, baseline } = generateHistory({
      seed,
      ...DEFAULT_HISTORY,
      shift,
    });
    if (findChangePoints(period, baseline).some(hit)) count++;
  }
  return count / SEEDS.length;
}

describe("findChangePoints on generated history", () => {
  it("stays quiet when nothing changes", () => {
    expect(rate(undefined, () => true)).toBeLessThanOrEqual(0.06);
  });

  it("catches evenings getting harder part-way through the period", () => {
    const shift = {
      group: "evening",
      startIndex: 95,
      notDoneRate: 0.6,
    } as const;
    const found = rate(
      shift,
      (r) =>
        r.group === "evening" &&
        Math.abs(dayNumber(r.startDay) - FIRST_DAY - 95) <= 4,
    );
    expect(found).toBeGreaterThanOrEqual(0.9);
  });

  it("catches a change that began shortly before the period", () => {
    const shift = {
      group: "evening",
      startIndex: 80,
      notDoneRate: 0.5,
    } as const;
    expect(rate(shift, (r) => r.group === "evening")).toBeGreaterThanOrEqual(
      0.9,
    );
  });

  it("does not report a change that is older than one period length", () => {
    const shift = {
      group: "evening",
      startIndex: 40,
      notDoneRate: 0.5,
    } as const;
    expect(rate(shift, () => true)).toBeLessThanOrEqual(0.06);
  });

  it("reports counts, a direction and the entries from the start day on", () => {
    const { period, baseline } = generateHistory({
      seed: 5,
      ...DEFAULT_HISTORY,
      shift: { group: "evening", startIndex: 95, notDoneRate: 0.6 },
    });
    const [top] = findChangePoints(period, baseline);
    expect(top.group).toBe("evening");
    expect(top.pointsDifference).toBeGreaterThanOrEqual(10);
    expect(top.after.notDone).toBe(top.entryIds.length);
    expect(top.before.days + top.after.days).toBe(104);
  });

  it("shows nothing when there are too few recorded days", () => {
    const { period, baseline } = generateHistory({
      seed: 5,
      ...DEFAULT_HISTORY,
      baselineDays: 2,
      periodDays: 5,
      shift: { group: "evening", startIndex: 4, notDoneRate: 0.9 },
    });
    expect(findChangePoints(period, baseline)).toEqual([]);
  });
});

describe("capPerSection", () => {
  const p = (name: string, pointsDifference: number) => ({
    name,
    pointsDifference,
  });
  it("keeps the largest differences, at most N per section, in order", () => {
    const list = [p("a", 12), p("b", -30), p("c", 20), p("d", 40), p("e", 11)];
    const section = (x: { name: string }) =>
      ["a", "b", "c"].includes(x.name) ? "one" : "two";
    expect(capPerSection(list, section, 2).map((x) => x.name)).toEqual([
      "d",
      "b",
      "c",
      "e",
    ]);
  });
  it("does not change the input list", () => {
    const list = [p("a", 1), p("b", 5)];
    capPerSection(list, () => "s", 1);
    expect(list.map((x) => x.name)).toEqual(["a", "b"]);
  });
});
