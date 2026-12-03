import "server-only";
import type { ShiftErrorCode } from "@/content/shift-labels";
/**
 * Shared parts of the shift and handoff routes (tasks 3.6 and 3.7). A refusal becomes one code
 * from a fixed list; the database text is never forwarded. A missing record and a forbidden one
 * are both ACCESS_DENIED (E-3).
 */
const NO_STORE = { "cache-control": "no-store" };
const BY_HINT: Record<string, [number, ShiftErrorCode]> = {
  shift_not_open_yet: [409, "SHIFT_NOT_OPEN_YET"],
  shift_ended: [409, "SHIFT_ENDED"],
  version_conflict: [409, "VERSION_CONFLICT"],
  caregiver_not_in_circle: [422, "CAREGIVER_NOT_IN_CIRCLE"],
  coverage_required: [422, "COVERAGE_REQUIRED"],
  confirm_nothing_in_exceptions: [422, "CONFIRM_NOTHING_IN_EXCEPTIONS"],
  confirm_nothing_in_priorities: [422, "CONFIRM_NOTHING_IN_PRIORITIES"],
  // Task 3.10 (OD-44).
  initials_required: [422, "INITIALS_REQUIRED"],
  carry_choice_required: [422, "CARRY_CHOICE_REQUIRED"],
  carry_choices_invalid: [400, "BAD_REQUEST"],
  note_too_long: [422, "TOO_LONG"],
  shift_handoff_submitted: [409, "SHIFT_HANDOFF_SUBMITTED"],
  handoff_submitted: [409, "HANDOFF_SUBMITTED"],
  handoff_draft: [409, "HANDOFF_DRAFT"],
  item_not_open: [409, "ITEM_NOT_OPEN"],
  reason_required: [422, "REASON_REQUIRED"],
  medication_in_note: [422, "MEDICATION_IN_NOTE"],
  no_profile: [409, "NO_PROFILE"],
  note_not_proposed: [409, "NOTE_NOT_PROPOSED"],
};
export function shiftError(
  status: number,
  code: ShiftErrorCode,
  extra: Record<string, unknown> = {},
): Response {
  return Response.json(
    { status: "error", code, ...extra },
    { status, headers: NO_STORE },
  );
}
/** The status and code for a database refusal; SAVE_FAILED when it is not a known one. */
export function shiftErrorCode(error: {
  code?: string;
  hint?: string;
}): [number, ShiftErrorCode] {
  if (error.code === "42501") return [403, "ACCESS_DENIED"];
  const known = error.hint ? BY_HINT[error.hint] : undefined;
  if (known) return known;
  return [500, "SAVE_FAILED"];
}
export function fromShiftDatabaseError(error: {
  code?: string;
  hint?: string;
}): Response {
  const [status, code] = shiftErrorCode(error);
  return shiftError(status, code);
}
export function shiftOk(body: Record<string, unknown> = {}): Response {
  return Response.json({ status: "ok", ...body }, { headers: NO_STORE });
}
/** Trimmed text within a length limit, "" for empty, or null when it is not text or too long. */
export function readText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length > max ? null : text;
}
