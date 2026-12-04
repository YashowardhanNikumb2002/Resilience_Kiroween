import { RoutineEditor } from "@/components/routine/RoutineEditor";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  GuardedBackLink,
  UnsavedChangesProvider,
} from "@/components/routine/unsaved-changes";
import { OWNER_LABELS } from "@/content/owner-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { TASK_LABELS } from "@/content/task-labels";
import { loadOwnerCircle } from "@/server/owner-circle";
import { loadRoutine } from "@/server/routine";
// Always read fresh: a saved routine must show at once.
export const dynamic = "force-dynamic";
// Owner-only routine editor. Hiding the link is a convenience: this page, the route and the
// database check the role again. A member with "Can edit the plan" asks to add a task instead
// (/tasks/request, proposed task 2.13), and the owner decides in More.
export default async function RoutinePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; from?: string }>;
}) {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const { saved, from } = await searchParams;
  // Opened from "Add a task" on Tasks: Back and Save return there.
  const fromTasks = from === "tasks";
  const loaded = await loadRoutine(owner.supabase, owner.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const routine = loaded.routine;
  return (
    <UnsavedChangesProvider>
      <div className="flex flex-col gap-4">
        {fromTasks ? (
          <GuardedBackLink href="/tasks" label={TASK_LABELS.backToTasks} />
        ) : (
          <BackLink href="/more" label={OWNER_LABELS.backToMore} />
        )}
        {/* The key makes a fresh editor after each save, so new tasks carry their saved ids. */}
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {ROUTINE_LABELS.heading}
        </h1>
        <p>{ROUTINE_LABELS.intro}</p>
        <RoutineEditor
          key={`${routine?.templateId ?? "new"}-${routine?.version ?? 0}`}
          circleId={owner.circleId}
          templateId={routine?.templateId ?? null}
          version={routine?.version ?? null}
          initialName={routine?.name ?? "Daily routine"}
          initialTasks={routine?.tasks ?? []}
          isActive={routine?.isActive ?? true}
          saved={saved === "1"}
          returnTo={fromTasks ? "/tasks" : null}
          startWithNewTask={fromTasks}
        />
      </div>
    </UnsavedChangesProvider>
  );
}
