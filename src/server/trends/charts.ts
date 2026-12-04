import type { TimeBandKey } from "@/content/progress-labels";
import type { WeekFacts } from "./facts";

/**
 * The numbers behind the Trends charts, worked out by code from the same facts as the sentences.
 * Nothing here is a score, a stage or a ranking: every mark is one day (or one part of a day) and
 * says only what was recorded. Medication tasks are left out of every chart (S-4). Plain data, no
 * names and no free text, so it is safe to pass to the browser.
 */
export type DayMark = "steady" | "less" | "none";
export type TaskMark = "c" | "x" | "n";

export type ChartDay = {
  /** YYYY-MM-DD in the circle's time zone. */
  day: string;
  /** One letter for the chart axis: M T W T F S S. */
  letter: string;
  /** "Fri, Nov 27", for the written label. */
  label: string;
};

export type ChartData = {
  days: ChartDay[];
  /** Per part of the day, one mark per day (same order as `days`). */
  strip: Record<TimeBandKey, DayMark[]>;
  /** Tasks completed and not completed per day (task-days, so one task counts once a day). */
  daily: { completed: number; incomplete: number }[];
  /** Good moments per day. */
  goodPerDay: number[];
  /** One mark per day for each task, by task key. */
  taskStrips: Record<string, TaskMark[]>;
  /** A day with at least 3 tasks recorded and none completed; null when there is none. */
  noneCompletedDay: string | null;
};

const BANDS: TimeBandKey[] = ["morning", "afternoon", "evening"];
const NONE_COMPLETED_MIN_TASKS = 3;

function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`).getTime();
  while (d.getTime() <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function buildChartData(facts: WeekFacts): ChartData {
  const days = daysBetween(facts.period.from, facts.period.to).map(
    (day): ChartDay => {
      const d = new Date(`${day}T00:00:00Z`);
      return {
        day,
        letter: WEEKDAY.format(d).charAt(0),
        label: WEEKDAY.format(d),
      };
    },
  );
  const at = new Map(days.map((d, i) => [d.day, i]));
  const n = days.length;
  const zeros = () => Array.from({ length: n }, () => 0);

  const tasks = facts.tasks.filter((t) => !t.medication);
  const completed = zeros();
  const incomplete = zeros();
  const taskStrips: Record<string, TaskMark[]> = {};
  const bandTaskDays = Object.fromEntries(
    BANDS.map((b) => [b, { done: zeros(), all: zeros() }]),
  ) as Record<TimeBandKey, { done: number[]; all: number[] }>;

  for (const t of tasks) {
    const marks: TaskMark[] = Array.from({ length: n }, () => "n");
    for (const d of t.days) {
      const i = at.get(d.day);
      if (i === undefined) continue;
      if (d.completed) {
        marks[i] = "c";
        completed[i]++;
      } else if (d.notDone) {
        marks[i] = "x";
        incomplete[i]++;
      } else continue;
      if (t.timeGroup) {
        bandTaskDays[t.timeGroup].all[i]++;
        if (d.completed) bandTaskDays[t.timeGroup].done[i]++;
      }
    }
    taskStrips[t.taskKey] = marks;
  }

  const hardBand = Object.fromEntries(BANDS.map((b) => [b, zeros()])) as Record<
    TimeBandKey,
    number[]
  >;
  const goodPerDay = zeros();
  for (const m of facts.moments) {
    const i = at.get(m.day);
    if (i === undefined) continue;
    if (m.kind === "hard") hardBand[m.timeGroup][i]++;
    if (m.kind === "good") goodPerDay[i]++;
  }

  // Per day and part of the day: nothing recorded is "none"; a hard moment, or half or fewer of
  // that part's tasks completed, is "less"; otherwise "steady". "Steady" is always read with its
  // definition on screen ("most tasks were completed and there were no hard moments").
  const strip = Object.fromEntries(
    BANDS.map((b) => [
      b,
      days.map((_, i): DayMark => {
        const { all, done } = bandTaskDays[b];
        if (all[i] === 0 && hardBand[b][i] === 0) return "none";
        if (hardBand[b][i] > 0) return "less";
        return done[i] * 2 <= all[i] ? "less" : "steady";
      }),
    ]),
  ) as Record<TimeBandKey, DayMark[]>;

  const noneIdx = days.findIndex(
    (_, i) =>
      completed[i] === 0 &&
      completed[i] + incomplete[i] >= NONE_COMPLETED_MIN_TASKS,
  );

  return {
    days,
    strip,
    daily: days.map((_, i) => ({
      completed: completed[i],
      incomplete: incomplete[i],
    })),
    goodPerDay,
    taskStrips,
    noneCompletedDay: noneIdx >= 0 ? days[noneIdx].label : null,
  };
}
