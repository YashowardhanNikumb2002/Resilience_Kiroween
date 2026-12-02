import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { ShiftStartSection } from "@/components/shift/ShiftStartSection";
import { TodaySummary } from "@/components/today/TodaySummary";
import { UI_LABELS } from "@/content/ui-labels";
import { loadMyCircle } from "@/server/my-circle";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
// This page only stacks sections. Each task owns its own component file, so tasks do not edit
// this page at the same time.
// The shift start section (task 3.6, formerly the Shift tab) comes ABOVE the summary, because
// R5.2 says carried-over items show first. Do not move the summary above it.
export default async function TodayPage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const plan = await loadDayPlan(me.supabase, me.circleId, me.userId);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {UI_LABELS.todayTitle}
      </h1>
      <ShiftStartSection>
        {plan ? <TodaySummary plan={plan} /> : <OwnerNotice kind="error" />}
      </ShiftStartSection>
    </div>
  );
}
