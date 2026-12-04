import "server-only";
import { periodWords } from "@/content/progress-labels";
import { weekdayOf } from "./claims";
import type { CodePatternRef } from "./code-patterns";
import type { WeekFacts } from "./facts";
import type { NeedsChangeSelection } from "./select";
import { timeBands, busiestBand, type TrendSections } from "./sections";

/**
 * What the AI week summary may send to the model (task 5.3, R8.20, data option A).
 *
 * Only structured facts the viewer may already read: task statuses and support level per task
 * and day, carried-over state, "What got in the way" choices, moment tags, times and outcomes,
 * and the ids and titles of approved library cards. Never free text, names, the profile quote or
 * check-ins. Never who recorded an entry: no `recorded_by` and no caregiver role key, so the model
 * cannot compare or name caregivers (R8.20, R8.25). The facts keep the role keys for the fixed
 * version and the evidence drawers; they stop here. The person is `{person}`, tasks are
 * `task_<n>` keys.
 *
 * Compact form (prompt v6), because a 14-day period was 43.5k characters:
 * - Entries are short keys `e1`, `e2`, ... in the order they appear here. The database ids never
 *   go out; `entryIds` maps a key back (`entryIds[n - 1]` is `e<n>`), and `resolveEntryIds()`
 *   turns the keys in an answer back into ids before the validator sees it.
 * - Days are keys `d1`, `d2`, ... defined once in `days` with the date and weekday.
 * - A task day and a moment are tuples, with the columns in TASK_DAY_COLUMNS and
 *   MOMENT_COLUMNS (the prompt names them from these constants, so the two cannot drift).
 * - A task's part of the day and its no-suggestion flag are sent once per task, not per day.
 *
 * Every field is copied by name here, never spread, so a field added to the facts later does not
 * reach the model until someone adds it to this file in a reviewed pull request.
 */
export type ApprovedCardRef = { id: string; title: string };
export type WentWellCandidate = { key: string; entry_ids: string[] };
export type NeedsChangeCandidate = {
  task_key: string;
  not_done_days: number;
  recorded_days: number;
  completed_days: number;
  still_open: boolean;
  no_suggestion: boolean;
  /** A meal or rest: the model writes the one fixed form of sentence for it. */
  time_bound: boolean;
  reasons: string[];
  entry_ids: string[];
};
/** The task states of a day, as claim `status` values (claims.ts, TASK_STATES). */
export type TaskDayState = "completed" | "not_done" | "own_choice";
export const TASK_DAY_COLUMNS = [
  "day",
  "status",
  "support_level",
  "not_done_choices",
  "entry_ids",
] as const;
export type TaskDayTuple = [
  day: string,
  status: TaskDayState[],
  support_level: string | null,
  not_done_choices: string[],
  entry_ids: string[],
];
export const MOMENT_COLUMNS = [
  "entry_id",
  "day",
  "time",
  "time_group",
  "kind",
  "tag_keys",
  "outcome",
  "tip_tried",
] as const;
export type MomentTuple = [
  entry_id: string,
  day: string,
  /** Local time "HH:MM" in the circle's time zone. */
  time: string,
  time_group: string,
  kind: string,
  tag_keys: string[],
  outcome: string | null,
  tip_tried: boolean,
];
/** One code-found pattern as sent: code verified every number; the model only words it. */
export type CodePatternRequest = {
  id: string;
  section: string;
  kind: string;
  time_group: string | null;
  /** The weekday of an unusual day, else null. */
  weekday: string | null;
  /** The date of an unusual day in words ("November 27"), else null. */
  date: string | null;
  direction: string;
  now: { task_days: number; not_done: number; percent: number };
  before: { task_days: number; not_done: number; percent: number };
  points_difference: number;
  /** The weekday the new level began, for a change over time. */
  started_weekday: string | null;
  /** The date the new level began in words ("November 19"), for a change over time. */
  started_date: string | null;
  entry_ids: string[];
};
export type WeekSummaryFacts = {
  period: {
    from: string;
    to: string;
    days: number;
    /** The only words for the time span: "this week" or "the last 14 days" (never "period"). */
    words: string;
  };
  /** Day keys used in the tuples: `d1` is the first day of the period. */
  days: Record<string, { date: string; weekday: string }>;
  tasks: {
    task_key: string;
    time_group: string | null;
    no_suggestion: boolean;
    /** A medication task: never name it and never say how it went, except its own item. */
    medication: boolean;
    /** One tuple per recorded day, columns TASK_DAY_COLUMNS. */
    days: TaskDayTuple[];
  }[];
  /** One tuple per moment, columns MOMENT_COLUMNS. */
  moments: MomentTuple[];
  carried_over: {
    entry_id: string;
    task_key: string;
    open_at_end: boolean;
    no_suggestion: boolean;
    medication: boolean;
    reason_choices: string[];
  }[];
  /** Sections with fewer than the minimum entries are not worded (R8.9). */
  sections_with_enough_entries: string[];
  /** The items code picked for "What went well"; the model may word only these. */
  went_well_candidates: WentWellCandidate[];
  /** The items code picked for "What might need a change"; the model words each one (R8.16). */
  needs_change_items: NeedsChangeCandidate[];
  /**
   * Patterns that code found by comparing with the earlier days (draft R8.29 to R8.40). Empty
   * when there are none. The model words each one and may not change a number.
   */
  code_found_patterns: CodePatternRequest[];
  /** Counts per part of the day, from code; the model only words them (R8.17). */
  times_of_day: {
    bands: { group: string; good: number; hard: number; not_done: number }[];
    busiest: string | null;
  };
};
export type WeekSummaryRequest = {
  request: WeekSummaryFacts;
  /** The entry ids behind the short keys: `entryIds[n - 1]` is `e<n>`. Never sent. */
  entryIds: string[];
};

/** Every day of the period, from `from` to `to`, both included. */
function periodDays(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  // A guard against a broken period: a period is at most a few weeks.
  while (out.length < 400) {
    const day = d.toISOString().slice(0, 10);
    if (day > to) break;
    out.push(day);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export function buildWeekSummaryRequest(
  facts: WeekFacts,
  fixed: TrendSections,
  selection: NeedsChangeSelection[],
  codePatterns: CodePatternRef[] = [],
): WeekSummaryRequest {
  const entryIds: string[] = [];
  const keyOfEntry = new Map<string, string>();
  const e = (id: string) => {
    let key = keyOfEntry.get(id);
    if (!key) {
      entryIds.push(id);
      key = `e${entryIds.length}`;
      keyOfEntry.set(id, key);
    }
    return key;
  };
  const es = (ids: readonly string[]) => ids.map(e);

  const dayKey = new Map<string, string>();
  const days: WeekSummaryFacts["days"] = {};
  const dayList = [
    ...periodDays(facts.period.from, facts.period.to),
    // Days outside the period never reach the facts; kept here so no tuple is left without a key.
    ...facts.tasks.flatMap((t) => t.days.map((d) => d.day)),
    ...facts.moments.map((m) => m.day),
  ];
  for (const day of dayList) {
    if (dayKey.has(day)) continue;
    const key = `d${dayKey.size + 1}`;
    dayKey.set(day, key);
    days[key] = { date: day, weekday: weekdayOf(day) };
  }
  const d = (day: string) => dayKey.get(day)!;

  const { bands } = timeBands(facts);
  const request: WeekSummaryFacts = {
    period: {
      from: facts.period.from,
      to: facts.period.to,
      days: facts.period.days,
      words: periodWords(facts.period.days),
    },
    days,
    tasks: facts.tasks.map((t) => ({
      task_key: t.taskKey,
      time_group: t.timeGroup,
      no_suggestion: t.noSuggestion,
      medication: t.medication ?? false,
      days: t.days.map((day): TaskDayTuple => {
        const status: TaskDayState[] = [];
        if (day.completed) status.push("completed");
        if (day.notDone) status.push("not_done");
        if (day.ownChoice) status.push("own_choice");
        return [
          d(day.day),
          status,
          day.supportLevel,
          [...day.notDoneChoices],
          es(day.entryIds),
        ];
      }),
    })),
    moments: facts.moments.map((m): MomentTuple => [
      e(m.entryId),
      d(m.day),
      m.time,
      m.timeGroup,
      m.kind,
      [...m.tagKeys],
      m.outcome,
      m.tipTried,
    ]),
    carried_over: facts.carriedOver.map((c) => ({
      entry_id: e(c.entryId),
      task_key: c.taskKey,
      open_at_end: c.openAtEnd,
      no_suggestion: c.noSuggestion,
      medication: c.medication ?? false,
      reason_choices: [...c.reasonChoices],
    })),
    sections_with_enough_entries: (
      ["summary", "wentWell", "needsChange", "timesOfDay"] as const
    ).filter((k) => fixed[k].status === "ok"),
    went_well_candidates:
      fixed.wentWell.status === "ok"
        ? fixed.wentWell.items.map((i) => ({
            key: i.key,
            entry_ids: es(i.entryIds),
          }))
        : [],
    needs_change_items:
      fixed.needsChange.status === "ok"
        ? selection.map((s) => ({
            task_key: s.taskKey,
            not_done_days: s.notDoneDays,
            recorded_days: s.recordedDays,
            completed_days: s.completedDays,
            still_open: s.stillOpen,
            no_suggestion: s.noSuggestion,
            time_bound: s.timeBound ?? false,
            reasons: [...s.reasons],
            entry_ids: es(s.entryIds),
          }))
        : [],
    code_found_patterns: codePatterns.map((p) => ({
      id: p.id,
      section: p.section,
      kind: p.kind,
      time_group: p.timeGroup,
      weekday: p.weekday,
      date: p.dateWords,
      direction: p.direction,
      now: {
        task_days: p.now.rows,
        not_done: p.now.notDone,
        percent: p.now.percent,
      },
      before: {
        task_days: p.before.rows,
        not_done: p.before.notDone,
        percent: p.before.percent,
      },
      points_difference: Math.abs(p.pointsDifference),
      started_weekday: p.startDay ? weekdayOf(p.startDay) : null,
      started_date: p.startDateWords,
      entry_ids: es(p.entryIds),
    })),
    times_of_day: {
      bands: bands.map((b) => ({
        group: b.group,
        good: b.good,
        hard: b.hard,
        not_done: b.notDone,
      })),
      busiest: busiestBand(bands),
    },
  };
  return { request, entryIds };
}

const ENTRY_KEY = /^e([1-9][0-9]*)$/;
/** The lists in an answer that hold entry keys (went_well, needs_change and inferences items). */
const LISTS_WITH_ENTRY_IDS = ["went_well", "needs_change", "inferences"];

/**
 * Turns the entry keys in a model answer back into entry ids, before the validator sees it. Only
 * `entry_ids` of the items in LISTS_WITH_ENTRY_IDS are touched. A string that is not a known key
 * stays as it is, so the validator rejects it as an id that is not in the facts. The answer is
 * not changed; anything that is not the expected shape is returned as it was.
 */
export function resolveEntryIds(answer: unknown, entryIds: string[]): unknown {
  if (typeof answer !== "object" || answer === null || Array.isArray(answer))
    return answer;
  const real = (v: unknown) => {
    if (typeof v !== "string") return v;
    const m = ENTRY_KEY.exec(v);
    const n = m ? Number(m[1]) : 0;
    return n >= 1 && n <= entryIds.length ? entryIds[n - 1] : v;
  };
  const out: Record<string, unknown> = { ...answer };
  for (const name of LISTS_WITH_ENTRY_IDS) {
    const list = out[name];
    if (!Array.isArray(list)) continue;
    out[name] = list.map((item: unknown) => {
      if (typeof item !== "object" || item === null || Array.isArray(item))
        return item;
      const ids = (item as { entry_ids?: unknown }).entry_ids;
      return Array.isArray(ids) ? { ...item, entry_ids: ids.map(real) } : item;
    });
  }
  return out;
}

/** Only the id and title of each approved card, nothing else from the library row. */
export function approvedCardRefs(
  rows: { id: string; title: string }[],
): ApprovedCardRef[] {
  return rows
    .map((r) => ({ id: r.id, title: r.title }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** JSON with object keys sorted at every level, so the same facts always give the same text. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}
