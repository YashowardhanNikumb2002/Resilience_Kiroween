import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
/**
 * Can the signed-in person edit this circle's plan? True for the owner, and for a member the
 * owner switched "Can edit the plan" on for (R4.1, R20.1, OD-42). Asks has_access() in the
 * database, so the rule lives in one place and a changed switch takes effect at once. It only
 * chooses what to show. Once plan_task_requests exists (task 2.13), save_routine_template() is owner
 * only and a member with the switch sends a request instead (R4.19, proposed).
 */
export async function canEditPlan(
  supabase: SupabaseClient,
  circleId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_access", {
    p_circle_id: circleId,
    p_switch: "edit_plan",
  });
  return !error && data === true;
}
