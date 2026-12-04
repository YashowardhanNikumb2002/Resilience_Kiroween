import "server-only";
import type { TimeGroup, WeekFacts } from "./facts";

/**
 * Code-found patterns for the Trends screen (exploration, draft R8.29 to R8.38 in
 * `docs/decisions/trends-baseline-and-detectors-draft.md`).
 *
 * Step 1, `buildFeatureRows`: one row per task per day, from the structured facts only. No free
 * text, no names and no recorder, and every row keeps the ids of its source entries (R8.2).
 * Step 2, `compareToBaseline`: a group-and-compare detector. For each group (a part of the day, or
 * "a hard moment earlier the same day") it compares the share of days a task was not done in the
 * period with the same share in the earlier days the circle recorded, and keeps only a difference
 * that has enough entries, is large enough, and passes a Benjamini-Hochberg false discovery rate
 * check across all groups compared. All numbers come from this code. Nothing here calls an AI, and nothing here says why.
 * Support level is never read, so nothing can add up to one number across tasks (R4.9).
 */

export type FeatureRow = {
  taskKey: string;
  day: string;
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number;
  timeGroup: TimeGroup | null;
  completed: boolean;
  notDone: boolean;
  /** A hard moment was recorded earlier the same day, in an earlier part of the day. */
  hardEarlier: boolean;
  entryIds: string[];
};

export type DetectOptions = {
  /** At least this many not-done entries behind a pattern (OI-8). */
  minPeriodEntries: number;
  /**
   * The not-done entries behind a pattern come from at least this many different days. One bad
   * day with several tasks not done is an unusual day (unusual-day.ts), not a pattern of a part
   * of the day: a live check on 2026-12-03 reported "mornings" from one such day.
   */
  minPeriodDays: number;
  /** At least this many rows in the group in the earlier days, so the baseline is steady. */
  minBaselineRows: number;
  /** Smallest difference in share, in percentage points (R8.11 uses 10). */
  minPointsDifference: number;
  /** False discovery rate for the Benjamini-Hochberg check across every comparison in a run. */
  alpha: number;
};

/** Proposals for Yash (open item 3 in the draft). */
export const DEFAULT_DETECT_OPTIONS: DetectOptions = {
  minPeriodEntries: 3,
  minPeriodDays: 3,
  minBaselineRows: 10,
  minPointsDifference: 10,
  alpha: 0.05,
};

/**
 * "timeGroup": a part of the day, period against the earlier days.
 * "hardEarlierInBand": inside one part of the day, tasks that came after a hard moment earlier the
 * same day, against the other tasks of that part of the day in the same period. Comparing inside
 * a part of the day keeps it from mirroring a pattern of that part of the day.
 */
export type GroupDimension = "timeGroup" | "hardEarlierInBand";

export type GroupDifference = {
  dimension: GroupDimension;
  /** The part of the day: "morning" | "afternoon" | "evening". */
  group: string;
  period: { rows: number; notDone: number };
  /** The rows compared with: the earlier days (timeGroup) or the same part of the day without an earlier hard moment (hardEarlierInBand). */
  baseline: { rows: number; notDone: number };
  /** Share of rows not done, in percent, rounded to a whole number. */
  periodPercent: number;
  baselinePercent: number;
  /** Period minus baseline, in percentage points. Positive means more not done in the period. */
  pointsDifference: number;
  pValue: number;
  /** The not-done entries in the period behind this pattern. */
  entryIds: string[];
};

const BAND_ORDER: Record<TimeGroup, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2,
};

function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function buildFeatureRows(facts: WeekFacts): FeatureRow[] {
  const earliestHard = new Map<string, number>();
  for (const m of facts.moments) {
    if (m.kind !== "hard") continue;
    const band = BAND_ORDER[m.timeGroup];
    const seen = earliestHard.get(m.day);
    if (seen === undefined || band < seen) earliestHard.set(m.day, band);
  }
  const rows: FeatureRow[] = [];
  for (const task of facts.tasks) {
    for (const d of task.days) {
      const hardBand = earliestHard.get(d.day);
      rows.push({
        taskKey: task.taskKey,
        day: d.day,
        weekday: weekdayOf(d.day),
        timeGroup: task.timeGroup,
        completed: d.completed,
        notDone: d.notDone,
        hardEarlier:
          hardBand !== undefined &&
          task.timeGroup !== null &&
          hardBand < BAND_ORDER[task.timeGroup],
        entryIds: d.entryIds,
      });
    }
  }
  return rows;
}

/** Standard normal CDF (Abramowitz and Stegun 7.1.26 for erf). */
function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 +
      t *
        (-0.284496736 +
          t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** Two-sided p-value of a two-proportion z-test. 1 when the test cannot be run. */
export function twoProportionPValue(
  x1: number,
  n1: number,
  x2: number,
  n2: number,
): number {
  if (n1 === 0 || n2 === 0) return 1;
  const pooled = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  if (se === 0) return 1;
  const z = (x1 / n1 - x2 / n2) / se;
  return 2 * (1 - normalCdf(Math.abs(z)));
}

type GroupSpec = {
  dimension: GroupDimension;
  group: TimeGroup;
  /** The rows in the group, and the rows they are compared with. */
  split: (
    period: FeatureRow[],
    baseline: FeatureRow[],
  ) => { target: FeatureRow[]; other: FeatureRow[] };
};

const BANDS = ["morning", "afternoon", "evening"] as const;
// A task can only follow an earlier hard moment from the second part of the day on.
const GROUPS: GroupSpec[] = [
  ...BANDS.map((band): GroupSpec => ({
    dimension: "timeGroup",
    group: band,
    split: (period, baseline) => ({
      target: period.filter((r) => r.timeGroup === band),
      other: baseline.filter((r) => r.timeGroup === band),
    }),
  })),
  ...(["afternoon", "evening"] as const).map((band): GroupSpec => ({
    dimension: "hardEarlierInBand",
    group: band,
    split: (period) => ({
      target: period.filter((r) => r.timeGroup === band && r.hardEarlier),
      other: period.filter((r) => r.timeGroup === band && !r.hardEarlier),
    }),
  })),
];
function tally(rows: FeatureRow[]) {
  return { rows: rows.length, notDone: rows.filter((r) => r.notDone).length };
}

/**
 * Benjamini-Hochberg: which of `pValues` stay significant when the false discovery rate is held
 * at `q` across all of them. Sort ascending, find the largest rank k with p(k) <= k / m * q, and
 * keep every p-value of rank k or lower. A p-value of 1 (a comparison that could not be run)
 * still counts in m, so skipping a weak group never makes the others easier to pass.
 */
export function benjaminiHochberg(pValues: number[], q: number): boolean[] {
  const m = pValues.length;
  const order = pValues
    .map((p, index) => ({ p, index }))
    .sort((a, b) => a.p - b.p);
  let cutoff = 0;
  order.forEach(({ p }, i) => {
    if (p <= ((i + 1) / m) * q) cutoff = i + 1;
  });
  const keep = new Array<boolean>(m).fill(false);
  for (let i = 0; i < cutoff; i++) keep[order[i].index] = true;
  return keep;
}

/**
 * Compares each group in `period` with the same group in `baseline` (the circle's earlier
 * recorded days, never the period itself). Returns the differences that pass every filter,
 * largest first. Every group is one comparison in the run: a group with too little data counts
 * with a p-value of 1, and the Benjamini-Hochberg step runs over all of them before the size
 * filter, so the size filter does not shrink the number of comparisons.
 */
export function compareToBaseline(
  period: FeatureRow[],
  baseline: FeatureRow[],
  options: DetectOptions = DEFAULT_DETECT_OPTIONS,
): GroupDifference[] {
  const candidates = GROUPS.map((spec) => {
    const { target: inPeriod, other } = spec.split(period, baseline);
    const p = tally(inPeriod);
    const b = tally(other);
    const notDoneDays = new Set(
      inPeriod.filter((r) => r.notDone).map((r) => r.day),
    ).size;
    const testable =
      p.notDone >= options.minPeriodEntries &&
      notDoneDays >= options.minPeriodDays &&
      b.rows >= options.minBaselineRows;
    const periodShare = p.rows === 0 ? 0 : p.notDone / p.rows;
    const baselineShare = b.rows === 0 ? 0 : b.notDone / b.rows;
    return {
      spec,
      inPeriod,
      p,
      b,
      testable,
      periodShare,
      baselineShare,
      points: Math.round((periodShare - baselineShare) * 100),
      pValue: testable
        ? twoProportionPValue(p.notDone, p.rows, b.notDone, b.rows)
        : 1,
    };
  });
  const significant = benjaminiHochberg(
    candidates.map((c) => c.pValue),
    options.alpha,
  );
  const kept: GroupDifference[] = [];
  candidates.forEach((c, i) => {
    if (!c.testable || !significant[i]) return;
    if (Math.abs(c.points) < options.minPointsDifference) return;
    kept.push({
      dimension: c.spec.dimension,
      group: c.spec.group,
      period: c.p,
      baseline: c.b,
      periodPercent: Math.round(c.periodShare * 100),
      baselinePercent: Math.round(c.baselineShare * 100),
      pointsDifference: c.points,
      pValue: c.pValue,
      entryIds: c.inPeriod.filter((r) => r.notDone).flatMap((r) => r.entryIds),
    });
  });
  return kept.sort(
    (a, b) => Math.abs(b.pointsDifference) - Math.abs(a.pointsDifference),
  );
}
