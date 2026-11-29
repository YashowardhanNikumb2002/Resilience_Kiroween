import { RoutineEditor } from "@/components/routine/RoutineEditor";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { OWNER_LABELS } from "@/content/owner-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { loadOwnerCircle } from "@/server/owner-circle";
import { loadRoutine } from "@/server/routine";
// Always read fresh: a saved routine must show at once.
export const dynamic = "force-dynamic";
// Owner-only routine editor. Hiding the link is a convenience: this page, the route and the
// database check the role again. For now only the owner edits the plan. Whether family caregivers
// may is the open decision on #79.
export default async function RoutinePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const loaded = await loadRoutine(owner.supabase, owner.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const { saved } = await searchParams;
  const routine = loaded.routine;
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {ROUTINE_LABELS.heading}
      </h1>
      <p>{ROUTINE_LABELS.intro}</p>
      {/* The key makes a fresh editor after each save, so new tasks carry their saved ids. */}
      <RoutineEditor
        key={`${routine?.templateId ?? "new"}-${routine?.version ?? 0}`}
        circleId={owner.circleId}
        templateId={routine?.templateId ?? null}
        version={routine?.version ?? null}
        initialName={routine?.name ?? "Daily routine"}
        initialTasks={routine?.tasks ?? []}
        isActive={routine?.isActive ?? true}
        saved={saved === "1"}
      />
    </div>
  );
}
