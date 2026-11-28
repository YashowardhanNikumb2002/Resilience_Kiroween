import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CircleRole } from "@/content/standard-texts";
import { serverClient } from "./supabase";

/**
 * Finds the care circle and role of the signed-in person, for screens every member opens
 * (task 1.6). It only chooses what to show. The database rules still decide what any query
 * returns, and every write function checks the role again.
 */
export type MyCircle =
  | {
      status: "ok";
      userId: string;
      circleId: string;
      role: CircleRole;
      supabase: SupabaseClient;
    }
  | { status: "not_member" }
  | { status: "signed_out" }
  | { status: "error" };

export async function loadMyCircle(): Promise<MyCircle> {
  try {
    const supabase = await serverClient();
    const { data, error } = await supabase.auth.getClaims();
    const userId = error ? null : (data?.claims?.sub ?? null);
    // No verified session: the screen sends the person to sign-in instead of showing an error.
    if (!userId) return { status: "signed_out" };
    const { data: rows, error: rowError } = await supabase
      .from("memberships")
      .select("circle_id, role")
      .eq("user_id", userId)
      .is("removed_at", null)
      // A fixed order, so the same circle is chosen on every load.
      .order("created_at")
      .limit(1);
    if (rowError) return { status: "error" };
    const mine = rows?.[0];
    if (!mine) return { status: "not_member" };
    return {
      status: "ok",
      userId,
      circleId: mine.circle_id as string,
      role: mine.role as CircleRole,
      supabase,
    };
  } catch {
    return { status: "error" };
  }
}
