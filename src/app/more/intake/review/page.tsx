import { IntakeReview } from "@/components/intake/IntakeReview";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { HOME_PATH } from "@/lib/home";
import { loadIntakeProgress, loadIntakeReview } from "@/server/intake";
import { loadOwnerCircle } from "@/server/owner-circle";
export const dynamic = "force-dynamic";
// The owner's review of what the intake made (task 2.4, R15.2, S-6). Owner only: the database
// shows draft details and confirms them for the owner alone.
export default async function IntakeReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; from?: string }>;
}) {
  const { welcome, from } = await searchParams;
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const loaded = await loadIntakeReview(owner.supabase, owner.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const progress = await loadIntakeProgress(owner.supabase, owner.circleId);
  const intakePath =
    welcome === "1" ? "/more/intake?welcome=1" : "/more/intake";
  return (
    <div className="flex flex-col gap-4">
      {/* Back goes where the owner came from: More when opened from the More link
          (?from=more), otherwise the intake, which is where the "Review the drafts" links in the
          intake lead from (2026-11-29). */}
      {from === "more" ? (
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      ) : (
        <BackLink
          href={welcome === "1" ? "/more/intake?welcome=1" : "/more/intake"}
          label={L.back}
        />
      )}
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.reviewHeading}
      </h1>
      <p>{L.reviewIntro}</p>
      <IntakeReview
        key={`${loaded.data.drafts.length}-${loaded.data.routine?.version ?? 0}`}
        circleId={owner.circleId}
        drafts={loaded.data.drafts}
        routine={loaded.data.routine}
        replacesActive={loaded.data.replacesActive}
        // The routine editor's Back comes back here, with the same flags (2026-11-29).
        afterPath={progress?.essentialsDone ? HOME_PATH : intakePath}
        reviewPath={`/more/intake/review${
          from === "more" ? "?from=more" : welcome === "1" ? "?welcome=1" : ""
        }`}
      />
    </div>
  );
}
