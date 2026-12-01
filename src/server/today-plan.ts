import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadRecommendationLabels } from "./recommendations";
/**
 * Reads for the Today and Tasks screens (task 2.3). Row-level security decides what comes
 * back. Nothing here writes: entries are saved through POST /api/tasks/entries, and
 * clinician-entered care contacts are only read (S-1).
 */
export type PlanTask = {
  id: string;
  name: string;
  timeGroup: "morning" | "afternoon" | "evening" | "named_shift";
  shiftLabel: string | null;
  dueTime: string | null;
  isMedication: boolean;
  /** Extra details for everyone in the care circle (helpers too). Null when empty. */
  details: string | null;
  /** Set when the task came from a confirmed item the care team recommended (R13.4, R13.6). */
  recommendedBy: { by: string; on: string } | null;
};
export type PlanEntry = {
  id: string;
  clientId: string;
  taskDefinitionId: string;
  status: string;
  supportLevel: string | null;
  medEntryType: string | null;
  medicationConcern: boolean;
  /** Null for a concern saved before the kind was stored; the screen reads it as "unsure". */
  medicationConcernKind: string | null;
  notDoneChoices: string[];
  contextNote: string | null;
  version: number;
};
export type CareContact = { title: string; details: string | null };
export type DayPlan = {
  circleId: string;
  /** The signed-in person, so a draft on this device is kept for that person only. */
  userId: string;
  date: string;
  tasks: PlanTask[];
  entries: PlanEntry[];
  contacts: CareContact[];
};
type Row = Record<string, unknown>;
/** Today's date in the circle's time zone, as YYYY-MM-DD. */
export function dayInZone(zone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}
export async function loadDayPlan(
  supabase: SupabaseClient,
  circleId: string,
  userId: string,
): Promise<DayPlan | null> {
  const circle = await supabase
    .from("care_circles")
    .select("time_zone")
    .eq("id", circleId)
    .maybeSingle();
  if (circle.error || !circle.data) return null;
  const date = dayInZone(circle.data.time_zone as string);
  const [defs, entries, contacts] = await Promise.all([
    supabase
      .from("task_definitions")
      .select(
        "id, name, time_group, shift_label, due_time, is_medication_related, sort_order, details, template_id, routine_templates(is_active)",
      )
      .eq("circle_id", circleId)
      .eq("is_active", true)
      .or(`valid_from.is.null,valid_from.lte.${date}`)
      .or(`valid_to.is.null,valid_to.gte.${date}`)
      .order("sort_order")
      .order("due_time", { nullsFirst: false }),
    supabase
      .from("task_entries")
      .select(
        "id, client_id, task_definition_id, status, support_level, med_entry_type, medication_concern, medication_concern_kind, not_done_choices, context_note, version, updated_at",
      )
      .eq("circle_id", circleId)
      .eq("entry_date", date)
      .order("updated_at", { ascending: false }),
    supabase
      .from("clinician_instructions")
      .select("title, details")
      .eq("circle_id", circleId)
      .eq("kind", "care_contact")
      .not("confirmed_at", "is", null)
      .order("created_at"),
  ]);
  if (defs.error || entries.error) return null;
  // A task of a routine that is switched off (for example the draft from the intake) is not part
  // of the plan, even if the task itself is on. Tasks with no routine (clinician-recommended ones)
  // always count.
  const inPlan = (defs.data as Row[]).filter((d) => {
    if (d.template_id === null || d.template_id === undefined) return true;
    const t = d.routine_templates as Row | Row[] | null;
    const template = Array.isArray(t) ? t[0] : t;
    return template?.is_active === true;
  });
  const labels = await loadRecommendationLabels(
    supabase,
    inPlan.map((d) => d.id as string),
  );
  const tasks: PlanTask[] = inPlan.map((d) => ({
    id: d.id as string,
    name: d.name as string,
    timeGroup: d.time_group as PlanTask["timeGroup"],
    shiftLabel: (d.shift_label as string | null) ?? null,
    dueTime: d.due_time ? (d.due_time as string).slice(0, 5) : null,
    isMedication: d.is_medication_related === true,
    details: (d.details as string | null) ?? null,
    recommendedBy: labels.get(d.id as string) ?? null,
  }));
  // The latest entry for each task is the one shown.
  const latest = new Map<string, PlanEntry>();
  for (const e of entries.data as Row[]) {
    const taskId = e.task_definition_id as string;
    if (latest.has(taskId)) continue;
    latest.set(taskId, {
      id: e.id as string,
      clientId: e.client_id as string,
      taskDefinitionId: taskId,
      status: e.status as string,
      supportLevel: (e.support_level as string | null) ?? null,
      medEntryType: (e.med_entry_type as string | null) ?? null,
      medicationConcern: e.medication_concern === true,
      medicationConcernKind:
        (e.medication_concern_kind as string | null) ?? null,
      notDoneChoices: (e.not_done_choices as string[] | null) ?? [],
      contextNote: (e.context_note as string | null) ?? null,
      version: e.version as number,
    });
  }
  const taskIds = new Set(tasks.map((t) => t.id));
  return {
    circleId,
    userId,
    date,
    tasks,
    // Only entries of tasks that are in the plan, so "x of y recorded" never exceeds y.
    entries: [...latest.values()].filter((e) =>
      taskIds.has(e.taskDefinitionId),
    ),
    // A failed contact read only means no contacts are shown; the notice line still shows.
    contacts: contacts.error
      ? []
      : (contacts.data as Row[]).map((c) => ({
          title: c.title as string,
          details: (c.details as string | null) ?? null,
        })),
  };
}
