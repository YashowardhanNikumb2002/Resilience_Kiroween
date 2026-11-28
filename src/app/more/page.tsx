import Link from "next/link";
import { OWNER_LABELS } from "@/content/owner-labels";
import { PROFILE_LABELS } from "@/content/profile-labels";
import { loadOwnerCircle } from "@/server/owner-circle";

const link =
  "flex min-h-11 items-center rounded-lg border border-border bg-surface px-4 font-medium";

// The More menu (task 1.5). Owner links show only for an owner. Hiding a link is a convenience:
// each owner page and the database check the role again.
export default async function MorePage() {
  const owner = await loadOwnerCircle();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{OWNER_LABELS.moreHeading}</h1>
      <Link href="/more/profile" className={link}>
        {PROFILE_LABELS.heading}
      </Link>
      {owner.status === "ok" && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">
            {OWNER_LABELS.ownerOnlyHeading}
          </h2>
          <Link href="/more/members" className={link}>
            {OWNER_LABELS.membersLink}
          </Link>
          <Link href="/more/consent" className={link}>
            {OWNER_LABELS.consentLink}
          </Link>
          <Link href="/more/audit" className={link}>
            {OWNER_LABELS.auditLink}
          </Link>
        </section>
      )}
      <Link href="/sign-out" className={link}>
        {OWNER_LABELS.signOutLink}
      </Link>
    </div>
  );
}
