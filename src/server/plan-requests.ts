import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RoutineTaskInput } from "@/lib/routine-input";
/**
 * Requests to add a task (proposed task 2.13). Reads only. The database rules decide what each
 * person sees: the owner reads every request in the circle, a requester reads their own.
 */
export type PlanRequestStatus = "pending" | "approved" | "declined";
export type PlanRequest = {
  id: string;
  task: RoutineTaskInput;
  status: PlanRequestStatus;
  requestedBy: string;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
};
type Row = Record<string, unknown>;
const toRequest = (r: Row, names: Map<string, string>, someone: string) => ({
  id: r.id as string,
  task: {
    id: null,
    name: r.name as string,
    timeGroup: r.time_group as RoutineTaskInput["timeGroup"],
    shiftLabel: (r.shift_label as string | null) ?? null,
    dueTime: r.due_time ? (r.due_time as string).slice(0, 5) : null,
    isMedicationRelated: r.is_medication_related as boolean,
    category: r.category as RoutineTaskInput["category"],
  },
  status: r.status as PlanRequestStatus,
  requestedBy: names.get(r.created_by as string) ?? someone,
  requestedAt: r.created_at as string,
  decidedBy: r.decided_by
    ? (names.get(r.decided_by as string) ?? someone)
    : null,
  decidedAt: (r.decided_at as string | null) ?? null,
});
/** Pending requests first (oldest first), then the 10 most recently decided. */
export async function loadPlanRequests(
  supabase: SupabaseClient,
  circleId: string,
  someone: string,
): Promise<{
  pending: PlanRequest[];
  decided: PlanRequest[];
  timeZone: string;
} | null> {
  const circle = await supabase
    .from("care_circles")
    .select("time_zone")
    .eq("id", circleId)
    .maybeSingle();
  if (circle.error || !circle.data) return null;
  const { data, error } = await supabase
    .from("plan_task_requests")
    .select(
      "id, name, time_group, shift_label, due_time, is_medication_related, category, status, created_by, created_at, decided_by, decided_at",
    )
    .eq("circle_id", circleId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) return null;
  const rows = (data ?? []) as Row[];
  const ids = [
    ...new Set(
      rows.flatMap((r) => [r.created_by, r.decided_by]).filter(Boolean),
    ),
  ] as string[];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const people = await supabase
      .from("user_profiles")
      .select("id, display_name")
      .in("id", ids);
    if (people.error) return null;
    for (const p of people.data ?? [])
      names.set(p.id as string, p.display_name as string);
  }
  const all = rows.map((r) => toRequest(r, names, someone));
  return {
    timeZone: circle.data.time_zone as string,
    pending: all.filter((r) => r.status === "pending"),
    decided: all
      .filter((r) => r.status !== "pending")
      .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""))
      .slice(0, 10),
  };
}
/** How many requests wait for the owner, for the link in More. Null when it could not be read. */
export async function countPendingRequests(
  supabase: SupabaseClient,
  circleId: string,
): Promise<number | null> {
  const { count, error } = await supabase
    .from("plan_task_requests")
    .select("id", { count: "exact", head: true })
    .eq("circle_id", circleId)
    .eq("status", "pending");
  return error ? null : (count ?? 0);
}
