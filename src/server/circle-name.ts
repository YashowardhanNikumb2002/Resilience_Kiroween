import "server-only";
import { circleDisplayName } from "@/lib/circle-display-name";
import { loadMyCircle } from "./my-circle";
/**
 * The name of the signed-in person's care circle, for the page header. A demo circle shows the
 * person's preferred name (see circleDisplayName). Returns null when there is
 * no session, no membership, or any error, so the header just shows nothing. It only chooses what
 * to show: the database rules decide what the query returns.
 */
export async function loadCircleName(): Promise<string | null> {
  const mine = await loadMyCircle();
  if (mine.status !== "ok") return null;
  try {
    const [circle, person] = await Promise.all([
      mine.supabase
        .from("care_circles")
        .select("name")
        .eq("id", mine.circleId)
        .maybeSingle(),
      mine.supabase
        .from("person_profiles")
        .select("preferred_name")
        .eq("circle_id", mine.circleId)
        .maybeSingle(),
    ]);
    const { data, error } = circle;
    if (error || !data || typeof data.name !== "string") return null;
    // A failed profile lookup just keeps the stored name.
    const preferred =
      !person.error && typeof person.data?.preferred_name === "string"
        ? person.data.preferred_name
        : null;
    return circleDisplayName(data.name, preferred);
  } catch {
    return null;
  }
}
