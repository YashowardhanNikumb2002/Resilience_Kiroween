import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Category,
  RoutineTaskInput,
  TimeGroup,
} from "@/lib/routine-input";
/**
 * Reads the routine the owner edits. It is the active routine, or the newest one when none is
 * active (for example a draft from the intake). For a routine that is switched off, its tasks are
 * listed even though they are off too: submit_intake() creates them off, and the owner must see them
 * to review and switch the routine on. Only tasks the caregiver side made are listed:
 * clinician-recommended and plan-suggested tasks are not part of the template, and
 * save_routine_template() leaves them alone.
 */
export type EditableRoutine = {
  templateId: string;
  version: number;
  name: string;
  isActive: boolean;
  tasks: RoutineTaskInput[];
};
type Row = Record<string, unknown>;
export async function loadRoutine(
  supabase: SupabaseClient,
  circleId: string,
  /** A given routine, for example the intake's draft while another routine is on. */
  templateId?: string,
): Promise<
  { status: "ok"; routine: EditableRoutine | null } | { status: "error" }
> {
  let query = supabase
    .from("routine_templates")
    .select("id, name, is_active, version")
    .eq("circle_id", circleId);
  if (templateId) query = query.eq("id", templateId);
  const templates = await query
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1);
  if (templates.error) return { status: "error" };
  const t = (templates.data as Row[])[0];
  if (!t) return { status: "ok", routine: null };
  // A routine that is switched off (a draft from the intake) has its tasks switched off too, so
  // the owner sees all of them to edit. A routine that is on lists only the tasks that are on.
  let defsQuery = supabase
    .from("task_definitions")
    .select(
      "id, name, time_group, shift_label, due_time, is_medication_related, category, details",
    )
    .eq("template_id", t.id as string)
    .eq("origin", "caregiver");
  if (t.is_active === true) defsQuery = defsQuery.eq("is_active", true);
  const defs = await defsQuery.order("sort_order");
  if (defs.error) return { status: "error" };
  return {
    status: "ok",
    routine: {
      templateId: t.id as string,
      version: t.version as number,
      name: t.name as string,
      isActive: t.is_active === true,
      tasks: (defs.data as Row[]).map((d) => ({
        id: d.id as string,
        name: d.name as string,
        timeGroup: d.time_group as TimeGroup,
        shiftLabel: (d.shift_label as string | null) ?? null,
        dueTime: d.due_time ? (d.due_time as string).slice(0, 5) : null,
        isMedicationRelated: d.is_medication_related === true,
        category: d.category as Category,
        details: (d.details as string | null) ?? null,
      })),
    },
  };
}
