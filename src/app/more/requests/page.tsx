import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { PlanRequestReview } from "@/components/plan-requests/PlanRequestReview";
import { BackLink } from "@/components/shell/BackLink";
import { OWNER_LABELS } from "@/content/owner-labels";
import { PLAN_REQUEST_LABELS as L } from "@/content/plan-request-labels";
import { formatDateTimeIn } from "@/server/owner-format";
import { loadOwnerCircle } from "@/server/owner-circle";
import { loadPlanRequests } from "@/server/plan-requests";
// Always read fresh: a decided request must leave the list at once.
export const dynamic = "force-dynamic";
// Task requests, for the owner (proposed task 2.13). Hiding the link is a convenience: the route
// and decide_plan_task_request() check the owner role again.
export default async function TaskRequestsPage() {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const requests = await loadPlanRequests(
    owner.supabase,
    owner.circleId,
    L.someone,
  );
  if (!requests) return <OwnerNotice kind="error" />;
  const tz = requests.timeZone;
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.reviewHeading}
      </h1>
      <p>{L.reviewIntro}</p>
      {requests.pending.length === 0 ? (
        <p className="card-surface">{L.noneWaiting}</p>
      ) : (
        requests.pending.map((r) => (
          <PlanRequestReview
            key={r.id}
            id={r.id}
            task={r.task}
            fromLine={L.fromLine(
              r.requestedBy,
              formatDateTimeIn(r.requestedAt, tz),
            )}
          />
        ))
      )}
      {requests.decided.length > 0 ? (
        <section className="flex flex-col gap-2" aria-labelledby="decided">
          <h2 id="decided" className="text-xl font-bold">
            {L.decidedHeading}
          </h2>
          <ul className="flex flex-col gap-2">
            {requests.decided.map((r) => (
              <li key={r.id} className="card-surface flex flex-col gap-1">
                <span className="font-semibold">{r.task.name}</span>
                <span>
                  {L.decidedLine(L.status[r.status], r.decidedBy ?? L.someone)}
                </span>
                <span className="text-muted">
                  {L.fromLine(
                    r.requestedBy,
                    formatDateTimeIn(r.requestedAt, tz),
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
