import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { AvailabilityPrompt } from "@/components/today/AvailabilityPrompt";
import { IntakePrompt } from "@/components/today/IntakePrompt";
import { TodaySummary } from "@/components/today/TodaySummary";
import { UI_LABELS } from "@/content/ui-labels";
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
  const plan = await loadDayPlan(me.supabase, me.circleId);
  // The reminder is for the people who can fill in the intake. It never blocks anything (R15.7).
  const canIntake = me.role === "owner" || me.role === "family_caregiver";
  const progress = canIntake
    ? await loadIntakeProgress(me.supabase, me.circleId)
    : null;
  // Straight after onboarding, the owner and family caregivers go to the intake when step 1 is
  // not sent yet. It only happens with the flag from the last onboarding step, so it cannot trap
  // anyone later. Professional helpers never see it.
  if (welcome === "1" && progress && !progress.essentialsDone) {
    redirect("/more/intake?welcome=1");
  }
  // Every role is asked for availability once. Straight after onboarding it comes next, after the
  // intake for the people who fill that in. It never blocks anything.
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
      {plan ? <TodaySummary plan={plan} /> : <OwnerNotice kind="error" />}
      {/* Step 1 has the bar at the top of every screen. This card is the step 2 reminder. */}
      {progress && progress.essentialsDone && !progress.laterDone ? (
        <IntakePrompt essentialsDone />
      ) : null}
      {/* Owners and family caregivers see the step 2 card first, because availability is in it. */}
      {needsAvailability && (!canIntake || progress?.laterDone) ? (
        <AvailabilityPrompt />
      ) : null}
    </div>
  );
}
