import "server-only";
import { periodPhrase } from "@/content/progress-labels";
import { weekdayOf } from "./claims";
import type { TimeGroup, WeekFacts } from "./facts";
import type { CodeFoundPattern, PatternSection } from "./pattern-section";

/**
 * The code-found patterns as the AI wording step sees them (exploration, draft R8.35 and R8.36 in
 * `docs/decisions/trends-baseline-and-detectors-draft.md`). Code found each pattern and checked
 * its numbers. The AI only words it, and the validator checks the wording (validate.ts). Nothing
 * here holds free text, names or a recorder, and the entry ids are limited to entries in the
 * period's facts, so every id can be shown as evidence (R8.2).
 *
 * The `basis` lines are plain facts built from the numbers, shown under the AI sentence. They are a
 * draft for Nishita.
 */

export type CodePatternRef = {
  /** "p1", "p2", ... in the order given. The only id the model may use for a pattern. */
  id: string;
  /** Where it shows: "went_well" (fewer not done) or "needs_change" (more not done). */
  section: "went_well" | "needs_change";
  kind:
    | "period_vs_earlier"
    | "change_over_time"
    | "after_hard_moment"
    | "unusual_day";
  /** The part of the day, or null for an unusual day. */
  timeGroup: TimeGroup | null;
  /** The weekday name of an unusual day, else null. */
  weekday: string | null;
  /** The date of an unusual day in words ("November 27"), else null, so "Friday" is not ambiguous. */
  dateWords: string | null;
  /** The day of the month of an unusual day, a number the sentence may use. */
  dayOfMonth: number | null;
  direction: "more_not_done" | "fewer_not_done";
  /** The task days in the group now (this period, or from the change on), and how many were not done. */
  now: { rows: number; notDone: number; percent: number };
  /** What it is compared with: the earlier days, the days before the change, or the other tasks. */
  before: { rows: number; notDone: number; percent: number };
  pointsDifference: number;
  /** For a change over time: the first day of the new level (YYYY-MM-DD). */
  startDay: string | null;
  /** The same day in words ("November 19"), so "starting Saturday" is not ambiguous. */
  startDateWords: string | null;
  /** Real entry ids, only those in the period's facts. */
  entryIds: string[];
  /** Plain lines that show how the pattern was found. */
  basis: string[];
  /** The only numbers the sentence may use. */
  numbers: number[];
};

const SECTION: Record<PatternSection, CodePatternRef["section"]> = {
  needsChange: "needs_change",
  wentWell: "went_well",
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "November 27" for a YYYY-MM-DD day (no time zone shift: the day is already the circle's day). */
const dateWords = (day: string) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "long",
    day: "numeric",
  }).format(new Date(`${day}T00:00:00Z`));
const dayOfMonth = (day: string) => Number(day.slice(8, 10));

function factEntryIdSet(facts: WeekFacts): Set<string> {
  return new Set([
    ...facts.tasks.flatMap((t) => t.days.flatMap((d) => d.entryIds)),
    ...facts.moments.map((m) => m.entryId),
  ]);
}

export function buildCodePatternRefs(
  facts: WeekFacts,
  merged: { section: PatternSection; pattern: CodeFoundPattern }[],
): CodePatternRef[] {
  const known = factEntryIdSet(facts);
  const refs: CodePatternRef[] = [];
  for (const { section, pattern: p } of merged) {
    const entryIds = [...new Set(p.entryIds)].filter((id) => known.has(id));
    // A pattern with no entry in this period has nothing to show as evidence.
    if (entryIds.length === 0) continue;
    if (p.kind === "unusualDay") {
      refs.push({
        id: `p${refs.length + 1}`,
        section: SECTION[section],
        kind: "unusual_day",
        timeGroup: null,
        weekday: weekdayOf(p.day),
        dateWords: dateWords(p.day),
        dayOfMonth: dayOfMonth(p.day),
        direction: p.pointsDifference > 0 ? "more_not_done" : "fewer_not_done",
        now: { rows: p.rows, notDone: p.notDone, percent: p.percent },
        before: { rows: 0, notDone: 0, percent: p.typicalPercent },
        pointsDifference: p.pointsDifference,
        startDay: null,
        startDateWords: null,
        entryIds,
        basis: [
          `${cap(weekdayOf(p.day))}, ${dateWords(p.day)}: ${p.notDone} of ${p.rows} tasks not done, against about ${p.typicalPercent}% on a usual day.`,
        ],
        numbers: [
          dayOfMonth(p.day),
          0,
          1,
          p.rows,
          p.notDone,
          p.percent,
          p.typicalPercent,
          Math.abs(p.pointsDifference),
        ],
      });
      continue;
    }
    const group = p.kind === "changePoint" ? p.group : (p.group as TimeGroup);
    const now =
      p.kind === "changePoint"
        ? {
            rows: p.after.rows,
            notDone: p.after.notDone,
            percent: p.afterPercent,
          }
        : {
            rows: p.period.rows,
            notDone: p.period.notDone,
            percent: p.periodPercent,
          };
    const before =
      p.kind === "changePoint"
        ? {
            rows: p.before.rows,
            notDone: p.before.notDone,
            percent: p.beforePercent,
          }
        : {
            rows: p.baseline.rows,
            notDone: p.baseline.notDone,
            percent: p.baselinePercent,
          };
    const kind: CodePatternRef["kind"] =
      p.kind === "changePoint"
        ? "change_over_time"
        : p.dimension === "hardEarlierInBand"
          ? "after_hard_moment"
          : "period_vs_earlier";
    const basis =
      kind === "change_over_time"
        ? [
            `${cap(group)}: about ${before.percent}% of tasks not done before ${dateWords((p as { startDay: string }).startDay)}, about ${now.percent}% from then on.`,
          ]
        : kind === "after_hard_moment"
          ? [
              `${cap(group)} tasks after a hard moment earlier that day: ${now.notDone} of ${now.rows} not done, against ${before.notDone} of ${before.rows} for the other ${group} tasks ${periodPhrase(facts.period.days)}.`,
            ]
          : [
              `${cap(group)}: ${now.notDone} of ${now.rows} tasks not done ${periodPhrase(facts.period.days)}, against ${before.notDone} of ${before.rows} in the weeks before.`,
            ];
    refs.push({
      id: `p${refs.length + 1}`,
      section: SECTION[section],
      kind,
      timeGroup: group,
      weekday: null,
      dateWords: null,
      dayOfMonth: null,
      direction: p.pointsDifference > 0 ? "more_not_done" : "fewer_not_done",
      now,
      before,
      pointsDifference: p.pointsDifference,
      startDay: p.kind === "changePoint" ? p.startDay : null,
      startDateWords: p.kind === "changePoint" ? dateWords(p.startDay) : null,
      entryIds,
      basis,
      numbers: [
        ...(p.kind === "changePoint" ? [dayOfMonth(p.startDay)] : []),
        0,
        1,
        now.rows,
        now.notDone,
        now.percent,
        before.rows,
        before.notDone,
        before.percent,
        Math.abs(p.pointsDifference),
      ],
    });
  }
  return refs;
}
