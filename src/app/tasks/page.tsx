import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { TaskList } from "@/components/tasks/TaskList";
import { TASK_LABELS } from "@/content/task-labels";
import { loadMyCircle } from "@/server/my-circle";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
export default async function TasksPage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const plan = await loadDayPlan(me.supabase, me.circleId, me.userId);
  if (!plan) return <OwnerNotice kind="error" />;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {TASK_LABELS.tasksTitle}
      </h1>
      <TaskList plan={plan} />
    </div>
  );
}
