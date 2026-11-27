import Link from "next/link";
import {
  ConsentForm,
  type ConsentValues,
} from "@/components/owner/ConsentForm";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { CONSENT_LABELS, OWNER_LABELS } from "@/content/owner-labels";
import { loadOwnerCircle } from "@/server/owner-circle";

export const dynamic = "force-dynamic";

export default async function ConsentPage() {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const { supabase, circleId } = owner;

  const { data, error } = await supabase
    .from("consents")
    .select(
      "version, decision_maker_type, assent_status, consent_date, purpose_care_coordination, purpose_personalized_guidance, allow_ai_assistance, allow_deidentified_trends",
    )
    .eq("circle_id", circleId)
    .is("revoked_at", null)
    .maybeSingle();
  if (error) return <OwnerNotice kind="error" />;

  const today = new Date().toISOString().slice(0, 10);
  // With no record yet, nothing is pre-chosen except the safe defaults: the optional items stay off.
  const initial: ConsentValues = data
    ? {
        decisionMaker: data.decision_maker_type,
        assent: data.assent_status,
        purposeCare: data.purpose_care_coordination,
        purposeGuidance: data.purpose_personalized_guidance,
        allowAi: data.allow_ai_assistance,
        allowTrends: data.allow_deidentified_trends,
        consentDate: data.consent_date,
      }
    : {
        decisionMaker: null,
        assent: null,
        purposeCare: false,
        purposeGuidance: false,
        allowAi: false,
        allowTrends: false,
        consentDate: today,
      };

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/more"
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
      >
        {OWNER_LABELS.backToMore}
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight text-primary">
        {CONSENT_LABELS.heading}
      </h1>
      <p>{CONSENT_LABELS.intro}</p>
      {!data && <p className="font-medium">{CONSENT_LABELS.noneYet}</p>}
      <ConsentForm
        // A new key after a save remounts the form with the saved record and its new version.
        key={data ? `v${data.version}` : "none"}
        circleId={circleId}
        version={data ? (data.version as number) : null}
        initial={initial}
        today={today}
      />
    </div>
  );
}
