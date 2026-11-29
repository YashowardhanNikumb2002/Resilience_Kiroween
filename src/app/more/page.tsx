import Link from "next/link";
import { OWNER_LABELS } from "@/content/owner-labels";
import { PROFILE_LABELS } from "@/content/profile-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { ONBOARDING_LABELS } from "@/content/ui-labels";
import { ONBOARDING_STAGES } from "@/content/onboarding";
import { INTAKE_LABELS } from "@/content/intake-labels";
import { loadMyCircle } from "@/server/my-circle";
import { loadOwnerCircle } from "@/server/owner-circle";

const link =
  "card-surface flex min-h-14 items-center font-semibold text-ink transition duration-200 hover:-translate-y-0.5";

// The More menu (task 1.5). Owner links show only for an owner. Hiding a link is a convenience:
// each owner page and the database check the role again.
export default async function MorePage() {
  const owner = await loadOwnerCircle();
  const me = await loadMyCircle();
  const canIntake =
    me.status === "ok" &&
    (me.role === "owner" || me.role === "family_caregiver");
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {OWNER_LABELS.moreHeading}
      </h1>
      <Link href="/more/profile" className={link}>
        {PROFILE_LABELS.heading}
      </Link>
      {canIntake && (
        <Link href="/more/intake" className={link}>
          {INTAKE_LABELS.menuLink}
        </Link>
      )}
      {me.status === "ok" && (
        <Link href="/more/availability" className={link}>
          {INTAKE_LABELS.availabilityLink}
        </Link>
      )}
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
      <Link href="/sign-out" className={link}>
        {OWNER_LABELS.signOutLink}
      </Link>
    </div>
  );
}
