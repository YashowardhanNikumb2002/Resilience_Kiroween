import "server-only";
import { PROGRESS_MINIMUM_ENTRIES } from "@/content/progress-labels";
import { BEHAVIOR_TAGS, LABELS } from "@/content/standard-texts";
import type { TimeGroup, WeekFacts } from "./facts";

/**
 * Claims behind the AI's patterns (task 5.3, design "Patterns and inferences", R8.22 to R8.26,
 * OD-46 option A, draft for Nishita).
 *
 * The model finds its own patterns. For each one it returns a claim in this small, closed filter
 * language, and `verifyClaim` evaluates the claim over the facts. An inference is shown only when
 * its claim holds. Pure: no network, no database, no logging.
 *
 * A claim counts items: one item is a task on one day (with all its entry ids) or one moment.
 * - `subject`: "task_entries" or "moments".
 * - `where`: conditions that must all hold. Each condition lists one or more values, and any one
 *   of them may match. The fields are the sent fields only (`request.ts`); a field that does not
 *   belong to the subject, or a value that is not in the facts, makes the claim invalid.
 * - `after`: an item of the given subject and conditions earlier the same day, in the circle's
 *   time zone. A moment has a local time; a task only has its part of the day, so a task is
 *   earlier than an item only in an earlier part of the day, and a task with no part of the day
 *   is never before or after anything.
 * - `count`: the number of matching items the claim states, or null.
 * - `compare`: the same conditions with the condition on one field turned around (for example
 *   afternoon against the rest of the day), its count, and whether the first count is more or
 *   fewer. A claim with `compare` must state `count`.
 */
export const CLAIM_SUBJECTS = ["task_entries", "moments"] as const;
export type ClaimSubject = (typeof CLAIM_SUBJECTS)[number];
export const CLAIM_FIELDS = [
  "time_group",
  "task",
  "status",
  "not_done_choice",
  "moment_polarity",
  "moment_tag",
  "outcome",
  "tip_tried",
  "weekday",
] as const;
export type ClaimField = (typeof CLAIM_FIELDS)[number];
export type BasicCondition = { field: ClaimField; values: string[] };
export type AfterCondition = {
  field: "after";
  subject: ClaimSubject;
  where: BasicCondition[];
};
export type ClaimCondition = BasicCondition | AfterCondition;
export type ClaimCompare = {
  field: ClaimField | "after";
  count: number;
  direction: "more" | "fewer";
};
export type Claim = {
  subject: ClaimSubject;
  where: ClaimCondition[];
  count: number | null;
  compare: ClaimCompare | null;
};

/** The fields each subject may use. Support level is never a claim field (R4.9). */
export const FIELDS_FOR: Record<ClaimSubject, readonly ClaimField[]> = {
  task_entries: ["time_group", "task", "status", "not_done_choice", "weekday"],
  moments: [
    "time_group",
    "moment_polarity",
    "moment_tag",
    "outcome",
    "tip_tried",
    "weekday",
  ],
};
/** Task states as sent: `completed`, `not_done` and `own_choice` on each task day. */
export const TASK_STATES = ["completed", "not_done", "own_choice"] as const;
export const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
const TIME_GROUPS: TimeGroup[] = ["morning", "afternoon", "evening"];
const MAX_CONDITIONS = 5;
const MAX_AFTER_CONDITIONS = 3;
const MAX_VALUES = 10;

/** Strict JSON schema of one claim, for the model's structured output (prompt.ts). */
const basicConditionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["field", "values"],
  properties: {
    field: { type: "string", enum: [...CLAIM_FIELDS] },
    values: { type: "array", items: { type: "string" } },
  },
} as const;
export const CLAIM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "where", "count", "compare"],
  properties: {
    subject: { type: "string", enum: [...CLAIM_SUBJECTS] },
    where: {
      type: "array",
      items: {
        anyOf: [
          basicConditionSchema,
          {
            type: "object",
            additionalProperties: false,
            required: ["field", "subject", "where"],
            properties: {
              field: { type: "string", enum: ["after"] },
              subject: { type: "string", enum: [...CLAIM_SUBJECTS] },
              where: { type: "array", items: basicConditionSchema },
            },
          },
        ],
      },
    },
    count: { anyOf: [{ type: "integer" }, { type: "null" }] },
    compare: {
      anyOf: [
        { type: "null" },
        {
          type: "object",
          additionalProperties: false,
          required: ["field", "count", "direction"],
          properties: {
            field: { type: "string", enum: [...CLAIM_FIELDS, "after"] },
            count: { type: "integer" },
            direction: { type: "string", enum: ["more", "fewer"] },
          },
        },
      ],
    },
  },
} as const;

// ---- Items ---------------------------------------------------------------------------------------

/** One countable item: a task on one day, or one moment. */
export type ClaimItem = {
  subject: ClaimSubject;
  ids: string[];
  day: string;
  timeGroup: TimeGroup | null;
  /** Minutes after midnight, for moments only. */
  minutes: number | null;
  task: string | null;
  completed: boolean;
  notDone: boolean;
  ownChoice: boolean;
  notDoneChoices: string[];
  kind: string | null;
  tagKeys: string[];
  outcome: string | null;
  tipTried: boolean | null;
};

export function weekdayOf(day: string): (typeof WEEKDAYS)[number] {
  return WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
}
const minutesOf = (time: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export function claimItems(facts: WeekFacts): ClaimItem[] {
  const tasks = facts.tasks.flatMap((t) =>
    t.days.map((d): ClaimItem => ({
      subject: "task_entries",
      ids: [...d.entryIds],
      day: d.day,
      timeGroup: t.timeGroup,
      minutes: null,
      task: t.taskKey,
      completed: d.completed,
      notDone: d.notDone,
      ownChoice: d.ownChoice,
      notDoneChoices: [...d.notDoneChoices],
      kind: null,
      tagKeys: [],
      outcome: null,
      tipTried: null,
    })),
  );
  const moments = facts.moments.map((m): ClaimItem => ({
    subject: "moments",
    ids: [m.entryId],
    day: m.day,
    timeGroup: m.timeGroup,
    minutes: minutesOf(m.time),
    task: null,
    completed: false,
    notDone: false,
    ownChoice: false,
    notDoneChoices: [],
    kind: m.kind,
    tagKeys: [...m.tagKeys],
    outcome: m.outcome,
    tipTried: m.tipTried,
  }));
  return [...tasks, ...moments];
}

const rank = (g: TimeGroup | null) =>
  g === null ? null : TIME_GROUPS.indexOf(g);
/** `a` is earlier the same day than `b` (see the header for tasks without a time). */
export function earlierSameDay(a: ClaimItem, b: ClaimItem): boolean {
  if (a.day !== b.day) return false;
  const ra = rank(a.timeGroup);
  const rb = rank(b.timeGroup);
  if (ra === null || rb === null) return false;
  if (ra !== rb) return ra < rb;
  return a.minutes !== null && b.minutes !== null && a.minutes < b.minutes;
}

function matchBasic(item: ClaimItem, c: BasicCondition): boolean {
  const v = c.values;
  switch (c.field) {
    case "time_group":
      return item.timeGroup !== null && v.includes(item.timeGroup);
    case "task":
      return item.task !== null && v.includes(item.task);
    case "status":
      return v.some((s) =>
        s === "completed"
          ? item.completed
          : s === "not_done"
            ? item.notDone
            : s === "own_choice" && item.ownChoice,
      );
    case "not_done_choice":
      return v.some((x) => item.notDoneChoices.includes(x));
    case "moment_polarity":
      return item.kind !== null && v.includes(item.kind);
    case "moment_tag":
      return v.some((x) => item.tagKeys.includes(x));
    case "outcome":
      return item.outcome !== null && v.includes(item.outcome);
    case "tip_tried":
      return item.tipTried !== null && v.includes(String(item.tipTried));
    case "weekday":
      return v.includes(weekdayOf(item.day));
  }
}

function matchCondition(
  item: ClaimItem,
  c: ClaimCondition,
  all: ClaimItem[],
): boolean {
  if (c.field !== "after") return matchBasic(item, c);
  return all.some(
    (o) =>
      o !== item &&
      o.subject === c.subject &&
      earlierSameDay(o, item) &&
      c.where.every((w) => matchBasic(o, w)),
  );
}

/** The items a claim's subject and conditions select. */
export function evaluateClaim(claim: Claim, all: ClaimItem[]): ClaimItem[] {
  return all.filter(
    (i) =>
      i.subject === claim.subject &&
      claim.where.every((c) => matchCondition(i, c, all)),
  );
}

/** The rest of the period for `compare`: the other conditions hold, the compared ones do not. */
export function evaluateRest(
  claim: Claim,
  field: ClaimField | "after",
  all: ClaimItem[],
): ClaimItem[] {
  const compared = claim.where.filter((c) => c.field === field);
  const others = claim.where.filter((c) => c.field !== field);
  return all.filter(
    (i) =>
      i.subject === claim.subject &&
      others.every((c) => matchCondition(i, c, all)) &&
      !compared.every((c) => matchCondition(i, c, all)),
  );
}

// ---- Parsing (rule 1: an unknown subject, field or value fails) ---------------------------------

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const onlyKeys = (o: Record<string, unknown>, keys: string[]) =>
  Object.keys(o).every((k) => keys.includes(k));
const isIn = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);
const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;

/** The values each field accepts, from the facts or the fixed lists. */
function allowedValues(field: ClaimField, facts: WeekFacts): Set<string> {
  switch (field) {
    case "time_group":
      return new Set(TIME_GROUPS);
    case "task":
      return new Set(facts.tasks.map((t) => t.taskKey));
    case "status":
      return new Set(TASK_STATES);
    case "not_done_choice":
      return new Set(Object.keys(LABELS.notDoneChoice));
    case "moment_polarity":
      return new Set(["good", "hard", "other"]);
    case "moment_tag":
      return new Set(Object.keys(BEHAVIOR_TAGS));
    case "outcome":
      return new Set(Object.keys(LABELS.abcOutcome));
    case "tip_tried":
      return new Set(["true", "false"]);
    case "weekday":
      return new Set(WEEKDAYS);
  }
}

function parseBasic(
  raw: unknown,
  subject: ClaimSubject,
  facts: WeekFacts,
): BasicCondition | string {
  if (!isObj(raw) || !onlyKeys(raw, ["field", "values"])) return "shape";
  if (!isIn(CLAIM_FIELDS, raw.field)) return "unknown_field";
  if (!FIELDS_FOR[subject].includes(raw.field)) return "field_not_for_subject";
  const values = raw.values;
  if (
    !Array.isArray(values) ||
    values.length === 0 ||
    values.length > MAX_VALUES
  )
    return "shape";
  const allowed = allowedValues(raw.field, facts);
  if (!values.every((x) => typeof x === "string" && allowed.has(x)))
    return "unknown_value";
  return { field: raw.field, values: [...new Set(values as string[])] };
}

export function parseClaim(
  raw: unknown,
  facts: WeekFacts,
): { ok: true; claim: Claim } | { ok: false; reason: string } {
  const fail = (reason: string) => ({ ok: false as const, reason });
  if (!isObj(raw) || !onlyKeys(raw, ["subject", "where", "count", "compare"]))
    return fail("shape");
  if (!isIn(CLAIM_SUBJECTS, raw.subject)) return fail("unknown_subject");
  const subject = raw.subject;
  if (!Array.isArray(raw.where) || raw.where.length > MAX_CONDITIONS)
    return fail("shape");
  const where: ClaimCondition[] = [];
  for (const c of raw.where) {
    if (isObj(c) && c.field === "after") {
      if (!onlyKeys(c, ["field", "subject", "where"])) return fail("shape");
      if (!isIn(CLAIM_SUBJECTS, c.subject)) return fail("unknown_subject");
      if (!Array.isArray(c.where) || c.where.length > MAX_AFTER_CONDITIONS)
        return fail("shape");
      const inner: BasicCondition[] = [];
      for (const w of c.where) {
        const p = parseBasic(w, c.subject, facts);
        if (typeof p === "string") return fail(p);
        inner.push(p);
      }
      where.push({ field: "after", subject: c.subject, where: inner });
      continue;
    }
    const p = parseBasic(c, subject, facts);
    if (typeof p === "string") return fail(p);
    where.push(p);
  }
  const count = raw.count ?? null;
  if (count !== null && !isCount(count)) return fail("shape");
  let compare: ClaimCompare | null = null;
  if (raw.compare !== undefined && raw.compare !== null) {
    const c = raw.compare;
    if (!isObj(c) || !onlyKeys(c, ["field", "count", "direction"]))
      return fail("shape");
    if (!(isIn(CLAIM_FIELDS, c.field) || c.field === "after"))
      return fail("unknown_field");
    if (!isCount(c.count) || !isIn(["more", "fewer"] as const, c.direction))
      return fail("shape");
    // The compared field must be one of the claim's own conditions, and the claim states a count.
    if (!where.some((w) => w.field === c.field)) return fail("compare_field");
    if (count === null) return fail("compare_without_count");
    compare = {
      field: c.field as ClaimField | "after",
      count: c.count,
      direction: c.direction,
    };
  }
  return { ok: true, claim: { subject, where, count, compare } };
}

// ---- Verification (design rules 1 to 6) ---------------------------------------------------------

/** What the cited items recorded, for the state-word check (R8.24). */
export type CitedRecord = {
  notDoneChoices: string[];
  tagKeys: string[];
  outcomes: string[];
};
export type ClaimVerdict =
  | {
      ok: true;
      claim: Claim;
      /** Every entry id behind the matching items. */
      matchedIds: string[];
      /** The numbers the claim states (and that were checked). */
      counts: number[];
      cited: CitedRecord;
    }
  | { ok: false; reason: string };

export function verifyClaim(
  rawClaim: unknown,
  rawEntryIds: unknown,
  facts: WeekFacts,
): ClaimVerdict {
  // 1. Unknown subject, field or value.
  const parsed = parseClaim(rawClaim, facts);
  if (!parsed.ok) return parsed;
  const { claim } = parsed;
  if (
    !Array.isArray(rawEntryIds) ||
    rawEntryIds.length === 0 ||
    !rawEntryIds.every((x) => typeof x === "string")
  )
    return { ok: false, reason: "entry_ids_shape" };
  const cited = new Set(rawEntryIds as string[]);

  // 2. Evaluate the filter over the facts.
  const all = claimItems(facts);
  const matched = evaluateClaim(claim, all);
  const matchedIds = new Set(matched.flatMap((i) => i.ids));

  // 3. Exactly the matching entries, or a subset of them when the claim states a count.
  if (![...cited].every((id) => matchedIds.has(id)))
    return { ok: false, reason: "entry_ids_not_matching" };
  if (claim.count === null && cited.size !== matchedIds.size)
    return { ok: false, reason: "entry_ids_incomplete" };

  // 4. At least the minimum number of matching items (OI-8).
  if (matched.length < PROGRESS_MINIMUM_ENTRIES)
    return { ok: false, reason: "too_few" };

  // 5. A stated count equals the computed count.
  if (claim.count !== null && claim.count !== matched.length)
    return { ok: false, reason: "count" };

  // 6. The contrast: its count equals the computed one and holds in the stated direction.
  const counts = claim.count !== null ? [claim.count] : [];
  if (claim.compare) {
    const rest = evaluateRest(claim, claim.compare.field, all).length;
    if (claim.compare.count !== rest)
      return { ok: false, reason: "compare_count" };
    const holds =
      claim.compare.direction === "more"
        ? matched.length > rest
        : matched.length < rest;
    if (!holds) return { ok: false, reason: "compare_direction" };
    counts.push(rest);
  }

  const citedItems = matched.filter((i) => i.ids.some((id) => cited.has(id)));
  return {
    ok: true,
    claim,
    matchedIds: [...matchedIds],
    counts,
    cited: {
      notDoneChoices: [...new Set(citedItems.flatMap((i) => i.notDoneChoices))],
      tagKeys: [...new Set(citedItems.flatMap((i) => i.tagKeys))],
      outcomes: [
        ...new Set(citedItems.flatMap((i) => (i.outcome ? [i.outcome] : []))),
      ],
    },
  };
}
