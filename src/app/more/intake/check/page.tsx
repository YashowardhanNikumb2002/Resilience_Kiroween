import Link from "next/link";
import { IntakeSubmit } from "@/components/intake/IntakeSubmit";
import { IntakeSummary } from "@/components/intake/IntakeSummary";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import {
  INTAKE_LABELS as L,
  INTAKE_SECTION_KEYS,
} from "@/content/intake-labels";
import { OWNER_LABELS } from "@/content/owner-labels";
import { loadIntakeForms } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
export const dynamic = "force-dynamic";
// "Check your answers" (task 2.4): every answer of the intake on one screen, read only, then the
// button that sends or saves it. Owner and family caregivers, like the intake itself; the
// database lets only those two roles read the answers.
export default async function IntakeCheckPage() {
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
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more/intake" label={L.back} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.checkHeading}
      </h1>
      <p>{L.checkIntro}</p>
      <IntakeSummary forms={loaded.forms} />
      <IntakeSubmit
        circleId={me.circleId}
        canSend={canSend}
        isOwner={me.role === "owner"}
      />
      <Link
        href="/more/intake"
        className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
      >
        {L.back}
      </Link>
    </div>
  );
}
