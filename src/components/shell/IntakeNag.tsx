import { IntakeNagBanner } from "@/components/shell/IntakeNagBanner";
import { loadIntakeProgress } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
/**
 * Shows the reminder to the owner while step 1 of the intake is not sent. R15.7 makes it the
 * owner's reminder, and joining caregivers are not asked to fill in the intake (R15.9), so family
 * caregivers and helpers do not see it (2026-11-29).
 * It reminds and never blocks: every screen, the safety page and the escalation notice stay
 * reachable. Any error or no session shows nothing. Step 2 (Later) never triggers this bar (R15.7).
 */
export async function IntakeNag() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return null;
  if (me.role !== "owner") return null;
  const progress = await loadIntakeProgress(me.supabase, me.circleId);
  if (!progress || progress.essentialsDone) return null;
  return <IntakeNagBanner />;
}
