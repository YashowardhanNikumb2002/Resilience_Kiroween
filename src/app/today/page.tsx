import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { TodaySummary } from "@/components/today/TodaySummary";
import { UI_LABELS } from "@/content/ui-labels";
import { loadMyCircle } from "@/server/my-circle";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
// This page only stacks sections. Each task owns its own component file, so tasks do not edit
// this page at the same time.
// Task 3.6 adds the shift start section ABOVE the summary, because R5.2 says carried-over
// items show first. Do not add it below.
export default async function TodayPage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const plan = await loadDayPlan(me.supabase, me.circleId, me.userId);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {UI_LABELS.todayTitle}
      </h1>
      {/* 3.6: <ShiftStartSection /> goes here */}
      {plan ? <TodaySummary plan={plan} /> : <OwnerNotice kind="error" />}
    </div>
  );
}
