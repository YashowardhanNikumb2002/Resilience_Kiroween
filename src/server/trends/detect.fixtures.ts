import type { TimeGroup } from "./facts";
import type { FeatureRow } from "./detect";

/**
 * Generated, fictional history for testing the detectors (exploration, see
 * `docs/decisions/trends-baseline-and-detectors-kt.md`, item 7). It writes feature rows
 * directly, so no database and no demo seed is touched. The same `seed` always gives the same
 * rows, so a test result never changes between runs. No real data, no names, no free text.
 *
 * The routine has 10 tasks (4 morning, 3 afternoon, 3 evening), like the demo routine. Each task
 * has one row per day. Every row is "not done" with probability `base`, except the rows in
 * `planted`, which use their own probability. A hard moment is recorded earlier on `hardRate` of
 * the days, independent of everything else, so it must never show as a pattern.
 */

/** A small seeded random number generator (mulberry32), so results repeat exactly. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROUTINE: TimeGroup[] = [
  "morning",
  "morning",
  "morning",
  "morning",
  "afternoon",
  "afternoon",
  "afternoon",
  "evening",
  "evening",
  "evening",
];
const BAND_ORDER: Record<TimeGroup, number> = {
  morning: 0,
  afternoon: 1,
  evening: 2,
};

export type HistoryOptions = {
  seed: number;
  /** Recorded days before the period (the baseline). */
  baselineDays: number;
  /** Days in the period. */
  periodDays: number;
  /** Probability a task is not done, everywhere unless planted. */
  base: number;
  /** A different not-done probability for one part of the day, in the period only. */
  planted?: { group: TimeGroup; notDoneRate: number };
  /** One day (index 0 is the first baseline day) where every task has this not-done probability. */
  badDay?: { index: number; notDoneRate: number };
  /** From day index `startIndex` (0 is the first baseline day) to the end: a new not-done rate for one part of the day. */
  shift?: { group: TimeGroup; startIndex: number; notDoneRate: number };
  /** In the period only: the not-done probability of a task that follows a hard moment that day. */
  plantedAfterHard?: number;
  /** Share of days with a hard moment earlier in the day. */
  hardRate: number;
};

export const DEFAULT_HISTORY: Omit<HistoryOptions, "seed"> = {
  baselineDays: 90,
  periodDays: 14,
  base: 0.15,
  hardRate: 0.2,
};

function dayString(index: number): string {
  const d = new Date(Date.UTC(2026, 8, 1));
  d.setUTCDate(d.getUTCDate() + index);
  return d.toISOString().slice(0, 10);
}

/** `baseline` is the earlier days and `period` the last `periodDays`, each as feature rows. */
export function generateHistory(options: HistoryOptions): {
  baseline: FeatureRow[];
  period: FeatureRow[];
} {
  const random = seededRandom(options.seed);
  const baseline: FeatureRow[] = [];
  const period: FeatureRow[] = [];
  const total = options.baselineDays + options.periodDays;
  for (let i = 0; i < total; i++) {
    const inPeriod = i >= options.baselineDays;
    const day = dayString(i);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    // The hard moment is a property of the day, in the morning, so later tasks have it earlier.
    const hardBand = random() < options.hardRate ? 0 : null;
    ROUTINE.forEach((group, t) => {
      const hardEarlier = hardBand !== null && hardBand < BAND_ORDER[group];
      let rate =
        inPeriod && options.planted?.group === group
          ? options.planted.notDoneRate
          : options.base;
      if (options.badDay?.index === i) rate = options.badDay.notDoneRate;
      if (options.shift?.group === group && i >= options.shift.startIndex)
        rate = options.shift.notDoneRate;
      if (inPeriod && hardEarlier && options.plantedAfterHard !== undefined)
        rate = options.plantedAfterHard;
      const notDone = random() < rate;
      (inPeriod ? period : baseline).push({
        taskKey: `task_${t + 1}`,
        day,
        weekday,
        timeGroup: group,
        completed: !notDone,
        notDone,
        hardEarlier,
        entryIds: [`fixture-${i}-${t}`],
      });
    });
  }
  return { baseline, period };
}
