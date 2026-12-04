import Link from "next/link";
import { GOOD_MOMENTS_LABELS } from "@/content/good-moments-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { PROFILE_LABELS } from "@/content/profile-labels";
import { RECOMMENDATION_LABELS } from "@/content/recommendation-labels";
import { PLAN_REQUEST_LABELS } from "@/content/plan-request-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { ONBOARDING_LABELS } from "@/content/ui-labels";
import { ONBOARDING_STAGES } from "@/content/onboarding";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import {
  loadIntakeForms,
  loadPreferredName,
  ownerDraftsWaiting,
} from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
import { loadOwnerCircle } from "@/server/owner-circle";
import { countPendingRequests } from "@/server/plan-requests";

const link =
  "card-surface flex min-h-14 items-center font-semibold text-ink transition duration-200 hover:-translate-y-0.5";

// The More menu (task 1.5). Owner links show only for an owner. Hiding a link is a convenience:
// each owner page and the database check the role again.
export default async function MorePage() {
  const owner = await loadOwnerCircle();
  const me = await loadMyCircle();
  // The intake is the owner's (R15, R15.7). Joining caregivers do not fill it in (R15.9).
  const canIntake = me.status === "ok" && me.role === "owner";
  // "Set up the profile" goes away once the intake is done: every section sent or saved to the
  // profile (2026-11-29). After that, details are changed on the profile screen. If the progress
  // cannot be loaded, the link stays.
  let setupFinished = false;
  // What the intake left for the owner to review: draft details a family caregiver sent, or the
  // routine the intake made, which stays off until the owner turns it on. The owner gets a
  // "Review the drafts" link for it instead of the setup link. If it cannot be loaded, the link
  // shows, so the owner never loses the way to turn the routine on.
  let draftsWaiting = false;
  // Once step 1 is done, the link is about the rest ("Add more about {name}"), not about setting
  // up from scratch (review on #113). If the progress cannot be loaded, the setup name stays.
  let setupLabel: string = INTAKE_LABELS.menuLink;
  // How many requests to add a task wait for the owner (proposed task 2.13). Unknown reads as 0.
  const waitingRequests =
    owner.status === "ok"
      ? ((await countPendingRequests(owner.supabase, owner.circleId)) ?? 0)
      : 0;
  if (canIntake) {
    const loaded = await loadIntakeForms(me.supabase, me.circleId);
    if (
      loaded.status === "ok" &&
      ESSENTIAL_SECTIONS.every(
        (k) =>
          loaded.forms[k].status === "submitted" ||
          loaded.forms[k].status === "reviewed",
      )
    )
      setupLabel = INTAKE_LABELS.menuLinkLater(
        await loadPreferredName(me.supabase, me.circleId),
      );
    setupFinished =
      loaded.status === "ok" &&
      INTAKE_SECTION_KEYS.every(
        (k) =>
          loaded.forms[k].status === "submitted" ||
          loaded.forms[k].status === "reviewed",
      );
    if (me.role === "owner")
      draftsWaiting = await ownerDraftsWaiting(me.supabase, me.circleId);
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {OWNER_LABELS.moreHeading}
      </h1>
      <Link href="/more/profile" className={link}>
        {PROFILE_LABELS.heading}
      </Link>
      {canIntake && !setupFinished && (
        <Link href="/more/intake" className={link}>
          {setupLabel}
        </Link>
      )}
      {setupFinished && draftsWaiting && (
        <Link href="/more/intake/review?from=more" className={link}>
          {INTAKE_LABELS.reviewLink}
        </Link>
      )}
      {me.status === "ok" && (
        <Link href="/more/recommendations" className={link}>
          {RECOMMENDATION_LABELS.link}
        </Link>
      )}
      {me.status === "ok" && (
        <Link href="/more/availability" className={link}>
          {INTAKE_LABELS.availabilityLink}
        </Link>
      )}
      <Link href="/more/good-moments" className={link}>
        {GOOD_MOMENTS_LABELS.link}
      </Link>
      {owner.status === "ok" && (
        <section className="flex flex-col gap-2">
          <h2 className="text-2xl font-bold text-primary">
            {OWNER_LABELS.ownerOnlyHeading}
          </h2>
          <Link href="/more/members" className={link}>
            {OWNER_LABELS.membersLink}
          </Link>
          <Link href="/more/routine" className={link}>
            {ROUTINE_LABELS.link}
          </Link>
          <Link href="/more/requests" className={link}>
            {waitingRequests
              ? PLAN_REQUEST_LABELS.moreLinkWaiting(waitingRequests)
              : PLAN_REQUEST_LABELS.moreLink}
          </Link>
          <Link href="/more/consent" className={link}>
            {OWNER_LABELS.consentLink}
          </Link>
          <Link href="/more/audit" className={link}>
            {OWNER_LABELS.auditLink}
          </Link>
        </section>
      )}
      <Link href={`/onboarding/${ONBOARDING_STAGES[0].slug}`} className={link}>
        {ONBOARDING_LABELS.replayLink}
      </Link>
      <a
        href={OWNER_LABELS.sourceCodeUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={link}
      >
        {OWNER_LABELS.sourceCodeLink}
      </a>
      <Link href="/sign-out" className={link}>
        {OWNER_LABELS.signOutLink}
      </Link>
    </div>
  );
}
