import Link from "next/link";
import { InviteForm } from "@/components/owner/InviteForm";
import {
  MemberList,
  type MemberRow,
  type OpenInvite,
} from "@/components/owner/MemberList";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { MEMBER_LABELS, OWNER_LABELS } from "@/content/owner-labels";
import { loadOwnerCircle } from "@/server/owner-circle";
import { formatDate } from "@/server/owner-format";

// Always read fresh: removing a member or accepting an invite must show at once.
export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const { supabase, circleId, userId } = owner;

  const [members, invites] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, user_id, role, can_verify_medication, created_at")
      .eq("circle_id", circleId)
      .is("removed_at", null)
      .order("created_at"),
    supabase
      .from("invitations")
      .select("id, role, expires_at, accepted_at, cancelled_at")
      .eq("circle_id", circleId)
      .is("accepted_at", null)
      .is("cancelled_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);
  if (members.error || invites.error) return <OwnerNotice kind="error" />;

  const ids = (members.data ?? []).map((m) => m.user_id as string);
  const names = await supabase
    .from("user_profiles")
    .select("id, display_name")
    .in("id", ids);
  if (names.error) return <OwnerNotice kind="error" />;
  const nameOf = new Map(
    (names.data ?? []).map((p) => [p.id as string, p.display_name as string]),
  );

  const rows: MemberRow[] = (members.data ?? []).map((m) => ({
    id: m.id as string,
    name: nameOf.get(m.user_id as string) ?? "",
    role: m.role as MemberRow["role"],
    canVerifyMedication: m.can_verify_medication as boolean,
    joinedOn: formatDate(m.created_at as string),
    isYou: m.user_id === userId,
  }));
  const open: OpenInvite[] = (invites.data ?? []).map((i) => ({
    id: i.id as string,
    role: i.role as OpenInvite["role"],
    expiresOn: formatDate(i.expires_at as string),
  }));

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/more"
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
      >
        {OWNER_LABELS.backToMore}
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight text-primary">
        {MEMBER_LABELS.heading}
      </h1>
      <InviteForm circleId={circleId} />
      <MemberList members={rows} openInvites={open} />
    </div>
  );
}
