/**
 * Exploration, 2026-12-03: which section a code-found pattern belongs to, and the merge of both
 * detectors (pattern-section.ts). Fictional numbers only.
 */
import { describe, expect, it } from "vitest";
import type { ChangePoint } from "./change-point";
import type { GroupDifference } from "./detect";
import { mergeCodeFoundPatterns, sectionOfPattern } from "./pattern-section";

const diff = (
  dimension: GroupDifference["dimension"],
  group: string,
  pointsDifference: number,
): GroupDifference => ({
  dimension,
  group,
  period: { rows: 40, notDone: 20 },
  baseline: { rows: 200, notDone: 30 },
  periodPercent: 50,
  baselinePercent: 15,
  pointsDifference,
  pValue: 0.001,
  entryIds: ["a"],
});
const change = (
  group: ChangePoint["group"],
  pointsDifference: number,
): ChangePoint => ({
  group,
  startDay: "2026-12-01",
  before: { days: 90, rows: 270, notDone: 40 },
  after: { days: 14, rows: 42, notDone: 20 },
  beforePercent: 15,
  afterPercent: 48,
  pointsDifference,
  pValue: 0.001,
  entryIds: ["b"],
});

describe("sectionOfPattern", () => {
  it("puts more not done in 'What might need a change' and fewer in 'What went well'", () => {
    expect(sectionOfPattern({ pointsDifference: 12 })).toBe("needsChange");
    expect(sectionOfPattern({ pointsDifference: -12 })).toBe("wentWell");
  });
});

describe("mergeCodeFoundPatterns", () => {
  it("shows a part of the day once when both detectors report it, keeping the larger difference", () => {
    const out = mergeCodeFoundPatterns(
      [diff("timeGroup", "evening", 30)],
      [change("evening", 33)],
    );
    expect(out).toHaveLength(1);
    expect(out[0].pattern.kind).toBe("changePoint");
    const other = mergeCodeFoundPatterns(
      [diff("timeGroup", "evening", 35)],
      [change("evening", 33)],
    );
    expect(other[0].pattern.kind).toBe("groupDifference");
  });

  it("never merges 'a hard moment earlier' with a part of the day", () => {
    const out = mergeCodeFoundPatterns(
      [
        diff("timeGroup", "afternoon", 30),
        diff("hardEarlierInBand", "afternoon", 25),
      ],
      [],
    );
    expect(out).toHaveLength(2);
  });

  it("does not merge a rise with a fall in the same part of the day", () => {
    const out = mergeCodeFoundPatterns(
      [diff("timeGroup", "morning", 20)],
      [change("morning", -20)],
    );
    expect(out.map((o) => o.section).sort()).toEqual([
      "needsChange",
      "wentWell",
    ]);
  });

  it("keeps at most 2 per section, so falls cannot push out a rise", () => {
    const out = mergeCodeFoundPatterns(
      [
        diff("timeGroup", "morning", -40),
        diff("timeGroup", "afternoon", -35),
        diff("timeGroup", "evening", -30),
        diff("hardEarlierInBand", "afternoon", 11),
      ],
      [],
    );
    const wentWell = out.filter((o) => o.section === "wentWell");
    const needs = out.filter((o) => o.section === "needsChange");
    expect(wentWell).toHaveLength(2);
    expect(needs).toHaveLength(1);
    expect(needs[0].pattern.pointsDifference).toBe(11);
  });

  it("returns nothing when there is nothing", () => {
    expect(mergeCodeFoundPatterns([], [])).toEqual([]);
  });
});

describe("mergeCodeFoundPatterns with an unusual day", () => {
  const unusual = {
    day: "2026-12-02",
    weekday: 3,
    rows: 10,
    notDone: 7,
    percent: 70,
    typicalPercent: 15,
    pointsDifference: 55,
    zScore: 4,
    pValue: 0.0001,
    entryIds: ["u1"],
  };
  it("places a rise in 'What might need a change' and a fall in 'What went well', as one pattern per day", () => {
    const out = mergeCodeFoundPatterns([], [], 2, [
      unusual,
      { ...unusual, day: "2026-12-04", pointsDifference: -40 },
    ]);
    expect(out.map((o) => o.section).sort()).toEqual([
      "needsChange",
      "wentWell",
    ]);
  });
  it("counts toward the limit of 2 per section", () => {
    const out = mergeCodeFoundPatterns(
      [diff("timeGroup", "morning", 30)],
      [],
      2,
      [unusual, { ...unusual, day: "2026-12-03", pointsDifference: 20 }],
    );
    expect(out.filter((o) => o.section === "needsChange")).toHaveLength(2);
    expect(out[0].pattern.pointsDifference).toBe(55);
  });
});

describe("which patterns survive the cap", () => {
  const day = (d: string, pointsDifference: number) => ({
    day: d,
    weekday: 3,
    rows: 10,
    notDone: 8,
    percent: 80,
    typicalPercent: 15,
    pointsDifference,
    zScore: 4,
    pValue: 0.00001,
    entryIds: [`u-${d}`],
  });
  it("keeps a broad pattern with strong evidence over single days with larger point differences", () => {
    // From a live check: two unusual days (83 and 43 points) pushed out an afternoon pattern.
    const broad = { ...diff("timeGroup", "afternoon", 28), pValue: 1e-9 };
    const out = mergeCodeFoundPatterns([broad], [], 2, [
      day("2026-12-02", 83),
      day("2026-12-03", 43),
    ]);
    const kept = out.filter((o) => o.section === "needsChange");
    expect(kept).toHaveLength(2);
    expect(kept[0].pattern.kind).toBe("groupDifference");
    expect(kept[1].pattern.pointsDifference).toBe(83);
  });
});
