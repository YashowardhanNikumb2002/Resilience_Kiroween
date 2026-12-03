import "server-only";
import {
  parseOwnerSetupProgress,
  type OwnerSetupProgress,
} from "@/lib/owner-setup";
import { serverClient } from "./supabase";
/**
 * Data for the owner's first-time setup screen, `/setup` (task 1.13, R15.8). Runs as the signed-in
 * person; owner_setup_progress() checks the owner role again, so this module only chooses and
 * shapes, and never widens access.
 *
 * - `no_circle`: signed in, but in no care circle yet. The setup starts at the circle step.
 * - `not_owner`: in a circle, but not its owner. The setup is not for them.
 * - `ok`: the owner's circle and its progress.
 */
export type OwnerSetupLoad =
  | { status: "ok"; circleId: string; progress: OwnerSetupProgress }
  | { status: "no_circle" }
  | { status: "not_owner" }
  | { status: "error" };
export async function loadOwnerSetup(): Promise<OwnerSetupLoad> {
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.auth.getClaims();
    const userId = error ? null : (data?.claims?.sub ?? null);
    if (!userId) return { status: "error" };
    const { data: rows, error: rowError } = await supabase
      .from("memberships")
      .select("circle_id, role")
      .eq("user_id", userId)
      .is("removed_at", null);
    if (rowError) return { status: "error" };
    if (!rows || rows.length === 0) return { status: "no_circle" };
    const mine = rows.find((r) => r.role === "owner");
    if (!mine) return { status: "not_owner" };
    const circleId = mine.circle_id as string;
    const { data: raw, error: rpcError } = await supabase.rpc(
      "owner_setup_progress",
      { p_circle_id: circleId },
    );
    if (rpcError) return { status: "error" };
    const progress = parseOwnerSetupProgress(raw);
    if (!progress) return { status: "error" };
    return { status: "ok", circleId, progress };
  } catch {
    return { status: "error" };
  }
}
