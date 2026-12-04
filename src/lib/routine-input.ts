/**
 * Checks for the routine editor (owner-only editor, R4.1, R4.14). The screen runs them to show
 * a message next to the field, and POST /api/routine runs them again. The database checks the
 * same rules. No imports from server code, so both sides can use this file.
 */
export const TIME_GROUPS = [
  "morning",
  "afternoon",
  "evening",
  "named_shift",
] as const;
export const CATEGORIES = [
  "meal",
  "personal_care",
  "activity",
  "rest",
  "other",
] as const;
export type TimeGroup = (typeof TIME_GROUPS)[number];
export type Category = (typeof CATEGORIES)[number];
export const MAX_TASKS = 60;
export type RoutineTaskInput = {
  id: string | null;
  name: string;
  timeGroup: TimeGroup;
  shiftLabel: string | null;
  dueTime: string | null;
  isMedicationRelated: boolean;
  category: Category;
  /**
   * Extra details shown with the task to everyone in the care circle. Null when empty, which
   * clears the stored text. Undefined (an API caller that left it out) keeps the stored text.
   * Always null for a medication task (S-4, review on #3).
   */
  details?: string | null;
};
/** Same limit as the database (task_definitions.details). */
export const MAX_DETAILS = 2000;
export type TaskProblem =
  | "name_required"
  | "name_too_long"
  | "shift_label_required"
  | "shift_label_too_long"
  | "time_invalid"
  | "details_too_long"
  | "invalid";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
/** Returns the first problem with one task, or null. */
export function taskProblem(t: RoutineTaskInput): TaskProblem | null {
  const name = t.name.trim();
  if (name.length === 0) return "name_required";
  if (name.length > 120) return "name_too_long";
  if (!(TIME_GROUPS as readonly string[]).includes(t.timeGroup))
    return "invalid";
  if (!(CATEGORIES as readonly string[]).includes(t.category)) return "invalid";
  if (t.id !== null && !UUID.test(t.id)) return "invalid";
  if (t.timeGroup === "named_shift") {
    const label = (t.shiftLabel ?? "").trim();
    if (label.length === 0) return "shift_label_required";
    if (label.length > 60) return "shift_label_too_long";
  } else if (t.shiftLabel !== null && t.shiftLabel.trim() !== "")
    return "invalid";
  // A medication reminder gets no time (S-4): the app never suggests when to give a dose.
  if (t.isMedicationRelated && t.dueTime) return "invalid";
  if (t.dueTime !== null && !TIME.test(t.dueTime)) return "time_invalid";
  // A medication task's details are never sent (see parseRoutineInput), so only others count.
  if (!t.isMedicationRelated && t.details && t.details.length > MAX_DETAILS)
    return "details_too_long";
  return null;
}
export type RoutineInput = {
  circleId: string;
  templateId: string | null;
  expectedVersion: number | null;
  name: string;
  /** Switch a routine that is off on, with this save. A new routine always starts on. */
  activate: boolean;
  tasks: RoutineTaskInput[];
};
export type ParsedRoutine =
  | { ok: true; value: RoutineInput }
  | {
      ok: false;
      code: "BAD_REQUEST";
      taskIndex?: number;
      problem?: TaskProblem;
    };
const asText = (v: unknown): string | null =>
  typeof v === "string" ? v : null;
/** Reads an untrusted body. Anything unexpected is BAD_REQUEST. */
/**
 * Reads one task from a request body and checks it with taskProblem(). The name and shift name
 * come back trimmed. Used by the routine save and by a request to add one task (task 2.13).
 */
export function parseTask(
  raw: unknown,
): { ok: true; task: RoutineTaskInput } | { ok: false; problem: TaskProblem } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return { ok: false, problem: "invalid" };
  const r = raw as Record<string, unknown>;
  const task: RoutineTaskInput = {
    id: typeof r.id === "string" ? r.id : null,
    name: asText(r.name) ?? "",
    timeGroup: r.timeGroup as TimeGroup,
    shiftLabel: asText(r.shiftLabel),
    dueTime: asText(r.dueTime) || null,
    isMedicationRelated: r.isMedicationRelated === true,
    category: (r.category ?? "other") as Category,
    // A medication task has no extra details (S-4): null clears any stored text. Otherwise
    // a body that leaves "details" out keeps the stored text (review on #3).
    details:
      r.isMedicationRelated === true
        ? null
        : "details" in r
          ? asText(r.details)?.trim() || null
          : undefined,
  };
  const problem = taskProblem(task);
  if (problem) return { ok: false, problem };
  return {
    ok: true,
    task: {
      ...task,
      name: task.name.trim(),
      shiftLabel:
        task.timeGroup === "named_shift"
          ? (task.shiftLabel ?? "").trim()
          : null,
    },
  };
}
export function parseRoutineInput(body: unknown): ParsedRoutine {
  const bad: ParsedRoutine = { ok: false, code: "BAD_REQUEST" };
  if (!body || typeof body !== "object" || Array.isArray(body)) return bad;
  const b = body as Record<string, unknown>;
  if (typeof b.circleId !== "string" || !UUID.test(b.circleId)) return bad;
  const templateId = b.templateId ?? null;
  if (
    templateId !== null &&
    (typeof templateId !== "string" || !UUID.test(templateId))
  )
    return bad;
  const expectedVersion = b.expectedVersion ?? null;
  if (
    expectedVersion !== null &&
    !(Number.isInteger(expectedVersion) && (expectedVersion as number) >= 1)
  )
    return bad;
  // A new routine has no version, and an edit needs the version it was based on (E-5).
  if ((templateId === null) !== (expectedVersion === null)) return bad;
  const name = asText(b.name)?.trim() ?? "";
  if (name.length < 1 || name.length > 120) return bad;
  if (!Array.isArray(b.tasks) || b.tasks.length > MAX_TASKS) return bad;
  const tasks: RoutineTaskInput[] = [];
  for (const [i, raw] of b.tasks.entries()) {
    const parsed = parseTask(raw);
    if (!parsed.ok) return { ...bad, taskIndex: i, problem: parsed.problem };
    tasks.push(parsed.task);
  }
  return {
    ok: true,
    value: {
      circleId: b.circleId,
      templateId: templateId as string | null,
      expectedVersion: expectedVersion as number | null,
      name,
      activate: b.activate === true,
      tasks,
    },
  };
}
/** The p_tasks argument of public.save_routine_template(). Order follows the list. */
export function toRpcTasks(tasks: RoutineTaskInput[]) {
  return tasks.map((t, i) => ({
    id: t.id,
    name: t.name,
    time_group: t.timeGroup,
    shift_label: t.shiftLabel,
    due_time: t.dueTime,
    is_medication_related: t.isMedicationRelated,
    category: t.category,
    // Sent only when given: an empty value clears the stored text, and a task without the key
    // keeps it (save_routine_template()). A medication task always sends the empty value.
    ...(t.details !== undefined ? { details: t.details ?? "" } : {}),
    sort_order: i + 1,
  }));
}
