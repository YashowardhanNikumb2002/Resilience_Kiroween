import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Reads for the clinician-recommended items screen (task 2.5, R13). Row-level security decides
 * what comes back: owners and family caregivers read every item, a professional helper reads
 * confirmed items only. Nothing here writes. Items are added and decided through
 * POST /api/recommendations and POST /api/recommendations/[id]/decide.
 */
export type RecommendationItem = {
  id: string;
  kind: string;
  title: string;
  details: string | null;
  clinicianName: string;
  recommendedOn: string;
  status: "proposed" | "confirmed" | "declined";
  enteredBy: string | null;
  createdAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  version: number;
};

type Row = Record<string, unknown>;

export async function loadRecommendations(
  supabase: SupabaseClient,
  circleId: string,
): Promise<
  | { status: "ok"; items: RecommendationItem[]; names: Map<string, string> }
  | { status: "error" }
> {
  const { data, error } = await supabase
    .from("clinician_recommendations")
    .select(
      "id, kind, title, details, clinician_name, recommended_on, status, created_by, created_at, decided_by, decided_at, version",
    )
    .eq("circle_id", circleId)
    .order("created_at", { ascending: false });
  if (error) return { status: "error" };
  const items = (data as Row[]).map((r): RecommendationItem => ({
    id: r.id as string,
    kind: r.kind as string,
    title: r.title as string,
    details: (r.details as string | null) ?? null,
    clinicianName: r.clinician_name as string,
    recommendedOn: r.recommended_on as string,
    status: r.status as RecommendationItem["status"],
    enteredBy: (r.created_by as string | null) ?? null,
    createdAt: r.created_at as string,
    decidedBy: (r.decided_by as string | null) ?? null,
    decidedAt: (r.decided_at as string | null) ?? null,
    version: r.version as number,
  }));
  const ids = [
    ...new Set(
      items.flatMap((i) => [i.enteredBy, i.decidedBy]).filter(Boolean),
    ),
  ] as string[];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const found = await supabase
      .from("user_profiles")
      .select("id, display_name")
      .in("id", ids);
    // A failed name read only means "a member" is shown instead of a name.
    if (!found.error)
      for (const p of found.data as Row[])
        names.set(p.id as string, p.display_name as string);
  }
  return { status: "ok", items, names };
}

/**
 * The text label for tasks made from a confirmed item (R13.4, R13.6): task id to
 * "who recommended it" and "when". Every member reads confirmed rows.
 */
export async function loadRecommendationLabels(
  supabase: SupabaseClient,
  taskIds: string[],
): Promise<Map<string, { by: string; on: string }>> {
  const out = new Map<string, { by: string; on: string }>();
  if (taskIds.length === 0) return out;
  const { data, error } = await supabase
    .from("clinician_recommendations")
    .select("resulting_task_definition_id, clinician_name, recommended_on")
    .eq("status", "confirmed")
    .in("resulting_task_definition_id", taskIds);
  // Without the label the task still shows. The label is an extra, not a gate.
  if (error) return out;
  for (const r of data as Row[])
    out.set(r.resulting_task_definition_id as string, {
      by: r.clinician_name as string,
      on: r.recommended_on as string,
    });
  return out;
}
