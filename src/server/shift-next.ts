import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
/**
 * Time left, who is next and the preparation task for the shift screen (task 3.12, R16.2 to
 * R16.7). Runs as the caller: the preparation row is readable by every member, the card comes
 * from next_caregiver_card(), which returns only a name, a relationship and a picture key.
 */
export type NextCard = {
  preferredName: string;
  relationship: string | null;
  startsAt: string | null;
};
export type Prep = {
  version: number;
  status: "pending" | "done" | "not_needed";
  friendlyLine: string | null;
  leadMinutes: number;
};
export type ShiftNext = {
  /** The server's clock when this was loaded, so the first client render matches it. */
  loadedAt: number;
  circleId: string;
  shiftId: string;
  endsAt: string;
  next: NextCard | null;
  prep: Prep | null;
  /** The owner or a caregiver on the shift may update the preparation task. */
  canUpdatePrep: boolean;
};
export async function loadShiftNext(
  supabase: SupabaseClient,
  circleId: string,
  shiftId: string,
  endsAt: string,
  canUpdatePrep: boolean,
): Promise<ShiftNext | null> {
  const [card, prep] = await Promise.all([
    supabase.rpc("next_caregiver_card", {
      p_circle_id: circleId,
      p_shift_id: shiftId,
    }),
    supabase
      .from("shift_prep_tasks")
      .select("version, status, friendly_line, lead_minutes")
      .eq("shift_id", shiftId)
      .maybeSingle(),
  ]);
  if (card.error || prep.error) return null;
  const c = card.data as {
    found: boolean;
    preferred_name?: string;
    relationship_to_person?: string | null;
    starts_at?: string | null;
  };
  return {
    loadedAt: Date.now(),
    circleId,
    shiftId,
    endsAt,
    next:
      c?.found && c.preferred_name
        ? {
            preferredName: c.preferred_name,
            relationship: c.relationship_to_person ?? null,
            startsAt: c.starts_at ?? null,
          }
        : null,
    prep: prep.data
      ? {
          version: prep.data.version as number,
          status: prep.data.status as Prep["status"],
          friendlyLine: (prep.data.friendly_line as string | null) ?? null,
          leadMinutes: prep.data.lead_minutes as number,
        }
      : null,
    canUpdatePrep,
  };
}
