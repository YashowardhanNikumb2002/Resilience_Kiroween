import { LABELS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { PlanEntry, PlanTask } from "@/server/today-plan";
/**
 * One task in the plan. The status is written as words, never color alone (A-3). It shows the
 * task status only; the support level is a separate field and is never added up (R4.9).
 */
export function TaskCard({
  task,
  entry,
  onOpen,
}: {
  task: PlanTask;
  entry: PlanEntry | undefined;
  onOpen: () => void;
}) {
  const status = entry
    ? (LABELS.taskStatus[entry.status as keyof typeof LABELS.taskStatus] ??
      entry.status)
    : TASK_LABELS.notRecorded;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card-surface flex min-h-11 w-full flex-col gap-1 text-left"
    >
      <span className="text-lg font-bold">{task.name}</span>
      <span className="text-base text-muted">
        {task.dueTime ? TASK_LABELS.dueAt(task.dueTime) : null}
        {task.dueTime && task.isMedication ? " · " : null}
        {task.isMedication ? TASK_LABELS.medicationTask : null}
      </span>
      <span className="font-semibold">{status}</span>
    </button>
  );
}
