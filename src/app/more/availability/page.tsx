import Link from "next/link";
import { AvailabilityForm } from "@/components/intake/AvailabilityForm";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { loadMyAvailability } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
export const dynamic = "force-dynamic";
// Every member sets their own availability and limits (task 2.4, R15.1).
export default async function AvailabilityPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { welcome } = await searchParams;
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const loaded = await loadMyAvailability(me.supabase, me.circleId, me.userId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const v = loaded.value;
  return (
    <div className="flex flex-col gap-4">
      {/* Availability is not part of the intake any more (R15.9), so it goes back to More. Straight
          after onboarding there is no back link: the person skips or saves. */}
      {welcome === "1" ? null : (
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
      )}
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.availabilityHeading}
      </h1>
      {welcome === "1" ? (
        <section
          className="card-surface flex flex-col gap-1"
          aria-labelledby="welcome-h"
        >
          <h2 id="welcome-h" className="text-lg font-bold">
            {L.availabilityWelcomeTitle}
          </h2>
          <p>{L.availabilityWelcomeBody}</p>
        </section>
      ) : null}
      <p>{L.availabilityIntro}</p>
      <AvailabilityForm
        key={v.version ?? 0}
        circleId={me.circleId}
        initialSlots={v.slots}
        initialLimits={v.limits}
        initialVersion={v.version}
      />
      {welcome === "1" ? (
        <div className="flex flex-col gap-1">
          <p className="text-muted">{L.availabilitySkipHelp}</p>
          <Link
            href="/today"
            className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
          >
            {L.availabilitySkip}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
