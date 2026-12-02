import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  readText,
  shiftError,
  shiftOk,
} from "@/server/shift-api";
import { isDate, isTime, zonedToUtc } from "@/server/zoned-time";

// POST /api/handoffs/draft (task 3.7, R5.4, R5.13, E-4, E-5). Autosaves the caller's handoff
// draft. The screen makes one client id per draft, so a retried first save returns the same draft.
// save_handoff_draft() checks who may write and the version; times come in as "HH:MM" in the
// circle's time zone.
const TEXT_MAX = 4000;
const TEXT_FIELDS = [
  ["completedCare", "p_completed_care"],
  ["exceptions", "p_exceptions"],
  ["observationHighlights", "p_observation_highlights"],
  ["incidentsResponse", "p_incidents_response"],
  ["nextShiftPriorities", "p_next_shift_priorities"],
] as const;

const optionalId = (v: unknown) =>
  v === "" || v === null || v === undefined ? null : isUuid(v) ? v : undefined;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const body = await readObject(request);
  const values =
    body?.values && typeof body.values === "object"
      ? (body.values as Record<string, unknown>)
      : null;
  const version = body?.expectedVersion;
  if (
    !body ||
    !values ||
    !isUuid(body.shiftId) ||
    !isUuid(body.clientId) ||
    !(
      version === null ||
      (Number.isInteger(version) && (version as number) > 0)
    )
  )
    return shiftError(400, "BAD_REQUEST");
  const caregiver = optionalId(values.coverageCaregiverId);
  const next = optionalId(values.nextCaregiverId);
  const date = values.coverageDate || null;
  const start = values.coverageStart || null;
  const end = values.coverageEnd || null;
  if (
    caregiver === undefined ||
    next === undefined ||
    (date !== null && !isDate(date)) ||
    (start !== null && !isTime(start)) ||
    (end !== null && !isTime(end))
  )
    return shiftError(400, "BAD_REQUEST");
  const texts: Record<string, string | null> = {};
  for (const [key, param] of TEXT_FIELDS) {
    const text = readText(values[key], TEXT_MAX);
    if (text === null) return shiftError(422, "TOO_LONG");
    texts[param] = text || null;
  }

  // The shift as the caller may read it gives the circle and its time zone.
  const shift = await auth.supabase
    .from("shifts")
    .select("circle_id, care_circles(time_zone)")
    .eq("id", body.shiftId)
    .maybeSingle();
  if (shift.error) return shiftError(500, "SAVE_FAILED");
  if (!shift.data) return shiftError(403, "ACCESS_DENIED");
  const circle = shift.data.care_circles as unknown as {
    time_zone: string;
  } | null;
  const timeZone = circle?.time_zone ?? "UTC";
  const startAt = date && start ? zonedToUtc(date, start, timeZone) : null;
  let endAt = date && end ? zonedToUtc(date, end, timeZone) : null;
  // An end at or before the start is on the next day (a night shift).
  if (startAt && endAt && end && endAt <= startAt)
    endAt = zonedToUtc(date as string, end, timeZone, 1);

  const args = {
    p_circle_id: shift.data.circle_id as string,
    p_client_id: body.clientId,
    p_shift_id: body.shiftId,
    p_coverage_caregiver_id: caregiver,
    p_coverage_date: date,
    p_coverage_start: startAt?.toISOString() ?? null,
    p_coverage_end: endAt?.toISOString() ?? null,
    p_next_caregiver_id: next,
    ...texts,
  };
  let saved = await auth.supabase.rpc("save_handoff_draft", {
    ...args,
    p_expected_version: version,
  });
  // A first save with no version creates the draft, or returns the one an earlier try created
  // without writing these values. Saving once more with its version writes them (a no-op when
  // nothing changed).
  if (!saved.error && version === null)
    saved = await auth.supabase.rpc("save_handoff_draft", {
      ...args,
      p_expected_version: (saved.data as { version: number }).version,
    });
  if (saved.error) return fromShiftDatabaseError(saved.error);
  const out = saved.data as { id: string; version: number };
  return shiftOk({ id: out.id, version: out.version });
}
