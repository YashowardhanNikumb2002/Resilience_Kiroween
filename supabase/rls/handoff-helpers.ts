/**
 * Task 3.10 (OD-44): submit a handoff draft the way the screen does. Save the pre-selected choice
 * for every unfinished task of its shift (R5.8, with any changes), then submit with initials
 * (R5.6). Runs as the draft's author through the real API.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
export async function signAndSubmit(
  client: SupabaseClient,
  handoffId: string,
  initials = "TC",
  over: Record<string, string> = {},
  note: string | null = null,
): Promise<void> {
  const { data: row, error } = await client
    .from("handoffs")
    .select("circle_id, client_id, shift_id, version")
    .eq("id", handoffId)
    .single();
  if (error || !row) throw new Error(`draft ${handoffId}: ${error?.message}`);
  const summary = await client.rpc("handoff_summary", {
    p_shift_id: row.shift_id,
  });
  if (summary.error)
    throw new Error(`handoff_summary: ${summary.error.message}`);
  const tasks = (
    summary.data as {
      tasks: {
        task_definition_id: string;
        unfinished: boolean;
        default_choice: string | null;
      }[];
    }
  ).tasks;
  const choices = Object.fromEntries(
    tasks
      .filter((t) => t.unfinished)
      .map((t) => [
        t.task_definition_id,
        over[t.task_definition_id] ?? t.default_choice,
      ]),
  );
  const signed = await client.rpc("save_handoff_signoff", {
    p_circle_id: row.circle_id,
    p_client_id: row.client_id,
    p_expected_version: row.version,
    p_shift_id: row.shift_id,
    p_note: note,
    p_carry_choices: choices,
  });
  if (signed.error)
    throw new Error(`save_handoff_signoff: ${signed.error.message}`);
  const submitted = await client.rpc("submit_handoff", {
    p_handoff_id: handoffId,
    p_expected_version: (signed.data as { version: number }).version,
    p_initials: initials,
  });
  if (submitted.error)
    throw new Error(
      `submit_handoff: ${submitted.error.message} (${submitted.error.hint})`,
    );
}
