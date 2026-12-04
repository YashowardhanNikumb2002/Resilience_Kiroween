import Link from "next/link";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { TaskList } from "@/components/tasks/TaskList";
import { PLAN_REQUEST_LABELS } from "@/content/plan-request-labels";
import { TASK_LABELS } from "@/content/task-labels";
import { loadMyCircle } from "@/server/my-circle";
import { canEditPlan } from "@/server/plan-access";
import { loadDayPlan } from "@/server/today-plan";
// Always read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
export default async function TasksPage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const [plan, mayEditPlan] = await Promise.all([
    loadDayPlan(me.supabase, me.circleId, me.userId),
    canEditPlan(me.supabase, me.circleId),
  ]);
  if (!plan) return <OwnerNotice kind="error" />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {TASK_LABELS.tasksTitle}
        </h1>
        {/* The owner adds a task in the routine editor, which saves explicitly and audits the
            change (R4.14). A member with "Can edit the plan" asks the owner instead (proposed task
            2.13). The pages, the routes and the database check the same rules again. */}
        {me.role === "owner" ? (
          <Link
            href="/more/routine?from=tasks"
            className="btn-primary inline-flex min-h-11 shrink-0 items-center justify-center px-5 font-semibold"
          >
            {TASK_LABELS.addTask}
          </Link>
        ) : mayEditPlan ? (
          <Link
            href="/tasks/request"
            className="btn-primary inline-flex min-h-11 shrink-0 items-center justify-center px-5 font-semibold"
          >
            {PLAN_REQUEST_LABELS.askButton}
          </Link>
        ) : null}
      </div>
      <TaskList plan={plan} />
    </div>
  );
}
