import "server-only";
import type { OwnerErrorCode } from "@/content/owner-labels";

/**
 * Shared parts of the member and consent routes (task 1.5).
 *
 * The database functions do the real checks. Here a refusal becomes one code from a fixed list,
 * so the screen can show its own wording and never a database message. A missing record and a
 * forbidden one both come back as ACCESS_DENIED (E-3): the SQLSTATE 42501 covers both, and the
 * hint that tells the test cases apart is dropped here on purpose.
 *
 * Status codes differ between routes: these routes answer 403 ACCESS_DENIED, and the task entry
 * route (2.2) answers 404 NOT_FOUND. The screens do not branch on the status, and
 * `ownerErrorText()` shows the same text for both codes.
 */
const NO_STORE = { "cache-control": "no-store" };

const BY_HINT: Record<string, [number, OwnerErrorCode]> = {
  email_invalid: [422, "EMAIL_INVALID"],
  role_not_invitable: [422, "ROLE_NOT_ALLOWED"],
  role_not_assignable: [422, "ROLE_NOT_ALLOWED"],
  last_owner: [409, "LAST_OWNER"],
  version_conflict: [409, "VERSION_CONFLICT"],
  consent_date_future: [422, "CONSENT_DATE_FUTURE"],
  invite_not_open: [409, "INVITE_NOT_OPEN"],
  member_in_this_circle: [409, "MEMBER_IN_THIS_CIRCLE"],
  member_in_other_circle: [409, "MEMBER_IN_OTHER_CIRCLE"],
  no_profile: [409, "NO_PROFILE"],
  recommender_missing: [422, "RECOMMENDER_MISSING"],
  recommended_on_future: [422, "RECOMMENDED_ON_FUTURE"],
  medication_entry_off: [422, "MEDICATION_ENTRY_OFF"],
  kind_required: [422, "RECOMMENDATION_KIND_REQUIRED"],
  title_required: [422, "RECOMMENDATION_TITLE_REQUIRED"],
  details_too_long: [422, "RECOMMENDATION_DETAILS_TOO_LONG"],
  medication_words: [422, "RECOMMENDATION_MEDICATION_WORDS"],
  // Extra details on a task (review on #115, migration 20261202081000).
  diagnosis_words: [422, "DIAGNOSIS_WORDS"],
  recommendation_decided: [409, "RECOMMENDATION_DECIDED"],
  time_group_required: [422, "RECOMMENDATION_TIME_REQUIRED"],
  shift_label_invalid: [422, "RECOMMENDATION_SHIFT_NAME"],
  dates_invalid: [422, "RECOMMENDATION_DATES_INVALID"],
  task_details_too_long: [422, "TASK_DETAILS_TOO_LONG"],
  // No extra details on a medication task (review on #3, migration 20261202085000).
  details_on_medication_task: [422, "DETAILS_ON_MEDICATION_TASK"],
  answers_invalid: [422, "ANSWERS_INVALID"],
  situations_invalid: [422, "ANSWERS_INVALID"],
  preferred_name_invalid: [422, "PREFERRED_NAME_INVALID"],
  preferred_name_required: [422, "PREFERRED_NAME_REQUIRED"],
  routine_invalid: [422, "ROUTINE_INVALID"],
  nothing_to_submit: [409, "NOTHING_TO_SUBMIT"],
  owner_creates_profile: [403, "OWNER_CREATES_PROFILE"],
  not_a_draft: [409, "NOT_A_DRAFT"],
  availability_invalid: [422, "AVAILABILITY_INVALID"],
  limits_too_long: [422, "LIMITS_TOO_LONG"],
  owner_must_activate: [403, "OWNER_MUST_ACTIVATE"],
  // A save to a step 1 section after step 1 is sent (review on #121).
  step1_closed: [409, "STEP1_CLOSED"],
  access_change_invalid: [422, "BAD_REQUEST"],
  not_owner_or_no_member: [403, "ACCESS_DENIED"],
  // Task 2.13: requests to add a task.
  task_invalid: [422, "ROUTINE_INVALID"],
  too_many_open: [409, "TASK_REQUEST_LIMIT"],
  request_decided: [409, "TASK_REQUEST_DECIDED"],
  no_active_routine: [409, "NO_ACTIVE_ROUTINE"],
};

export function errorResponse(status: number, code: OwnerErrorCode): Response {
  return Response.json(
    { status: "error", code },
    { status, headers: NO_STORE },
  );
}

/** Turns a database error into a response. Never forwards the database text. */
export function fromDatabaseError(error: {
  code?: string;
  hint?: string;
}): Response {
  // These two refusals also use 42501, but the person is a member and the reason is safe to say.
  const explained =
    error.hint === "owner_creates_profile" ||
    error.hint === "owner_must_activate";
  if (error.code === "42501" && !explained)
    return errorResponse(403, "ACCESS_DENIED");
  const known = error.hint ? BY_HINT[error.hint] : undefined;
  if (known) return errorResponse(known[0], known[1]);
  return errorResponse(500, "SAVE_FAILED");
}

export function ok(body: Record<string, unknown> = {}): Response {
  return Response.json({ status: "ok", ...body }, { headers: NO_STORE });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && UUID.test(v);

/** Reads a JSON object body. Returns null for anything else. */
export async function readObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export const INVITABLE_ROLES = [
  "owner",
  "family_caregiver",
  "professional_helper",
] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];
export const isInvitableRole = (v: unknown): v is InvitableRole =>
  typeof v === "string" && (INVITABLE_ROLES as readonly string[]).includes(v);
