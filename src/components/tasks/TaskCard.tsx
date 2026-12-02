import { OriginLabel } from "@/components/recommendations/OriginLabel";
import { LABELS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { PlanEntry, PlanTask } from "@/lib/today-plan-types";
// A calendar day such as 2026-11-28, shown the same way for every viewer.
function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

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
  const statusWord = entry
    ? (LABELS.taskStatus[entry.status as keyof typeof LABELS.taskStatus] ??
      entry.status)
    : TASK_LABELS.notRecorded;
  // Only a verified administration counts as given (R4.12). A reminder or an observation on a
  // medication task shows what it is, not "Completed".
  const status =
    entry &&
    task.isMedication &&
    entry.status === "completed" &&
    entry.medEntryType !== "administration_verified"
      ? entry.medEntryType
        ? (LABELS.medicationEntryType[
            entry.medEntryType as keyof typeof LABELS.medicationEntryType
          ] ?? TASK_LABELS.medNotVerified)
        : TASK_LABELS.medNotVerified
      : statusWord;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card-surface flex min-h-11 w-full flex-col gap-1 text-left"
    >
      <span className="text-lg font-bold">{task.name}</span>
      {task.recommendedBy && (
        <OriginLabel
          by={task.recommendedBy.by}
          date={formatDay(task.recommendedBy.on)}
        />
      )}
      <span className="text-base text-muted">
        {task.dueTime ? TASK_LABELS.dueAt(task.dueTime) : null}
        {task.dueTime && task.isMedication ? " · " : null}
        {task.isMedication ? TASK_LABELS.medicationTask : null}
      </span>
      {task.details ? (
        <span className="line-clamp-2 whitespace-pre-wrap text-base">
          {task.details}
        </span>
      ) : null}
      <span className="font-semibold">{status}</span>
    </button>
  );
}
