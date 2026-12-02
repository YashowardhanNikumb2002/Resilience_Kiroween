import { requireUser } from "@/server/auth";
import { readJson, responder } from "@/server/moment-route";
import {
  loadMomentSetup,
  mapMomentError,
  parseQuickLog,
  quickLogArgs,
} from "@/server/moments";
// Log a moment (task 3.3, OD-44, R14).
// GET: what the sheet needs when it opens (the buttons shown first, the shift on now, the
// caller's moments to finish). POST: one tap on a moment button saves the moment at once,
// before any tip is shown (R14.3, Property T), through quick_log_observation().
export const dynamic = "force-dynamic";
export async function GET(): Promise<Response> {
  const done = responder("/api/moments");
  const setup = await loadMomentSetup();
  if (setup.status === "signed_out")
    return done(401, { status: "error", code: "SESSION_EXPIRED" });
  if (setup.status === "not_member")
    return done(404, { status: "error", code: "NOT_FOUND" });
  if (setup.status === "error")
    return done(503, { status: "error", code: "DB_UNAVAILABLE" });
  return done(200, {
    status: "ok",
    circleId: setup.circleId,
    timeZone: setup.timeZone,
    firstButtons: setup.firstButtons,
    shiftId: setup.shiftId,
    toFinish: setup.toFinish,
  });
}
export async function POST(request: Request): Promise<Response> {
  const done = responder("/api/moments");
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const input = parseQuickLog(await readJson(request));
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  const { data, error } = await auth.supabase.rpc(
    "quick_log_observation",
    quickLogArgs(input),
  );
  if (error) {
    const m = mapMomentError(error);
    return done(m.status, { status: "error", code: m.code, reason: m.reason });
  }
  return done(200, { status: "ok", moment: data });
}
