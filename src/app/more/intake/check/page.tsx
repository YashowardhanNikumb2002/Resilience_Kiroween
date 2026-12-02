import { IntakeSubmit } from "@/components/intake/IntakeSubmit";
import { IntakeSummary } from "@/components/intake/IntakeSummary";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  INTAKE_SECTIONS,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { essentialsMissing } from "@/lib/intake-essentials";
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
  // Kept on every link out of this screen during setup, so Back never leads to More.
  const flag = welcome === "1" ? "?welcome=1" : "";
  const me = await loadMyCircle();
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  if (me.role !== "owner") {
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
  // The owner saves step 1 in one go (option B, review on #113): the button waits until all four
  // step 1 sections have an answer or "Nothing to add here". The submit route checks again.
  const missing =
    me.role === "owner"
      ? essentialsMissing(loaded.forms).map((k) => INTAKE_SECTIONS[k].title)
      : [];
  return (
    <div className="flex flex-col gap-4">
      <BackLink
        href={welcome === "1" ? "/more/intake?welcome=1" : "/more/intake"}
        label={L.back}
      />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.checkName(me.role === "owner", canSend)}
      </h1>
      {/* With nothing left to send the screen is for reading only, so no "button at the bottom". */}
      <p>{canSend ? L.checkIntro : L.answersIntro}</p>
      <IntakeSummary
        forms={loaded.forms}
        flag={flag}
        isOwner={me.role === "owner"}
      />
      <IntakeSubmit
        circleId={me.circleId}
        canSend={canSend}
        isOwner={me.role === "owner"}
        reviewHref={reviewHref}
        missing={missing}
        flag={flag}
        allDone={INTAKE_SECTION_KEYS.every(
          (k) =>
            loaded.forms[k].status === "submitted" ||
            loaded.forms[k].status === "reviewed",
        )}
        stepOneSent={ESSENTIAL_SECTIONS.every(
          (k) =>
            loaded.forms[k].status === "submitted" ||
            loaded.forms[k].status === "reviewed",
        )}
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
