import { safeLog, safeLogError, type ErrorCode } from "@/server/safe-log";
import { serverClient } from "@/server/supabase";
import {
  mapDbError,
  mergeEdit,
  parseTaskEntryInput,
  toRpcArgs,
} from "@/server/task-entries";

// POST /api/tasks/entries (task 2.2, R4, E-2 to E-5). Creates or edits one task entry for the
// signed-in person through public.save_task_entry(), which runs the database rules. The body
// carries the screen's `clientId`, so a retry after a dropped connection returns the same entry
// (E-4), and `expectedVersion` for an edit, so a stale edit gets 409 with the latest entry (E-5).
// Responses never include database messages or the entry's notes in the log (P-4).
const ROUTE = "/api/tasks/entries" as const;
/**
 * The caller's started shift that has not ended, or null. Read as the caller (row-level security
 * applies). With two (a rare overlap), the one that started last.
 */
async function runningShiftId(
  supabase: Awaited<ReturnType<typeof serverClient>>,
  circleId: string,
  userId: string,
): Promise<string | null> {
  const nowIso = new Date().toISOString();
  const [shifts, mine] = await Promise.all([
    supabase
      .from("shifts")
      .select("id, started_at")
      .eq("circle_id", circleId)
      .not("started_at", "is", null)
      .gt("ends_at", nowIso)
      .order("started_at", { ascending: false })
      .limit(20),
    supabase
      .from("shift_assignments")
      .select("shift_id")
      .eq("circle_id", circleId)
      .eq("user_id", userId),
  ]);
  if (shifts.error || mine.error) return null;
  const own = new Set((mine.data ?? []).map((a) => a.shift_id as string));
  const found = (shifts.data ?? []).find((s) => own.has(s.id as string));
  return (found?.id as string | undefined) ?? null;
}
const NO_STORE = { "cache-control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const done = (
    status: number,
    body: { status: "ok" | "error"; code?: ErrorCode } & Record<
      string,
      unknown
    >,
  ) => {
    const fields = {
      route: ROUTE,
      status,
      code: body.code ?? "OK",
      latencyMs: Date.now() - started,
    };
    if (status >= 500) safeLogError("request_done", fields);
    else safeLog("request_done", fields);
    return Response.json(body, { status, headers: NO_STORE });
  };

  const supabase = await serverClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub)
    return done(401, { status: "error", code: "SESSION_EXPIRED" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return done(422, {
      status: "error",
      code: "VALIDATION_FAILED",
      fieldErrors: { status: "invalid_body" },
    });
  }
  // An edit changes only the fields it sends: fill in the rest from the stored entry, read as
  // this caller (row-level security applies). A create is taken as sent.
  if (
    body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    (body as Record<string, unknown>).expectedVersion != null
  ) {
    const b = body as Record<string, unknown>;
    if (typeof b.circleId === "string" && typeof b.clientId === "string") {
      const { data: stored } = await supabase
        .from("task_entries")
        .select("*")
        .eq("circle_id", b.circleId)
        .eq("client_id", b.clientId)
        .maybeSingle();
      if (stored) body = mergeEdit(b, stored);
    }
  }
  const parsed = parseTaskEntryInput(body);
  if (!parsed.ok)
    return done(422, {
      status: "error",
      code: "VALIDATION_FAILED",
      fieldErrors: parsed.fieldErrors,
    });

  // A task recorded while the caller's own shift is running belongs to that shift, so the handoff
  // lists it with its status and support level (R5.4, J1 step 8). The Tasks screen sends no shift.
  const input = parsed.value.shiftId
    ? parsed.value
    : {
        ...parsed.value,
        shiftId: await runningShiftId(
          supabase,
          parsed.value.circleId,
          auth.claims.sub,
        ),
      };
  const { data, error } = await supabase.rpc(
    "save_task_entry",
    toRpcArgs(input),
  );
  if (!error) {
    const saved = data as { id: string; version: number };
    return done(200, { status: "ok", id: saved.id, version: saved.version });
  }
  const mapped = mapDbError(error);
  if (mapped.code === "VERSION_CONFLICT") {
    // The latest entry, so the conflict dialog can show both (E-5). Row-level security applies.
    const { data: latest } = await supabase
      .from("task_entries")
      .select("*")
      .eq("circle_id", parsed.value.circleId)
      .eq("client_id", parsed.value.clientId)
      .maybeSingle();
    return done(409, { status: "error", code: mapped.code, latest });
  }
  return done(mapped.status, {
    status: "error",
    code: mapped.code,
    ...(mapped.reason ? { reason: mapped.reason } : {}),
  });
}
