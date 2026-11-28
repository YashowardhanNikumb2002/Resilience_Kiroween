import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient } from "./supabase";

/**
 * Finds the care circle the signed-in person owns, for the owner screens (task 1.5).
 * This is a convenience for choosing what to show. The database rules still decide what any
 * query returns, and every write function checks the owner role again.
 */
export type OwnerCircle =
  | {
      status: "ok";
      userId: string;
      circleId: string;
      circleName: string;
      supabase: SupabaseClient;
    }
  | { status: "not_owner" }
  | { status: "error" };

export async function loadOwnerCircle(): Promise<OwnerCircle> {
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.auth.getClaims();
    const userId = error ? null : (data?.claims?.sub ?? null);
    if (!userId) return { status: "error" };
    // The member list policy shows a person their own active row at least, so this is safe for
    // every role. A helper or a removed member gets no owner row and sees the plain notice.
    const { data: rows, error: rowError } = await supabase
      .from("memberships")
      .select("circle_id, role")
      .eq("user_id", userId)
      .is("removed_at", null);
    if (rowError) return { status: "error" };
    const mine = (rows ?? []).find((r) => r.role === "owner");
    if (!mine) return { status: "not_owner" };
    const { data: circle, error: circleError } = await supabase
      .from("care_circles")
      .select("name")
      .eq("id", mine.circle_id)
      .maybeSingle();
    if (circleError || !circle) return { status: "error" };
    return {
      status: "ok",
      userId,
      circleId: mine.circle_id as string,
      circleName: circle.name as string,
      supabase,
    };
  } catch {
    return { status: "error" };
  }
}
