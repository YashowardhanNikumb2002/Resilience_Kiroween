import { requireUser } from "@/server/auth";
import { isUuid, readObject } from "@/server/member-api";

// POST /api/setup/finish (task 1.13, R15.8). The owner finishes the first-time setup through
// finish_owner_setup(): owner only, needs the required steps, one audit entry, and finishing twice
// keeps the first time. The screen never decides this; the database does.
const NO_STORE = { "cache-control": "no-store" };
const fail = (status: number, code: string) =>
  Response.json({ status: "error", code }, { status, headers: NO_STORE });

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const b = await readObject(request);
  if (!b || !isUuid(b.circleId)) return fail(400, "BAD_REQUEST");
  const { error } = await auth.supabase.rpc("finish_owner_setup", {
    p_circle_id: b.circleId,
  });
  if (error) {
    if (error.code === "42501") return fail(403, "ACCESS_DENIED");
    if (error.hint === "setup_steps_open") return fail(422, "BAD_REQUEST");
    return fail(500, "SAVE_FAILED");
  }
  return Response.json({ status: "ok" }, { headers: NO_STORE });
}
