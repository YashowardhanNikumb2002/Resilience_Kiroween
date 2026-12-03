import { RoutineEditor } from "@/components/routine/RoutineEditor";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { OWNER_LABELS } from "@/content/owner-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { TASK_LABELS } from "@/content/task-labels";
import { loadMyCircle } from "@/server/my-circle";
import { canEditPlan } from "@/server/plan-access";
import { loadRoutine } from "@/server/routine";
// Always read fresh: a saved routine must show at once.
export const dynamic = "force-dynamic";
// Routine editor for the owner and for a member the owner switched "Can edit the plan" on for
// (R4.1, R20.1, OD-42). Hiding the link is a convenience: this page, the route and the database
// check the same rule again.
export default async function RoutinePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; from?: string }>;
}) {
  const me = await loadMyCircle();
  if (me.status === "not_member") return <OwnerNotice kind="not_owner" />;
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  if (!(await canEditPlan(me.supabase, me.circleId)))
    return <OwnerNotice kind="not_owner" />;
  const { saved, from } = await searchParams;
  // Opened from "Add a task" on Tasks: Back and Save return there.
  const fromTasks = from === "tasks";
  const loaded = await loadRoutine(me.supabase, me.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const routine = loaded.routine;
  return (
    <div className="flex flex-col gap-4">
      {fromTasks ? (
        <BackLink href="/tasks" label={TASK_LABELS.backToTasks} />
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
        circleId={me.circleId}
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
  );
}
