import { loadMyCircle } from "@/server/my-circle";
import { loadShiftNext } from "@/server/shift-next";
import { ShiftNextPanel } from "./ShiftNextPanel";
/**
 * Time left, who is next and the preparation task (task 3.12, R16). Loads its own data, so the
 * shift page only places it. Nothing shows if it cannot load; the rest of the page is unaffected.
 */
export async function ShiftNextSection({
  shiftId,
  endsAt,
  startsAt,
  timeZone,
}: {
  shiftId: string;
  endsAt: string;
  startsAt: string;
  timeZone: string;
}) {
  const me = await loadMyCircle();
  if (me.status !== "ok") return null;
  const mine = await me.supabase
    .from("shift_assignments")
    .select("user_id")
    .eq("shift_id", shiftId)
    .eq("user_id", me.userId)
    .maybeSingle();
  if (mine.error) return null;
  const data = await loadShiftNext(
    me.supabase,
    me.circleId,
    shiftId,
    endsAt,
    me.role === "owner" || Boolean(mine.data),
  );
  if (!data) return null;
  return <ShiftNextPanel data={data} startsAt={startsAt} timeZone={timeZone} />;
}
