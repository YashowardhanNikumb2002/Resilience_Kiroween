import "server-only";
import { LABELS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";

/**
 * Task 2.2: input checks for POST /api/tasks/entries, and the mapping from database errors to
 * the response codes (design "Error Handling", E-2 to E-5). The database enforces every rule
 * again; these checks only give the screen field-level messages before the call (E-2).
 * Field messages are codes. The screen turns them into wording from src/content.
 */

const STATUSES = Object.keys(LABELS.taskStatus);
const SUPPORT_LEVELS = Object.keys(LABELS.supportLevel);
const MED_ENTRY_TYPES = Object.keys(LABELS.medicationEntryType);
// The kinds the screen offers, so the screen and this check always match (review on #129). The
// database checks the same three again (task_entries_concern_kind_check, save_task_entry()).
const DOSE_CONCERN_KINDS = Object.keys(TASK_LABELS.doseConcern);
const NOT_DONE_CHOICES = Object.keys(LABELS.notDoneChoice);
const SUPPORT_LEVEL_STATUSES = ["completed", "needs_follow_up"];
const NOT_DONE_STATUSES = [
  "declined",
  "postponed",
  "not_attempted",
  "needs_follow_up",
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NOTE_MAX = 2000;

export type TaskEntryInput = {
  circleId: string;
  clientId: string;
  expectedVersion: number | null;
  taskDefinitionId: string;
  entryDate: string;
  status: string;
  supportLevel: string | null;
  medEntryType: string | null;
  medicationConcern: boolean;
  medicationConcernKind: string | null;
  notDoneChoices: string[] | null;
  durationMinutes: number | null;
  comfortOrPreferenceNote: string | null;
  nonCompletionReason: string | null;
  contextNote: string | null;
  followUpFlag: boolean;
  shiftId: string | null;
};

export type FieldErrors = Partial<Record<keyof TaskEntryInput, string>>;

export type Parsed =
  { ok: true; value: TaskEntryInput } | { ok: false; fieldErrors: FieldErrors };

/** A real calendar day: "2026-02-31" is refused, though Date.parse accepts it (review on #45). */
export function isCalendarDate(v: string): boolean {
  if (!DATE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Stored entry columns, by request field name. Used to fill in fields an edit leaves out. */
const STORED_FIELDS = {
  taskDefinitionId: "task_definition_id",
  entryDate: "entry_date",
  status: "status",
  supportLevel: "support_level",
  medEntryType: "med_entry_type",
  medicationConcern: "medication_concern",
  medicationConcernKind: "medication_concern_kind",
  notDoneChoices: "not_done_choices",
  durationMinutes: "duration_minutes",
  comfortOrPreferenceNote: "comfort_or_preference_note",
  nonCompletionReason: "non_completion_reason",
  contextNote: "context_note",
  followUpFlag: "follow_up_flag",
  shiftId: "shift_id",
} as const;

/**
 * An edit changes only the fields it sends (review on #45): every field the body leaves out
 * keeps its stored value. Sending a field as null clears it. `stored` is the entry as the
 * caller may read it.
 */
export function mergeEdit(
  body: Record<string, unknown>,
  stored: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...body };
  for (const [field, column] of Object.entries(STORED_FIELDS)) {
    if (!(field in body)) merged[field] = stored[column];
  }
  return merged;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks the request body. Unknown fields are ignored. */
export function parseTaskEntryInput(body: unknown): Parsed {
  if (!isObject(body))
    return { ok: false, fieldErrors: { status: "invalid_body" } };
  const errors: FieldErrors = {};
  const uuid = (k: keyof TaskEntryInput, required: boolean): string | null => {
    const v = body[k];
    if (v === undefined || v === null || v === "") {
      if (required) errors[k] = "required";
      return null;
    }
    if (typeof v !== "string" || !UUID.test(v)) {
      errors[k] = "invalid";
      return null;
    }
    return v;
  };
  const oneOf = (
    k: keyof TaskEntryInput,
    list: string[],
    required: boolean,
  ): string | null => {
    const v = body[k];
    if (v === undefined || v === null || v === "") {
      if (required) errors[k] = "required";
      return null;
    }
    if (typeof v !== "string" || !list.includes(v)) {
      errors[k] = "invalid";
      return null;
    }
    return v;
  };
  const note = (k: keyof TaskEntryInput): string | null => {
    const v = body[k];
    if (v === undefined || v === null || v === "") return null;
    if (typeof v !== "string") {
      errors[k] = "invalid";
      return null;
    }
    if (v.length > NOTE_MAX) {
      errors[k] = "too_long";
      return null;
    }
    return v;
  };
  const bool = (k: keyof TaskEntryInput): boolean => {
    const v = body[k];
    if (v === undefined || v === null) return false;
    if (typeof v !== "boolean") errors[k] = "invalid";
    return v === true;
  };

  const medicationConcern = bool("medicationConcern");
  const circleId = uuid("circleId", true);
  const clientId = uuid("clientId", true);
  const taskDefinitionId = uuid("taskDefinitionId", true);
  const shiftId = uuid("shiftId", false);
  const status = oneOf("status", STATUSES, true);
  const supportLevel = oneOf("supportLevel", SUPPORT_LEVELS, false);
  const medEntryType = oneOf("medEntryType", MED_ENTRY_TYPES, false);
  const medicationConcernKindSent = oneOf(
    "medicationConcernKind",
    DOSE_CONCERN_KINDS,
    false,
  );

  let expectedVersion: number | null = null;
  if (body.expectedVersion !== undefined && body.expectedVersion !== null) {
    if (
      Number.isInteger(body.expectedVersion) &&
      (body.expectedVersion as number) >= 1
    )
      expectedVersion = body.expectedVersion as number;
    else errors.expectedVersion = "invalid";
  }

  let entryDate: string | null = null;
  if (typeof body.entryDate === "string" && isCalendarDate(body.entryDate))
    entryDate = body.entryDate;
  else errors.entryDate = body.entryDate === undefined ? "required" : "invalid";

  let durationMinutes: number | null = null;
  if (body.durationMinutes !== undefined && body.durationMinutes !== null) {
    if (
      Number.isInteger(body.durationMinutes) &&
      (body.durationMinutes as number) >= 0 &&
      (body.durationMinutes as number) <= 1440
    )
      durationMinutes = body.durationMinutes as number;
    else errors.durationMinutes = "invalid";
  }

  let notDoneChoices: string[] | null = null;
  if (body.notDoneChoices !== undefined && body.notDoneChoices !== null) {
    const list = body.notDoneChoices;
    if (
      !Array.isArray(list) ||
      list.length === 0 ||
      list.length > 3 ||
      !list.every(
        (c) => typeof c === "string" && NOT_DONE_CHOICES.includes(c),
      ) ||
      new Set(list).size !== list.length
    )
      errors.notDoneChoices = "invalid";
    else notDoneChoices = list as string[];
  }

  // R4.6 and R4.15: the same rules as the database, so the screen can say which field.
  if (status && supportLevel && !SUPPORT_LEVEL_STATUSES.includes(status))
    errors.supportLevel = "not_for_this_status";
  if (status && notDoneChoices && !NOT_DONE_STATUSES.includes(status))
    errors.notDoneChoices = "not_for_this_status";

  const value = {
    circleId,
    clientId,
    expectedVersion,
    taskDefinitionId,
    entryDate,
    status,
    supportLevel,
    medEntryType,
    medicationConcern,
    // The kind is kept only with a concern. A concern without a kind is "unsure".
    medicationConcernKind: medicationConcern
      ? (medicationConcernKindSent ?? "unsure")
      : null,
    notDoneChoices,
    durationMinutes,
    comfortOrPreferenceNote: note("comfortOrPreferenceNote"),
    nonCompletionReason: note("nonCompletionReason"),
    contextNote: note("contextNote"),
    followUpFlag: bool("followUpFlag"),
    shiftId,
  };
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };
  return { ok: true, value: value as TaskEntryInput };
}

/** The arguments of public.save_task_entry(). */
export function toRpcArgs(v: TaskEntryInput) {
  return {
    p_circle_id: v.circleId,
    p_client_id: v.clientId,
    p_expected_version: v.expectedVersion,
    p_task_definition_id: v.taskDefinitionId,
    p_entry_date: v.entryDate,
    p_status: v.status,
    p_support_level: v.supportLevel,
    p_med_entry_type: v.medEntryType,
    p_medication_concern: v.medicationConcern,
    p_medication_concern_kind: v.medicationConcernKind,
    p_not_done_choices: v.notDoneChoices,
    p_duration_minutes: v.durationMinutes,
    p_comfort_or_preference_note: v.comfortOrPreferenceNote,
    p_non_completion_reason: v.nonCompletionReason,
    p_context_note: v.contextNote,
    p_follow_up_flag: v.followUpFlag,
    p_shift_id: v.shiftId,
  };
}

export type DbError = { code?: string; hint?: string | null } | null;

/**
 * Maps a database error to a response. The database message is never sent on (E-3, E-8).
 * A refused record and a missing one get the same answer (E-3).
 */
export function mapDbError(error: DbError): {
  status: number;
  code: "VERSION_CONFLICT" | "NOT_FOUND" | "VALIDATION_FAILED" | "UNEXPECTED";
  reason?: string;
} {
  if (!error) return { status: 500, code: "UNEXPECTED" };
  if (error.hint === "version_conflict")
    return { status: 409, code: "VERSION_CONFLICT" };
  if (error.code === "42501" && error.hint === "cannot_verify_medication")
    return {
      status: 422,
      code: "VALIDATION_FAILED",
      reason: "cannot_verify_medication",
    };
  if (error.code === "42501") return { status: 404, code: "NOT_FOUND" };
  // 22008, 22007, 22P02: a value the database could not read (a date that does not exist, a
  // malformed id). 23503: a link to a record that does not exist (review on #45).
  if (
    ["23514", "22023", "23502", "22008", "22007", "22P02", "23503"].includes(
      error.code ?? "",
    )
  )
    return {
      status: 422,
      code: "VALIDATION_FAILED",
      reason: error.hint ?? undefined,
    };
  return { status: 500, code: "UNEXPECTED" };
}
