import "server-only";
import {
  benjaminiHochberg,
  DEFAULT_DETECT_OPTIONS,
  twoProportionPValue,
  type DetectOptions,
  type FeatureRow,
} from "./detect";
import type { TimeGroup } from "./facts";

/**
 * Change in level over time (exploration, draft R8.31 (b) and R8.33 in
 * `docs/decisions/trends-baseline-and-detectors-draft.md`).
 *
 * For each part of the day it looks at the share of task rows not done on each recorded day, over
 * the earlier days and the period together, and finds the one day where the share before and the
 * share from that day on differ the most. It keeps that change only when it is large enough, has
 * enough entries, is still statistically clear after allowing for the many days it could have
 * split on and for the three parts of the day (Benjamini-Hochberg), and began inside the period or
 * within one period length before it. An older change is not news, so it is not reported.
 *
 * All numbers come from this code. Nothing here calls an AI, says why, or reads support level.
 */

export type ChangePointOptions = DetectOptions & {
  /** At least this many recorded days on each side of the split. */
  minSegmentDays: number;
};

/** Proposals for Yash (open item 3 in the draft). */
export const DEFAULT_CHANGE_POINT_OPTIONS: ChangePointOptions = {
  ...DEFAULT_DETECT_OPTIONS,
  minSegmentDays: 7,
};

export type ChangePoint = {
  group: TimeGroup;
  /** The first day of the "after" segment (YYYY-MM-DD). */
  startDay: string;
  before: { days: number; rows: number; notDone: number };
  after: { days: number; rows: number; notDone: number };
  beforePercent: number;
  afterPercent: number;
  /** After minus before, in percentage points. Positive means more not done from the start day. */
  pointsDifference: number;
  /** Corrected for the number of days tried as a split, before the cross-group correction. */
  pValue: number;
  /** The not-done entries from the start day on, behind this pattern. */
  entryIds: string[];
};

type DayTotals = { day: string; rows: number; notDone: number; ids: string[] };

function byDay(rows: FeatureRow[]): DayTotals[] {
  const map = new Map<string, DayTotals>();
  for (const r of rows) {
    const t = map.get(r.day) ?? { day: r.day, rows: 0, notDone: 0, ids: [] };
    t.rows += 1;
    if (r.notDone) {
      t.notDone += 1;
      t.ids.push(...r.entryIds);
    }
    map.set(r.day, t);
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

function dayNumber(day: string): number {
  return Math.round(new Date(`${day}T00:00:00Z`).getTime() / 86_400_000);
}

const BANDS: TimeGroup[] = ["morning", "afternoon", "evening"];

/**
 * `period` and `baseline` are the feature rows of the selected period and of the earlier days
 * (never overlapping). Returns the changes that pass every filter, largest first.
 */
export function findChangePoints(
  period: FeatureRow[],
  baseline: FeatureRow[],
  options: ChangePointOptions = DEFAULT_CHANGE_POINT_OPTIONS,
): ChangePoint[] {
  if (period.length === 0) return [];
  const periodDays = period.map((r) => dayNumber(r.day));
  const periodFirst = Math.min(...periodDays);
  const periodLength = Math.max(...periodDays) - periodFirst + 1;
  // A change that began before this day is older than one period length: not reported.
  const recentFrom = periodFirst - periodLength;

  type Best = {
    group: TimeGroup;
    days: DayTotals[];
    split: number;
    pValue: number;
  };
  const found = BANDS.map((group): Best => {
    const days = byDay(
      [...baseline, ...period].filter((r) => r.timeGroup === group),
    );
    const min = options.minSegmentDays;
    let bestP = 1;
    let bestSplit = -1;
    // Running totals, so each split is one comparison of two sums.
    const total = days.reduce(
      (a, d) => ({ rows: a.rows + d.rows, notDone: a.notDone + d.notDone }),
      { rows: 0, notDone: 0 },
    );
    let beforeRows = 0;
    let beforeNotDone = 0;
    let tried = 0;
    for (let k = 0; k < days.length; k++) {
      if (k >= min && days.length - k >= min) {
        tried += 1;
        const p = twoProportionPValue(
          total.notDone - beforeNotDone,
          total.rows - beforeRows,
          beforeNotDone,
          beforeRows,
        );
        if (p < bestP) {
          bestP = p;
          bestSplit = k;
        }
      }
      beforeRows += days[k].rows;
      beforeNotDone += days[k].notDone;
    }
    // Choosing the best of `tried` splits: Bonferroni over the splits.
    return {
      group,
      days,
      split: bestSplit,
      pValue: tried === 0 ? 1 : Math.min(1, bestP * tried),
    };
  });

  const significant = benjaminiHochberg(
    found.map((f) => (f.split < 0 ? 1 : f.pValue)),
    options.alpha,
  );
  const kept: ChangePoint[] = [];
  found.forEach((f, i) => {
    if (f.split < 0 || !significant[i]) return;
    const beforeDays = f.days.slice(0, f.split);
    const afterDays = f.days.slice(f.split);
    const sum = (list: DayTotals[]) => ({
      days: list.length,
      rows: list.reduce((a, d) => a + d.rows, 0),
      notDone: list.reduce((a, d) => a + d.notDone, 0),
    });
    const before = sum(beforeDays);
    const after = sum(afterDays);
    const beforeShare = before.notDone / before.rows;
    const afterShare = after.notDone / after.rows;
    const points = Math.round((afterShare - beforeShare) * 100);
    if (Math.abs(points) < options.minPointsDifference) return;
    // The side with the larger share needs enough not-done entries behind it (OI-8).
    const larger = afterShare >= beforeShare ? after : before;
    if (larger.notDone < options.minPeriodEntries) return;
    const startDay = afterDays[0].day;
    if (dayNumber(startDay) < recentFrom) return;
    kept.push({
      group: f.group,
      startDay,
      before,
      after,
      beforePercent: Math.round(beforeShare * 100),
      afterPercent: Math.round(afterShare * 100),
      pointsDifference: points,
      pValue: f.pValue,
      entryIds: afterDays.flatMap((d) => d.ids),
    });
  });
  return kept.sort(
    (a, b) => Math.abs(b.pointsDifference) - Math.abs(a.pointsDifference),
  );
}

/**
 * The first `perSection` patterns of each section, largest difference first. `sectionOf` says
 * which section a pattern belongs to (R8.27); the wording and the section rules are decided
 * elsewhere, so this only ranks and cuts. Never ranks the person (R8.5).
 */
export function capPerSection<T extends { pointsDifference: number }>(
  patterns: T[],
  sectionOf: (pattern: T) => string,
  perSection = 2,
  /** The order to keep in. Default: largest difference first. */
  order: (a: T, b: T) => number = (a, b) =>
    Math.abs(b.pointsDifference) - Math.abs(a.pointsDifference),
): T[] {
  const count = new Map<string, number>();
  return [...patterns].sort(order).filter((p) => {
    const s = sectionOf(p);
    const n = count.get(s) ?? 0;
    count.set(s, n + 1);
    return n < perSection;
  });
}
