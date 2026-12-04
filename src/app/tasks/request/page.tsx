import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { PlanRequestForm } from "@/components/plan-requests/PlanRequestForm";
import { BackLink } from "@/components/shell/BackLink";
import { OWNER_LABELS } from "@/content/owner-labels";
import { PLAN_REQUEST_LABELS as L } from "@/content/plan-request-labels";
import { TASK_LABELS } from "@/content/task-labels";
import { formatDateTimeIn } from "@/server/owner-format";
import { loadMyCircle } from "@/server/my-circle";
import { canEditPlan } from "@/server/plan-access";
import { loadPlanRequests } from "@/server/plan-requests";
// Always read fresh: a sent or decided request must show at once.
export const dynamic = "force-dynamic";
// Ask to add a task (proposed task 2.13). For a member the owner switched "Can edit the plan" on
// for. The owner adds tasks in the routine editor, so the owner is sent there. The route and the
// database check the same rule again.
export default async function RequestTaskPage() {
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  if (me.role === "owner") redirect("/more/routine?from=tasks");
  if (!(await canEditPlan(me.supabase, me.circleId)))
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/tasks" label={TASK_LABELS.backToTasks} />
        <p className="card-surface">{L.cannotAsk}</p>
      </div>
    );
  const requests = await loadPlanRequests(me.supabase, me.circleId, L.someone);
  const tz = requests?.timeZone ?? "UTC";
  const mine = requests
    ? [...requests.pending, ...requests.decided].sort((a, b) =>
        b.requestedAt.localeCompare(a.requestedAt),
      )
    : [];
  // A failed read must not look like "no requests yet".
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/tasks" label={TASK_LABELS.backToTasks} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.formHeading}
      </h1>
      <p>{L.formIntro}</p>
      <PlanRequestForm circleId={me.circleId} />
      <section className="flex flex-col gap-2" aria-labelledby="mine">
        <h2 id="mine" className="text-xl font-bold">
          {L.yourRequests}
        </h2>
        {requests === null ? (
          <p role="alert" className="card-surface">
            {OWNER_LABELS.loadFailed}
          </p>
        ) : mine.length === 0 ? (
          <p className="text-muted">{L.noneYet}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {mine.map((r) => (
              <li key={r.id} className="card-surface flex flex-col gap-1">
                <span className="font-semibold">{r.task.name}</span>
                <span>{L.status[r.status]}</span>
                <span className="text-muted">
                  {formatDateTimeIn(r.requestedAt, tz)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
