import { IntakeSubmit } from "@/components/intake/IntakeSubmit";
import { IntakeSummary } from "@/components/intake/IntakeSummary";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { loadIntakeForms, ownerDraftsWaiting } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
export const dynamic = "force-dynamic";
// "Check your answers" (task 2.4): every answer of the intake on one screen, read only, then the
// button that sends or saves it. Owner and family caregivers, like the intake itself; the
// database lets only those two roles read the answers.
export default async function IntakeCheckPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const { welcome } = await searchParams;
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  if (me.role !== "owner" && me.role !== "family_caregiver") {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/more" label={OWNER_LABELS.backToMore} />
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {L.lockedHeading}
        </h1>
        <p className="card-surface">{L.noAccess}</p>
      </div>
    );
  }
  const loaded = await loadIntakeForms(me.supabase, me.circleId);
  if (loaded.status !== "ok") return <OwnerNotice kind="error" />;
  const canSend = INTAKE_SECTION_KEYS.some(
    (k) => loaded.forms[k].status === "in_progress",
  );
  // Nothing left to send but drafts wait for the owner: the screen leads on to the review instead
  // of a button that cannot be pressed (2026-11-29).
  const reviewHref =
    !canSend &&
    me.role === "owner" &&
    (await ownerDraftsWaiting(me.supabase, me.circleId))
      ? `/more/intake/review${welcome === "1" ? "?welcome=1" : ""}`
      : null;
  return (
    <div className="flex flex-col gap-4">
      <BackLink
        href={welcome === "1" ? "/more/intake?welcome=1" : "/more/intake"}
        label={L.back}
      />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.checkHeading}
      </h1>
      <p>{L.checkIntro}</p>
      <IntakeSummary forms={loaded.forms} />
      <IntakeSubmit
        circleId={me.circleId}
        canSend={canSend}
        isOwner={me.role === "owner"}
        reviewHref={reviewHref}
        setupDone={
          !canSend &&
          ESSENTIAL_SECTIONS.every(
            (k) =>
              loaded.forms[k].status === "submitted" ||
              loaded.forms[k].status === "reviewed",
          )
        }
      />
    </div>
  );
}
