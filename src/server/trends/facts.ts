import "server-only";
import { TIME_BAND_STARTS, type TimeBandKey } from "@/content/progress-labels";
import {
  BEHAVIOR_TAGS,
  type CircleRole,
  type NotDoneChoice,
  type SupportLevel,
  type TaskStatus,
} from "@/content/standard-texts";

/**
 * The week's facts for the Trends screen (task 5.2, design "AI week summary", step 1).
 *
 * `buildWeekFacts(rows)` is a pure function: it turns the period's rows into one structured
 * object, and the fixed-sentence version (sections.ts) and the AI call (task 5.3) both read only
 * that object. What the facts never hold:
 * - free text: no notes, no "what happened", no close reasons, no tip text, no task names;
 * - names: a caregiver is a role key ("owner", "family_caregiver_1"), the person is `{person}`,
 *   and a task is a key ("task_1"); the names to fill in come back separately in `taskNames`;
 * - caregiver check-ins (R18): they are never read here.
 * Every fact keeps the ids of the entries it came from, so the screen can show them (R8.2).
 */

export type TimeGroup = TimeBandKey;
/** A caregiver as a role key, never a name. */
export type RoleKey = string;

/** Statuses that count as "not done" for "What might need a change" and "Times of day". */
export const NOT_DONE_STATUSES: readonly TaskStatus[] = [
  "declined",
  "postponed",
  "not_attempted",
];
/** Statuses that are the person's own choice about an offered task (R8.15). */
export const OWN_CHOICE_STATUSES: readonly TaskStatus[] = [
  "offered",
  "declined",
];

// ---- Rows in (as read from the database, already filtered on circle and period) ---------------

export type TaskDefinitionRow = {
  id: string;
  name: string;
  time_group: "morning" | "afternoon" | "evening" | "named_shift";
  /** "HH:MM" or "HH:MM:SS", or null. */
  due_time: string | null;
  is_medication_related: boolean;
  origin: "caregiver" | "clinician_recommendation" | "plan_suggestion";
  /** The task's category (`task_category`). Left out in older rows, which read as "other". */
  category?: "meal" | "personal_care" | "activity" | "rest" | "other";
};
export type TaskEntryRow = {
  id: string;
  task_definition_id: string;
  entry_date: string;
  status: TaskStatus;
  support_level: SupportLevel | null;
  not_done_choices: NotDoneChoice[] | null;
  created_by: string;
  updated_at: string;
  /**
   * The caregiver's own note on the entry (task sheet "Notes"). The screen shows it to the people
   * who can already read the entry (progress.ts, evidence). It is never copied into the facts, so
   * it never reaches the AI call (R8.20).
   */
  context_note?: string | null;
};
export type MomentRow = {
  id: string;
  observed_at: string;
  tag_keys: string[] | null;
  outcome: string | null;
  escalation_shown: boolean;
  guidance_option_id: string | null;
  created_by: string;
};
export type CarriedOverRow = {
  id: string;
  task_definition_id: string | null;
  task_name: string;
  kind: "todo" | "information" | "medication_check";
  state: "open" | "shown" | "completed" | "closed";
  reason_choices: NotDoneChoice[] | null;
  created_at: string;
};
export type ContinuityRow = {
  event: "handoff_submitted" | "handoff_read" | "carried_over_closed";
  record_id: string;
  event_at: string;
};
export type MemberRow = { user_id: string; role: CircleRole };

export type WeekRows = {
  from: string;
  to: string;
  days: number;
  timeZone: string;
  taskDefinitions: TaskDefinitionRow[];
  taskEntries: TaskEntryRow[];
  moments: MomentRow[];
  carriedOver: CarriedOverRow[];
  continuity: ContinuityRow[];
  members: MemberRow[];
};

// ---- Facts out ---------------------------------------------------------------------------------

export type TaskDayFact = {
  day: string;
  /** At least one completed entry that day. */
  completed: boolean;
  /** No completed entry, and at least one declined, postponed or not attempted entry. */
  notDone: boolean;
  /** At least one offered or declined entry that day (the person's own choice). */
  ownChoice: boolean;
  /** The latest completed entry's support level that day, for this task only (R4.9). */
  supportLevel: SupportLevel | null;
  notDoneChoices: NotDoneChoice[];
  recordedBy: RoleKey[];
  entryIds: string[];
};
export type TaskFact = {
  taskKey: string;
  timeGroup: TimeGroup | null;
  /**
   * No suggestion, only the care-team line (R8.16): a clinician-recommended or medication task,
   * or a task tied to a time of day (a meal, or rest), where "try another time" makes no sense.
   */
  noSuggestion: boolean;
  /**
   * A medication task. The AI text never names it or says how it went (S-4); its own "What might
   * need a change" item (R8.16) is the one place it appears.
   */
  medication?: boolean;
  /** A meal or rest: tied to a time of day, so it gets the shorter care-team line (round 2). */
  timeBound?: boolean;
  days: TaskDayFact[];
};
export type MomentFact = {
  entryId: string;
  day: string;
  timeGroup: TimeGroup;
  /** Local time "HH:MM" in the circle's time zone, for "earlier the same day" (claims.ts). */
  time: string;
  /** By tag polarity: a concern tag makes it hard, else a positive tag makes it good. */
  kind: "good" | "hard" | "other";
  tagKeys: string[];
  outcome: string | null;
  /** A tip from an approved library entry was tried with this moment. */
  tipTried: boolean;
  /** The urgent safety notice was shown (a red-flag rule matched). */
  escalation: boolean;
  recordedBy: RoleKey;
};
export type CarriedFact = {
  entryId: string;
  taskKey: string;
  kind: "todo" | "medication_check";
  openAtEnd: boolean;
  noSuggestion: boolean;
  /** A medication item: named only in its own "What might need a change" item. */
  medication?: boolean;
  reasonChoices: NotDoneChoice[];
};
export type WeekFacts = {
  period: { from: string; to: string; days: number };
  tasks: TaskFact[];
  moments: MomentFact[];
  carriedOver: CarriedFact[];
  continuity: { handoffsSubmitted: string[]; carriedOverClosed: string[] };
  /** Entries in the period where a red-flag rule matched (the escalation notice shows first). */
  escalationEntryIds: string[];
};
export type WeekFactsResult = {
  facts: WeekFacts;
  /** The names behind the task keys. Never part of `facts`; filled in after the text is built. */
  taskNames: Record<string, string>;
};

// ---- Helpers -----------------------------------------------------------------------------------

/** Minutes after midnight of an instant in a time zone. */
function minutesInZone(iso: string, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");
  return get("hour") * 60 + get("minute");
}
/** "HH:MM" for minutes after midnight. */
export function clockOf(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
/** The calendar day (YYYY-MM-DD) of an instant in a time zone. */
function dayInZone(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}
/** The band of a time of day, in minutes after midnight (boundaries: TIME_BAND_STARTS). */
export function bandOfMinutes(minutes: number): TimeGroup {
  if (minutes >= TIME_BAND_STARTS.evening) return "evening";
  if (minutes >= TIME_BAND_STARTS.afternoon) return "afternoon";
  return "morning";
}
/**
 * A task's time group (design step 2): its routine group, or for a named shift the group of its
 * due time. A named-shift task without a due time has no group and is left out of "Times of day".
 */
export function taskTimeGroup(
  def: Pick<TaskDefinitionRow, "time_group" | "due_time">,
): TimeGroup | null {
  if (def.time_group !== "named_shift") return def.time_group;
  const m = /^(\d{2}):(\d{2})/.exec(def.due_time ?? "");
  return m ? bandOfMinutes(Number(m[1]) * 60 + Number(m[2])) : null;
}
const polarityOf = (tag: string) =>
  (BEHAVIOR_TAGS as Record<string, { polarity: string } | undefined>)[tag]
    ?.polarity;
export function momentKind(tags: string[]): MomentFact["kind"] {
  if (tags.some((t) => polarityOf(t) === "concern")) return "hard";
  if (tags.some((t) => polarityOf(t) === "positive")) return "good";
  return "other";
}
/** Role keys: "owner", "family_caregiver_1", "professional_helper_1", in a fixed order. */
function roleKeys(members: MemberRow[]): (userId: string) => RoleKey {
  const map = new Map<string, RoleKey>();
  const seen: Record<string, number> = {};
  for (const m of [...members].sort((a, b) =>
    a.user_id.localeCompare(b.user_id),
  )) {
    if (map.has(m.user_id)) continue;
    if (m.role === "owner") {
      seen.owner = (seen.owner ?? 0) + 1;
      map.set(m.user_id, seen.owner === 1 ? "owner" : `owner_${seen.owner}`);
    } else {
      seen[m.role] = (seen[m.role] ?? 0) + 1;
      map.set(m.user_id, `${m.role}_${seen[m.role]}`);
    }
  }
  return (userId) => map.get(userId) ?? "member";
}
const unique = <T>(xs: T[]) => [...new Set(xs)];
/**
 * Tasks tied to a time of day: moving a meal or a rest to "a morning time" is not an idea a
 * caregiver can use (2026-12-03, a live check suggested it for lunch). They get the care-team
 * line instead of a suggestion, like the tasks in R8.16. Bedtime is a personal care task, so it
 * is not covered here (open item in the pull request).
 */
export const TIME_BOUND_CATEGORIES: readonly string[] = ["meal", "rest"];

// ---- The builder -------------------------------------------------------------------------------

export function buildWeekFacts(rows: WeekRows): WeekFactsResult {
  const role = roleKeys(rows.members);
  const inPeriod = (day: string) => day >= rows.from && day <= rows.to;
  const defs = new Map(rows.taskDefinitions.map((d) => [d.id, d]));

  // Task keys in a fixed order (by name, then id), so the same week gives the same facts.
  const taskNames: Record<string, string> = {};
  const keyOfTask = new Map<string, string>();
  const usedIds = unique([
    ...rows.taskEntries.map((e) => e.task_definition_id),
    ...rows.carriedOver.flatMap((c) =>
      c.task_definition_id ? [c.task_definition_id] : [],
    ),
  ]).sort((a, b) => {
    const na = defs.get(a)?.name ?? "";
    const nb = defs.get(b)?.name ?? "";
    return na === nb ? a.localeCompare(b) : na.localeCompare(nb);
  });
  for (const id of usedIds) {
    const key = `task_${keyOfTask.size + 1}`;
    keyOfTask.set(id, key);
    const name =
      defs.get(id)?.name ??
      rows.carriedOver.find((c) => c.task_definition_id === id)?.task_name;
    if (name) taskNames[key] = name;
  }

  // Tasks: one fact per task, one day fact per recorded day.
  const byTask = new Map<string, TaskEntryRow[]>();
  for (const e of rows.taskEntries) {
    if (!inPeriod(e.entry_date) || !defs.has(e.task_definition_id)) continue;
    byTask.set(e.task_definition_id, [
      ...(byTask.get(e.task_definition_id) ?? []),
      e,
    ]);
  }
  const tasks: TaskFact[] = [];
  for (const [taskId, entries] of byTask) {
    const def = defs.get(taskId)!;
    const byDay = new Map<string, TaskEntryRow[]>();
    for (const e of entries)
      byDay.set(e.entry_date, [...(byDay.get(e.entry_date) ?? []), e]);
    const days: TaskDayFact[] = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, list]) => {
        const latestFirst = [...list].sort((a, b) =>
          b.updated_at === a.updated_at
            ? b.id.localeCompare(a.id)
            : b.updated_at.localeCompare(a.updated_at),
        );
        const completed = list.some((e) => e.status === "completed");
        return {
          day,
          completed,
          notDone:
            !completed &&
            list.some((e) => NOT_DONE_STATUSES.includes(e.status)),
          ownChoice: list.some((e) => OWN_CHOICE_STATUSES.includes(e.status)),
          supportLevel:
            latestFirst.find((e) => e.status === "completed")?.support_level ??
            null,
          notDoneChoices: unique(list.flatMap((e) => e.not_done_choices ?? [])),
          recordedBy: unique(list.map((e) => role(e.created_by))).sort(),
          entryIds: latestFirst.map((e) => e.id),
        };
      });
    tasks.push({
      taskKey: keyOfTask.get(taskId)!,
      timeGroup: taskTimeGroup(def),
      noSuggestion:
        def.is_medication_related ||
        def.origin === "clinician_recommendation" ||
        TIME_BOUND_CATEGORIES.includes(def.category ?? "other"),
      medication: def.is_medication_related,
      timeBound: TIME_BOUND_CATEGORIES.includes(def.category ?? "other"),
      days,
    });
  }
  tasks.sort((a, b) =>
    a.taskKey.localeCompare(b.taskKey, "en", { numeric: true }),
  );

  // Moments: the time group is the local time of the moment in the circle's time zone.
  const moments: MomentFact[] = rows.moments
    .map((m) => ({ m, day: dayInZone(m.observed_at, rows.timeZone) }))
    .filter(({ day }) => inPeriod(day))
    .sort((a, b) => a.m.observed_at.localeCompare(b.m.observed_at))
    .map(({ m, day }) => {
      const tagKeys = [...(m.tag_keys ?? [])].sort();
      const minutes = minutesInZone(m.observed_at, rows.timeZone);
      return {
        entryId: m.id,
        day,
        timeGroup: bandOfMinutes(minutes),
        time: clockOf(minutes),
        kind: momentKind(tagKeys),
        tagKeys,
        outcome: m.outcome,
        tipTried: m.guidance_option_id !== null,
        escalation: m.escalation_shown,
        recordedBy: role(m.created_by),
      };
    });

  // Carried-over items: work items only (information items are not tasks to do).
  let carriedOnly = 0;
  const carriedOver: CarriedFact[] = [];
  for (const c of [...rows.carriedOver].sort((a, b) =>
    a.created_at.localeCompare(b.created_at),
  )) {
    if (c.kind === "information") continue;
    if (dayInZone(c.created_at, rows.timeZone) > rows.to) continue;
    let taskKey = c.task_definition_id
      ? keyOfTask.get(c.task_definition_id)
      : undefined;
    if (!taskKey) {
      carriedOnly += 1;
      taskKey = `carried_${carriedOnly}`;
      taskNames[taskKey] = c.task_name;
    }
    const def = c.task_definition_id ? defs.get(c.task_definition_id) : null;
    carriedOver.push({
      entryId: c.id,
      taskKey,
      kind: c.kind,
      openAtEnd: c.state === "open",
      noSuggestion:
        c.kind === "medication_check" ||
        (def?.is_medication_related ?? false) ||
        def?.origin === "clinician_recommendation" ||
        TIME_BOUND_CATEGORIES.includes(def?.category ?? "other"),
      medication:
        c.kind === "medication_check" || (def?.is_medication_related ?? false),
      reasonChoices: unique(c.reason_choices ?? []),
    });
  }

  const continuityOf = (event: ContinuityRow["event"]) =>
    rows.continuity
      .filter(
        (c) =>
          c.event === event && inPeriod(dayInZone(c.event_at, rows.timeZone)),
      )
      .map((c) => c.record_id)
      .sort();

  return {
    facts: {
      period: { from: rows.from, to: rows.to, days: rows.days },
      tasks,
      moments,
      carriedOver,
      continuity: {
        handoffsSubmitted: continuityOf("handoff_submitted"),
        carriedOverClosed: continuityOf("carried_over_closed"),
      },
      escalationEntryIds: moments
        .filter((m) => m.escalation)
        .map((m) => m.entryId),
    },
    taskNames,
  };
}
