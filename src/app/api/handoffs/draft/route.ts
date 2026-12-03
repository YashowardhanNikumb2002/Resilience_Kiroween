import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";
import {
  fromShiftDatabaseError,
  readText,
  shiftError,
  shiftOk,
} from "@/server/shift-api";
// POST /api/handoffs/draft (tasks 3.7 and 3.10, R5.5, R5.13, E-4, E-5). Autosaves the caller's
// handoff draft: the one note and a choice for each unfinished task (OD-44). The screen makes one
// client id per draft, so a retried first save returns the same draft. save_handoff_signoff()
// checks who may write, the choices and the version. The note is never logged (P-4).
const NOTE_MAX = 2000;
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
  const note = readText(values.note, NOTE_MAX);
  if (note === null) return shiftError(422, "TOO_LONG");
  const choices = values.choices;
  if (
    !choices ||
    typeof choices !== "object" ||
    Array.isArray(choices) ||
    Object.keys(choices).length > 100 ||
    !Object.entries(choices).every(
      ([k, v]) => isUuid(k) && (v === "add" || v === "dont_add"),
    )
  )
    return shiftError(400, "BAD_REQUEST");
  // The shift as the caller may read it gives the circle.
  const shift = await auth.supabase
    .from("shifts")
    .select("circle_id")
    .eq("id", body.shiftId)
    .maybeSingle();
  if (shift.error) return shiftError(500, "SAVE_FAILED");
  if (!shift.data) return shiftError(403, "ACCESS_DENIED");
  const args = {
    p_circle_id: shift.data.circle_id as string,
    p_client_id: body.clientId,
    p_shift_id: body.shiftId,
    p_note: note || null,
    p_carry_choices: choices,
  };
  let saved = await auth.supabase.rpc("save_handoff_signoff", {
    ...args,
    p_expected_version: version,
  });
  // A first save with no version creates the draft, or returns the one an earlier try created
  // without writing these values. Saving once more with its version writes them (a no-op when
  // nothing changed). The same path is "Keep my version" after a conflict (E-5).
  if (!saved.error && version === null)
    saved = await auth.supabase.rpc("save_handoff_signoff", {
      ...args,
      p_expected_version: (saved.data as { version: number }).version,
    });
  if (saved.error) return fromShiftDatabaseError(saved.error);
  const out = saved.data as { id: string; version: number };
  return shiftOk({ id: out.id, version: out.version });
}
