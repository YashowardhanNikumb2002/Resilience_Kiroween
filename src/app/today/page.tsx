import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { AvailabilityPrompt } from "@/components/today/AvailabilityPrompt";
import { IntakePrompt } from "@/components/today/IntakePrompt";
import { TodaySummary } from "@/components/today/TodaySummary";
import { UI_LABELS } from "@/content/ui-labels";
import { todayReminders } from "@/lib/today-reminders";
import { loadIntakeProgress, loadMyAvailability } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
// This page only stacks sections. Each task owns its own component file, so tasks do not edit
// this page at the same time.
// Task 3.6 adds the shift start section ABOVE the summary, because R5.2 says carried-over
// items show first. Do not add it below.
export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const { welcome } = await searchParams;
  const plan = await loadDayPlan(me.supabase, me.circleId, me.userId);
  // The reminder is for the owner, who fills in the intake (R15.7, R15.9).
  const canIntake = me.role === "owner";
  const progress = canIntake
    ? await loadIntakeProgress(me.supabase, me.circleId)
    : null;
  // The OWNER cannot open Today until step 1 of the intake is sent (decided with Suchith,
  // 2026-11-29; this is stricter than R15.7, which asks only for a reminder, so R15.7 needs a
  // one-line change if the team keeps it). The owner is the one who wrote the answers.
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
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {UI_LABELS.todayTitle}
      </h1>
      {/* 3.6: <ShiftStartSection /> goes here */}
      {/* The setup reminders come before the day's summary, so they are seen first (2026-11-30).
          They stay below the shift start section: carried-over items show first (R5.2).
          "Finish setting up" comes first, then availability (Suchith, 2026-12-01). Nishita has not
          approved this order yet. Both are reminders only and block nothing. */}
      {/* Step 1 has the bar at the top of every screen. "Finish setting up" is the step 2
          reminder. The order lives in todayReminders(), which has its own test. */}
      {todayReminders({
        stepTwoOpen: Boolean(
          progress && progress.essentialsDone && !progress.laterDone,
        ),
        needsAvailability,
      }).map((r) =>
        r === "finishSetup" ? (
          <IntakePrompt key={r} essentialsDone />
        ) : (
          <AvailabilityPrompt key={r} />
        ),
      )}
      {plan ? <TodaySummary plan={plan} /> : <OwnerNotice kind="error" />}
    </div>
  );
}
