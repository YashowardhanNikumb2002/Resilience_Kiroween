import Link from "next/link";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { DayPlan } from "@/lib/today-plan-types";
/**
 * Today's overview (R4.2): how many tasks have an entry, and the tasks marked needs follow-up.
 * It is a count of entries, never a score or a percentage (R4.9). Recording happens on /tasks.
 */
export function TodaySummary({ plan }: { plan: DayPlan }) {
  const followUps = plan.entries.filter((e) => e.status === "needs_follow_up");
  const taskById = new Map(plan.tasks.map((t) => [t.id, t]));
  // Count only entries of tasks that are in the plan, so the count never exceeds the total.
  const recorded = plan.entries.filter((e) =>
    taskById.has(e.taskDefinitionId),
  ).length;
  return (
    <>
      <section
        className="card-surface flex flex-col gap-2"
        aria-labelledby="today-plan-title"
      >
        <h2 id="today-plan-title" className="text-2xl font-bold">
          {TASK_LABELS.planTitle}
        </h2>
        <p>
          {plan.tasks.length === 0
            ? TASK_LABELS.planEmpty
            : TASK_LABELS.recordedCount(recorded, plan.tasks.length)}
        </p>
        <p className="text-muted">{STANDARD_TEXTS.fewerTasksLine.text}</p>
        <Link
          href="/tasks"
          className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5"
        >
          {TASK_LABELS.openTasks}
        </Link>
      </section>
      <section
        className="card-surface flex flex-col gap-2"
        aria-labelledby="today-followups-title"
      >
        <h2 id="today-followups-title" className="text-2xl font-bold">
          {TASK_LABELS.followUpsTitle}
        </h2>
        {followUps.length === 0 ? (
          <p>{TASK_LABELS.followUpsEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {followUps.map((e) => {
              const task = taskById.get(e.taskDefinitionId);
              const choices = e.notDoneChoices.map(
                (c) =>
                  LABELS.notDoneChoice[
                    c as keyof typeof LABELS.notDoneChoice
                  ] ?? c,
              );
              return (
                <li key={e.id}>
                  <Link
                    href="/tasks"
                    className="flex min-h-16 flex-col justify-center gap-1 rounded-2xl border-2 border-primary/30 bg-primary/10 px-4 py-3"
                  >
                    <span className="text-xl font-bold">
                      {task?.name ?? ""}
                    </span>
                    <span className="text-base text-muted">
                      {LABELS.taskStatus.needs_follow_up}
                      {task?.isMedication
                        ? ` · ${TASK_LABELS.medicationTask}`
                        : null}
                    </span>
                    {choices.length > 0 ? (
                      <span className="text-base">
                        {`${TASK_LABELS.followUpWhy} ${choices.join(", ")}`}
                      </span>
                    ) : null}
                    {e.contextNote ? (
                      <span className="line-clamp-2 text-base">
                        {e.contextNote}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
