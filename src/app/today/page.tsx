import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { ShiftStartSection } from "@/components/shift/ShiftStartSection";
import { AvailabilityPrompt } from "@/components/today/AvailabilityPrompt";
import { IntakePrompt } from "@/components/today/IntakePrompt";
import { TaskRequestsPrompt } from "@/components/today/TaskRequestsPrompt";
import { TodaySummary } from "@/components/today/TodaySummary";
import { UI_LABELS } from "@/content/ui-labels";
import { loadIntakeProgress, loadMyAvailability } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
import { countPendingRequests } from "@/server/plan-requests";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
// This page only stacks sections. Each task owns its own component file, so tasks do not edit
// this page at the same time.
// The shift start section (task 3.6, formerly the Shift tab) comes ABOVE the summary, because
// R5.2 says carried-over items show first. Do not move the summary above it. Only the two setup
// reminders sit above the shift section (2026-12-04).
export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const { welcome } = await searchParams;
  const plan = await loadDayPlan(me.supabase, me.circleId, me.userId);
  // The reminder is for the owner, who alone fills in the intake (OD-46, R15.10).
  const canIntake = me.role === "owner";
  const progress = canIntake
    ? await loadIntakeProgress(me.supabase, me.circleId)
    : null;
  // The OWNER cannot open Today until step 1 of the intake is sent (R15.7; decided with Suchith,
  // 2026-11-29). The owner is the one who wrote the answers.
  // Joining caregivers do not fill in the intake (R15.9). The other screens and the safety page
  // stay reachable, and the database never depends on this.
  if (me.role === "owner" && progress && !progress.essentialsDone) {
    redirect("/more/intake?welcome=1");
  }
  // Every role is asked for availability once (R15.9). Straight after onboarding it comes next
  // (after the intake, for the owner). It can be skipped and never blocks anything.
  const availability = await loadMyAvailability(
    me.supabase,
    me.circleId,
    me.userId,
  );
  const needsAvailability =
    availability.status === "ok" && availability.value.version === null;
  if (welcome === "1" && needsAvailability) {
    redirect("/more/availability?welcome=1");
  }
  // Requests to add a task wait for the owner (proposed task 2.13). Unknown reads as none.
  const waitingRequests =
    me.role === "owner"
      ? ((await countPendingRequests(me.supabase, me.circleId)) ?? 0)
      : 0;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {UI_LABELS.todayTitle}
      </h1>
      {/* The setup reminders come first, above the shift sections, while setup is unfinished
          (Suchith, 2026-12-04; this moves them ahead of the carried-over items in R5.2, and
          Nishita has not approved this order yet). Both are reminders only and block nothing.
          Step 1 has the bar at the top of every screen. The intake card is the step 2 reminder. */}
      {progress && progress.essentialsDone && !progress.laterDone ? (
        <IntakePrompt essentialsDone />
      ) : null}
      {needsAvailability ? <AvailabilityPrompt /> : null}
      <ShiftStartSection>
        {waitingRequests > 0 ? (
          <TaskRequestsPrompt waiting={waitingRequests} />
        ) : null}
        {plan ? <TodaySummary plan={plan} /> : <OwnerNotice kind="error" />}
      </ShiftStartSection>
    </div>
  );
}
