import Link from "next/link";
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
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {TASK_LABELS.tasksTitle}
        </h1>
        {/* Owner only (R4.1): the routine editor, which saves explicitly and audits the change
            (R4.14). The page, the route and the database check the role again. */}
        {me.role === "owner" ? (
          <Link
            href="/more/routine?from=tasks"
            className="btn-primary inline-flex min-h-11 shrink-0 items-center justify-center px-5 font-semibold"
          >
            {TASK_LABELS.addTask}
          </Link>
        ) : null}
      </div>
      <TaskList plan={plan} />
    </div>
  );
}
