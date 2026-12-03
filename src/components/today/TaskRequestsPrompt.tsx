import Link from "next/link";
import { PLAN_REQUEST_LABELS as L } from "@/content/plan-request-labels";
/**
 * A quiet reminder on Today for the owner when requests to add a task are waiting (proposed
 * task 2.13). It links to the list in More and never blocks anything.
 */
export function TaskRequestsPrompt({ waiting }: { waiting: number }) {
  return (
    <section
      className="card-surface flex flex-col gap-2"
      aria-labelledby="task-requests-prompt-title"
    >
      <h2 id="task-requests-prompt-title" className="text-2xl font-bold">
        {L.todayTitle}
      </h2>
      <p>{L.todayBody(waiting)}</p>
      <Link
        href="/more/requests"
        className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5"
      >
        {L.todayAction}
      </Link>
    </section>
  );
}
