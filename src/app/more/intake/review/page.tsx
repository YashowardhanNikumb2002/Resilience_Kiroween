import { IntakeReview } from "@/components/intake/IntakeReview";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { loadIntakeReview } from "@/server/intake";
import { loadOwnerCircle } from "@/server/owner-circle";
export const dynamic = "force-dynamic";
// The owner's review of what the intake made (task 2.4, R15.2, S-6). Owner only: the database
// shows draft details and confirms them for the owner alone.
export default async function IntakeReviewPage() {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const loaded = await loadIntakeReview(owner.supabase, owner.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more/intake" label={L.back} />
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
      />
    </div>
  );
}
