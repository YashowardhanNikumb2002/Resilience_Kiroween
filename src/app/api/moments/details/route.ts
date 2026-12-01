import { requireUser } from "@/server/auth";
import { readJson, responder } from "@/server/moment-route";
import { detailsArgs, mapMomentError, parseDetails } from "@/server/moments";
// POST /api/moments/details (task 3.3, R14.4, R14.9, R6): saves the whole moment through
// save_abc_observation(): a few words, before and after, the `whatHelped` note, the things checked,
// the outcome, and whether the urgent notice showed for this moment. A moment that starts with
// typed words is created here. An edit needs the version it opened (409 when it changed).
export async function POST(request: Request): Promise<Response> {
  const done = responder("/api/moments/details");
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const input = parseDetails(await readJson(request));
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  const { data, error } = await auth.supabase.rpc(
    "save_abc_observation",
    detailsArgs(input),
  );
  if (error) {
    const m = mapMomentError(error);
    return done(m.status, { status: "error", code: m.code, reason: m.reason });
  }
  return done(200, { status: "ok", moment: data });
}
