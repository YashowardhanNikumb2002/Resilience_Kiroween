import { redirect } from "next/navigation";
import { RoutineEditor } from "@/components/routine/RoutineEditor";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { loadDraftRoutine } from "@/server/intake";
import { loadOwnerCircle } from "@/server/owner-circle";
import { loadRoutine } from "@/server/routine";

// Always read fresh: the draft must show as saved.
export const dynamic = "force-dynamic";

// The routine editor inside the intake (2026-11-29): the owner edits the intake's draft routine
// from "Review the drafts". It sits under /more/intake, so it has no bottom navigation, like the
// rest of the intake. Back and Save both return to the review, where the owner turns the routine
// on. Saving keeps the draft switched off. Owner only; the route and the database check again.
export default async function IntakeRoutinePage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; from?: string }>;
}) {
  const { welcome, from } = await searchParams;
  const review = `/more/intake/review${
    from === "more" ? "?from=more" : welcome === "1" ? "?welcome=1" : ""
  }`;
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const draft = await loadDraftRoutine(owner.supabase, owner.circleId);
  if (draft.status !== "ok") return <OwnerNotice kind="error" />;
  // Nothing to edit here once the draft is on (or there is none): the review says so.
  if (!draft.routine || draft.routine.isActive) redirect(review);
  const loaded = await loadRoutine(
    owner.supabase,
    owner.circleId,
    draft.routine.templateId,
  );
  if (loaded.status !== "ok" || !loaded.routine)
    return <OwnerNotice kind="error" />;
  const routine = loaded.routine;
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={review} label={L.backToReview} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {ROUTINE_LABELS.heading}
      </h1>
      <p>{ROUTINE_LABELS.intro}</p>
      <RoutineEditor
        key={`${routine.templateId}-${routine.version}`}
        circleId={owner.circleId}
        templateId={routine.templateId}
        version={routine.version}
        initialName={routine.name}
        initialTasks={routine.tasks}
        isActive={routine.isActive}
        saved={false}
        returnTo={review}
      />
    </div>
  );
}
