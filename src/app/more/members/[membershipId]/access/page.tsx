import { ACCESS_LABELS as L } from "@/content/owner-labels";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { BackLink } from "@/components/shell/BackLink";
import { AccessForm } from "@/components/owner/AccessForm";
import { loadOwnerCircle } from "@/server/owner-circle";

export const dynamic = "force-dynamic";

export default async function AccessPage({
  params,
}: {
  params: Promise<{ membershipId: string }>;
}) {
  const { membershipId } = await params;
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const { supabase, circleId } = owner;

  // Look up the member row: id, user_id, role, the switches.
  const { data: member, error: memberError } = await supabase
    .from("memberships")
    .select(
      "id, user_id, role, can_edit_plan, can_see_trends, can_see_other_shifts, can_verify_medication",
    )
    .eq("id", membershipId)
    .eq("circle_id", circleId)
    .is("removed_at", null)
    .neq("role", "owner")
    .maybeSingle();
  if (memberError || !member) return <OwnerNotice kind="error" />;

  // Look up the member's current handoff sections.
  const { data: sectionRows, error: sectionError } = await supabase
    .from("member_handoff_sections")
    .select("section")
    .eq("circle_id", circleId)
    .eq("user_id", member.user_id as string);
  if (sectionError) return <OwnerNotice kind="error" />;
  const sections = (sectionRows ?? []).map(
    (r) => r.section as "task_summary" | "good_moments" | "incident_details",
  );

  // Look up display name.
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("display_name")
    .eq("id", member.user_id as string)
    .maybeSingle();
  const name = (profile?.display_name as string | null) ?? "Member";

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more/members" label={L.backToMembers} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.heading}
      </h1>
      <p className="text-muted">{name}</p>
      <p>{L.intro}</p>
      <p className="text-base text-muted">{L.defaultsNote}</p>
      <AccessForm
        membershipId={member.id as string}
        userId={member.user_id as string}
        canEditPlan={member.can_edit_plan as boolean}
        canSeeTrends={member.can_see_trends as boolean}
        canSeeOtherShifts={member.can_see_other_shifts as boolean}
        canVerifyMedication={member.can_verify_medication as boolean}
        handoffSections={sections}
      />
    </div>
  );
}
