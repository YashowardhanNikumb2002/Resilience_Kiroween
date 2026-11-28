import "server-only";
import { loadMyCircle } from "./my-circle";
/**
 * The name of the signed-in person's care circle, for the page header. Returns null when there is
 * no session, no membership, or any error, so the header just shows nothing. It only chooses what
 * to show: the database rules decide what the query returns.
 */
export async function loadCircleName(): Promise<string | null> {
  const mine = await loadMyCircle();
  if (mine.status !== "ok") return null;
  try {
    const { data, error } = await mine.supabase
      .from("care_circles")
      .select("name")
      .eq("id", mine.circleId)
      .maybeSingle();
    if (error || !data || typeof data.name !== "string") return null;
    return data.name;
  } catch {
    return null;
  }
}
