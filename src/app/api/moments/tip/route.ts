import { requireUser } from "@/server/auth";
import { readJson, responder } from "@/server/moment-route";
import { mapMomentError, parseTip, tipArgs } from "@/server/moments";
// POST /api/moments/tip (task 3.3 with 4.5, R14.8, R14.17): `tipTriedButton` links one approved
// tip from the response shown to the moment, and `didItHelp` sets the outcome, through
// link_guidance_tip(). The database checks the tip is an approved option of that response.
export async function POST(request: Request): Promise<Response> {
  const done = responder("/api/moments/tip");
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const input = parseTip(await readJson(request));
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  const { data, error } = await auth.supabase.rpc(
    "link_guidance_tip",
    tipArgs(input),
  );
  if (error) {
    const m = mapMomentError(error);
    return done(m.status, { status: "error", code: m.code, reason: m.reason });
  }
  return done(200, { status: "ok", moment: data });
}
