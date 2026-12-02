import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  joinTags,
  type GoodMoment,
  type GoodMomentRow,
} from "@/lib/good-moments";

export const GOOD_MOMENTS_LIMIT = 100;

export type GoodMomentsData =
  | {
      status: "ok";
      moments: GoodMoment[];
      names: Map<string, string>;
      timeZone: string;
      limited: boolean;
    }
  | { status: "error" };

/**
 * Reads the good moments the signed-in person may see (task 3.14, R14.11). The view runs as the
 * caller, so row-level security decides which rows come back: an owner or a family caregiver
 * reads every moment in the circle, and a professional helper only their own, the same as ABC
 * entries. Nothing here widens that. The note is the caregiver's own text, so it is never logged.
 */
export async function loadGoodMoments(
  supabase: SupabaseClient,
  circleId: string,
): Promise<GoodMomentsData> {
  const [rows, circle] = await Promise.all([
    supabase
      .from("good_moments_v")
      .select("id, observed_at, tag_key, note, author_id")
      .eq("circle_id", circleId)
      .order("observed_at", { ascending: false })
      .limit(GOOD_MOMENTS_LIMIT),
    supabase
      .from("care_circles")
      .select("time_zone")
      .eq("id", circleId)
      .maybeSingle(),
  ]);
  if (rows.error || circle.error || !circle.data) return { status: "error" };
  const data = (rows.data ?? []) as GoodMomentRow[];
  const moments = joinTags(data);
  const ids = [...new Set(moments.map((m) => m.authorId))];
  const names = new Map<string, string>();
  if (ids.length > 0) {
    const profiles = await supabase
      .from("user_profiles")
      .select("id, display_name")
      .in("id", ids);
    if (profiles.error) return { status: "error" };
    for (const p of profiles.data ?? [])
      names.set(p.id as string, p.display_name as string);
  }
  return {
    status: "ok",
    moments,
    names,
    timeZone: circle.data.time_zone as string,
    limited: data.length >= GOOD_MOMENTS_LIMIT,
  };
}
