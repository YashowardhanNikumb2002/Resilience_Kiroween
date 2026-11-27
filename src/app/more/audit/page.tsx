import Link from "next/link";
import { AuditTable, type AuditRow } from "@/components/owner/AuditTable";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { AUDIT_LABELS, OWNER_LABELS } from "@/content/owner-labels";
import { loadOwnerCircle } from "@/server/owner-circle";
import { formatDateTime } from "@/server/owner-format";

export const dynamic = "force-dynamic";
const LIMIT = 50;

export default async function AuditPage() {
  const owner = await loadOwnerCircle();
  if (owner.status !== "ok") return <OwnerNotice kind={owner.status} />;
  const { supabase, circleId } = owner;

  // Only these columns: the metadata is ids and flags, which the owner has no need to read here.
  const { data, error } = await supabase
    .from("audit_log")
    .select("id, actor_id, action, occurred_at")
    .eq("circle_id", circleId)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(LIMIT);
  if (error) return <OwnerNotice kind="error" />;

  const actorIds = [
    ...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean)),
  ] as string[];
  // Names come from user_profiles, which shows only people who share a circle with the owner.
  // Someone removed from the circle has no readable name and shows as a former member.
  const names = actorIds.length
    ? await supabase
        .from("user_profiles")
        .select("id, display_name")
        .in("id", actorIds)
    : { data: [], error: null };
  if (names.error) return <OwnerNotice kind="error" />;
  const nameOf = new Map(
    (names.data ?? []).map((p) => [p.id as string, p.display_name as string]),
  );

  const rows: AuditRow[] = (data ?? []).map((r) => ({
    id: r.id as number,
    action: r.action as string,
    actorName: r.actor_id ? (nameOf.get(r.actor_id as string) ?? null) : null,
    isSystem: !r.actor_id,
    when: formatDateTime(r.occurred_at as string),
  }));

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/more"
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
      >
        {OWNER_LABELS.backToMore}
      </Link>
      <h1 className="text-3xl font-extrabold tracking-tight text-primary">
        {AUDIT_LABELS.heading}
      </h1>
      <p>{AUDIT_LABELS.intro}</p>
      <AuditTable rows={rows} />
    </div>
  );
}
