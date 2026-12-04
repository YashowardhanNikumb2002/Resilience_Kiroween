import { OriginLabel } from "@/components/recommendations/OriginLabel";
import { LABELS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { PlanEntry, PlanTask } from "@/lib/today-plan-types";
import { formatDate } from "@/lib/date-format";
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
  // The details sit outside the button, so a screen reader reads the name, the time and the status
  // as the button's name and reads the details afterwards, as plain text (review on #115). The
  // button's ::after layer covers the whole card, so the card is still one tap target.
  return (
    <div className="card-surface relative flex w-full flex-col gap-1">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-11 w-full flex-col gap-1 text-left after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-primary"
      >
        <span className="text-lg font-bold">{task.name}</span>
        {task.recommendedBy && (
          <OriginLabel
            by={task.recommendedBy.by}
            // A calendar day such as 2026-11-28, shown the same way for every viewer.
            date={formatDate(task.recommendedBy.on)}
          />
        )}
        <span className="text-base text-muted">
          {task.dueTime ? TASK_LABELS.dueAt(task.dueTime) : null}
          {task.dueTime && task.isMedication ? " · " : null}
          {task.isMedication ? TASK_LABELS.medicationTask : null}
        </span>
        <span className="font-semibold">{status}</span>
      </button>
      {task.details ? (
        // About 3 lines on the card (review on #3). The entry sheet shows the full text.
        <p className="line-clamp-3 whitespace-pre-wrap break-words text-base">
          {task.details}
        </p>
      ) : null}
    </div>
  );
}
