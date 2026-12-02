import "server-only";
import { weekdayOf } from "./claims";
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
  reasons: string[];
  entry_ids: string[];
};
export type WeekSummaryFacts = {
  period: { from: string; to: string; days: number };
  tasks: {
    task_key: string;
    time_group: string | null;
    no_suggestion: boolean;
    days: {
      day: string;
      weekday: string;
      completed: boolean;
      not_done: boolean;
      own_choice: boolean;
      support_level: string | null;
      not_done_choices: string[];
      entry_ids: string[];
    }[];
  }[];
  moments: {
    entry_id: string;
    day: string;
    weekday: string;
    /** Local time "HH:MM" in the circle's time zone. */
    time: string;
    time_group: string;
    kind: string;
    tag_keys: string[];
    outcome: string | null;
    tip_tried: boolean;
  }[];
  carried_over: {
    entry_id: string;
    task_key: string;
    open_at_end: boolean;
    no_suggestion: boolean;
    reason_choices: string[];
  }[];
  /** Sections with fewer than the minimum entries are not worded (R8.9). */
  sections_with_enough_entries: string[];
  /** The items code picked for "What went well"; the model may word only these. */
  went_well_candidates: WentWellCandidate[];
  /** The items code picked for "What might need a change"; the model words each one (R8.16). */
  needs_change_items: NeedsChangeCandidate[];
  /** Counts per part of the day, from code; the model only words them (R8.17). */
  times_of_day: {
    bands: { group: string; good: number; hard: number; not_done: number }[];
    busiest: string | null;
  };
};

export function buildWeekSummaryFacts(
  facts: WeekFacts,
  fixed: TrendSections,
  selection: NeedsChangeSelection[],
): WeekSummaryFacts {
  const { bands } = timeBands(facts);
  return {
    period: {
      from: facts.period.from,
      to: facts.period.to,
      days: facts.period.days,
    },
    tasks: facts.tasks.map((t) => ({
      task_key: t.taskKey,
      time_group: t.timeGroup,
      no_suggestion: t.noSuggestion,
      days: t.days.map((d) => ({
        day: d.day,
        weekday: weekdayOf(d.day),
        completed: d.completed,
        not_done: d.notDone,
        own_choice: d.ownChoice,
        support_level: d.supportLevel,
        not_done_choices: [...d.notDoneChoices],
        entry_ids: [...d.entryIds],
      })),
    })),
    moments: facts.moments.map((m) => ({
      entry_id: m.entryId,
      day: m.day,
      weekday: weekdayOf(m.day),
      time: m.time,
      time_group: m.timeGroup,
      kind: m.kind,
      tag_keys: [...m.tagKeys],
      outcome: m.outcome,
      tip_tried: m.tipTried,
    })),
    carried_over: facts.carriedOver.map((c) => ({
      entry_id: c.entryId,
      task_key: c.taskKey,
      open_at_end: c.openAtEnd,
      no_suggestion: c.noSuggestion,
      reason_choices: [...c.reasonChoices],
    })),
    sections_with_enough_entries: (
      ["summary", "wentWell", "needsChange", "timesOfDay"] as const
    ).filter((k) => fixed[k].status === "ok"),
    went_well_candidates:
      fixed.wentWell.status === "ok"
        ? fixed.wentWell.items.map((i) => ({
            key: i.key,
            entry_ids: [...i.entryIds],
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
            reasons: [...s.reasons],
            entry_ids: [...s.entryIds],
          }))
        : [],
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
