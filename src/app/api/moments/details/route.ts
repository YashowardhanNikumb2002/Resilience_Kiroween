import { requireUser } from "@/server/auth";
import { readJson, responder } from "@/server/moment-route";
import type { RedFlagRule } from "@/server/guidance/engine";
import {
  detailsArgs,
  mapMomentError,
  parseDetails,
  wordsRaiseRedFlag,
} from "@/server/moments";
// POST /api/moments/details (task 3.3, R14.4, R14.9, R6): saves the whole moment through
// save_abc_observation(): a few words, before and after, the `whatHelped` note, the things checked,
// the outcome, and whether the urgent notice showed for this moment. A moment that starts with
// typed words is created here. An edit needs the version it opened (409 when it changed).
// The urgent flag is the browser's value OR the server's own check of the words (review on #137),
// so a client bug or a changed request cannot hide a red-flag moment from the next caregiver.
// The database never turns the flag off again (escalation_kept).
export async function POST(request: Request): Promise<Response> {
  const done = responder("/api/moments/details");
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const input = parseDetails(await readJson(request));
  if (!input) return done(422, { status: "error", code: "VALIDATION_FAILED" });
  const rules = await auth.supabase
    .from("red_flag_rules")
    .select("id, slug, category, kind, pattern_or_params");
  const urgent =
    input.urgent ||
    wordsRaiseRedFlag(
      input.behavior,
      rules.error ? [] : ((rules.data ?? []) as RedFlagRule[]),
    );
  const { data, error } = await auth.supabase.rpc(
    "save_abc_observation",
    detailsArgs({ ...input, urgent }),
  );
  if (error) {
    const m = mapMomentError(error);
    return done(m.status, { status: "error", code: m.code, reason: m.reason });
  }
  return done(200, { status: "ok", moment: data });
}
