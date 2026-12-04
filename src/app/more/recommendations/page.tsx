import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import {
  RecommendationCard,
  type RecommendationView,
} from "@/components/recommendations/RecommendationCard";
import { RecommendationForm } from "@/components/recommendations/RecommendationForm";
import { BackLink } from "@/components/shell/BackLink";
import { RECOMMENDATION_LABELS as L } from "@/content/recommendation-labels";
import { loadPreferredName } from "@/server/intake";
import { loadMyCircle } from "@/server/my-circle";
import { formatDate } from "@/server/owner-format";
import { loadRecommendations } from "@/server/recommendations";
import { dayInZone } from "@/server/today-plan";

// Always read fresh: a decision must show at once.
export const dynamic = "force-dynamic";

// Items the care team recommended (task 2.5, R13). Owners and family caregivers add; only the owner
// confirms and declines (R13.3). A professional helper sees confirmed items only, read-only: the database returns no
// other rows to them. Hiding a button is a convenience; the routes and the database check the role.
export default async function RecommendationsPage() {
  const me = await loadMyCircle();
  if (me.status === "signed_out")
    redirect(
      `/sign-in?returnTo=${encodeURIComponent("/more/recommendations")}`,
    );
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const { supabase, circleId, role } = me;
  const canEdit = role === "owner" || role === "family_caregiver";
  // Only the owner confirms or declines (2026-11-29). The database checks this again.
  const isOwner = role === "owner";

  const [loaded, circle, name] = await Promise.all([
    loadRecommendations(supabase, circleId),
    supabase
      .from("care_circles")
      .select("time_zone")
      .eq("id", circleId)
      .maybeSingle(),
    loadPreferredName(supabase, circleId),
  ]);
  if (loaded.status !== "ok" || circle.error || !circle.data)
    return <OwnerNotice kind="error" />;
  const today = dayInZone(circle.data.time_zone as string);
  const who = (id: string | null) =>
    (id && loaded.names.get(id)) || "a former member";

  const views = loaded.items.map((i): RecommendationView => {
    const lines = [L.enteredLine(who(i.enteredBy), formatDate(i.createdAt))];
    if (i.decidedAt) {
      lines.push(
        (i.status === "declined" ? L.declinedLine : L.confirmedLine)(
          who(i.decidedBy),
          formatDate(i.decidedAt),
        ),
      );
    }
    return {
      id: i.id,
      kind: i.kind,
      title: i.title,
      details: i.details,
      clinicianName: i.clinicianName,
      recommendedOnText: formatDate(`${i.recommendedOn}T00:00:00Z`),
      status: i.status,
      lines,
      version: i.version,
    };
  });
  const section = (
    status: RecommendationView["status"],
    heading: string,
    empty: string,
  ) => {
    const list = views.filter((v) => v.status === status);
    return (
      <section className="flex flex-col gap-3" aria-label={heading}>
        <h2 className="text-2xl font-bold">{heading}</h2>
        {list.length === 0 ? (
          <p className="text-muted">{empty}</p>
        ) : (
          list.map((v) => (
            <RecommendationCard
              key={v.id}
              item={v}
              canDecide={isOwner}
              today={today}
            />
          ))
        )}
      </section>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more" label={L.backToMore} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.heading}
      </h1>
      <p>
        {isOwner ? L.ownerIntro(name) : canEdit ? L.intro(name) : L.helperIntro}
      </p>
      {canEdit && (
        <RecommendationForm
          circleId={circleId}
          today={today}
          isOwner={isOwner}
        />
      )}
      {canEdit && section("proposed", L.proposedHeading, L.proposedEmpty)}
      {section(
        "confirmed",
        L.confirmedHeading,
        canEdit ? L.confirmedEmpty : L.helperEmpty,
      )}
      {canEdit && section("declined", L.declinedHeading, L.declinedEmpty)}
    </div>
  );
}
