import "server-only";
import {
  benjaminiHochberg,
  DEFAULT_DETECT_OPTIONS,
  type DetectOptions,
  type FeatureRow,
} from "./detect";

/**
 * An unusual day (exploration, draft R8.31 (c) in
 * `docs/decisions/trends-baseline-and-detectors-draft.md`).
 *
 * For each day of the period it takes the number of task rows not done and asks how likely a day
 * that extreme is at the usual share of the earlier days. The p-value is the larger of two
 * answers: the exact binomial tail for that many rows (right for small days, where a normal
 * approximation is too generous), and a normal test against how much the daily share really moves
 * in the earlier days (right when days cluster more than chance). A day is kept when that
 * p-value passes a Benjamini-Hochberg check across the days of the period, the day differs by at
 * least the minimum number of points, and it has enough rows. A rise needs enough not-done entries behind it. All numbers come
 * from this code. It does not say why a day was different, and it never reads support level.
 */

export type UnusualDayOptions = DetectOptions & {
  /** At least this many earlier recorded days to learn what a usual day looks like. */
  minBaselineDays: number;
  /** A day with fewer task rows than this is not judged. */
  minRowsPerDay: number;
  /** The daily spread is never taken below this share, so a very steady history is not over-trusted. */
  minSpread: number;
};

/** Proposals for Yash (open item 3 in the draft). */
export const DEFAULT_UNUSUAL_DAY_OPTIONS: UnusualDayOptions = {
  ...DEFAULT_DETECT_OPTIONS,
  minBaselineDays: 14,
  minRowsPerDay: 5,
  minSpread: 0.05,
};

export type UnusualDay = {
  day: string;
  /** 0 = Sunday ... 6 = Saturday. */
  weekday: number;
  rows: number;
  notDone: number;
  /** Share of rows not done that day, in percent. */
  percent: number;
  /** The usual daily share in the earlier days, in percent. */
  typicalPercent: number;
  /** That day minus the usual share, in percentage points. Positive means more not done. */
  pointsDifference: number;
  zScore: number;
  pValue: number;
  /** The not-done entries of the day for a rise, the entries of the day that went ahead for a fall. */
  entryIds: string[];
};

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

/** log of n! by summing logs; days have a few dozen task rows at most. */
function logFactorial(n: number): number {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
}

/** P(X = k) for X ~ Binomial(n, p), 0 < p < 1. */
function binomialPmf(k: number, n: number, p: number): number {
  return Math.exp(
    logFactorial(n) -
      logFactorial(k) -
      logFactorial(n - k) +
      k * Math.log(p) +
      (n - k) * Math.log(1 - p),
  );
}

/** Two-sided exact binomial p-value: twice the smaller tail, at most 1. */
export function binomialTwoSidedPValue(
  x: number,
  n: number,
  p: number,
): number {
  let upper = 0;
  let lower = 0;
  for (let k = 0; k <= n; k++) {
    const pmf = binomialPmf(k, n, p);
    if (k >= x) upper += pmf;
    if (k <= x) lower += pmf;
  }
  return Math.min(1, 2 * Math.min(upper, lower));
}

function byDay(rows: FeatureRow[]): Map<string, FeatureRow[]> {
  const map = new Map<string, FeatureRow[]>();
  for (const r of rows) map.set(r.day, [...(map.get(r.day) ?? []), r]);
  return map;
}

const share = (rows: FeatureRow[]) =>
  rows.filter((r) => r.notDone).length / rows.length;

/**
 * `period` and `baseline` are the feature rows of the selected period and of the earlier days
 * (never overlapping). Returns the unusual days that pass every filter, largest difference first.
 */
export function findUnusualDays(
  period: FeatureRow[],
  baseline: FeatureRow[],
  options: UnusualDayOptions = DEFAULT_UNUSUAL_DAY_OPTIONS,
): UnusualDay[] {
  const usual = [...byDay(baseline).values()]
    .filter((rows) => rows.length >= options.minRowsPerDay)
    .map(share);
  if (usual.length < options.minBaselineDays) return [];
  const mean = usual.reduce((a, b) => a + b, 0) / usual.length;
  const variance =
    usual.reduce((a, b) => a + (b - mean) ** 2, 0) / (usual.length - 1);
  const spread = Math.max(Math.sqrt(variance), options.minSpread);

  const days = [...byDay(period).entries()]
    .filter(([, rows]) => rows.length >= options.minRowsPerDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, rows]) => {
      const s = share(rows);
      const z = (s - mean) / spread;
      const x = rows.filter((r) => r.notDone).length;
      const usualShare = Math.min(0.99, Math.max(0.01, mean));
      return {
        day,
        rows,
        share: s,
        z,
        p: Math.max(
          binomialTwoSidedPValue(x, rows.length, usualShare),
          2 * (1 - normalCdf(Math.abs(z))),
        ),
      };
    });
  const significant = benjaminiHochberg(
    days.map((d) => d.p),
    options.alpha,
  );
  const kept: UnusualDay[] = [];
  days.forEach((d, i) => {
    if (!significant[i]) return;
    const points = Math.round((d.share - mean) * 100);
    if (Math.abs(points) < options.minPointsDifference) return;
    const notDone = d.rows.filter((r) => r.notDone).length;
    // A rise needs enough not-done entries behind it (OI-8).
    if (points > 0 && notDone < options.minPeriodEntries) return;
    const evidence =
      points > 0
        ? d.rows.filter((r) => r.notDone)
        : d.rows.filter((r) => r.completed);
    if (evidence.length === 0) return;
    kept.push({
      day: d.day,
      weekday: d.rows[0].weekday,
      rows: d.rows.length,
      notDone,
      percent: Math.round(d.share * 100),
      typicalPercent: Math.round(mean * 100),
      pointsDifference: points,
      zScore: Math.round(d.z * 100) / 100,
      pValue: d.p,
      entryIds: evidence.flatMap((r) => r.entryIds),
    });
  });
  return kept.sort(
    (a, b) => Math.abs(b.pointsDifference) - Math.abs(a.pointsDifference),
  );
}
