import { redirect } from "next/navigation";
import { OwnerNotice } from "@/components/owner/OwnerNotice";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { BackLink } from "@/components/shell/BackLink";
import { GOOD_MOMENTS_LABELS as L } from "@/content/good-moments-labels";
import { BEHAVIOR_TAGS } from "@/content/standard-texts";
import { groupByDay } from "@/lib/good-moments";
import { loadGoodMoments, GOOD_MOMENTS_LIMIT } from "@/server/good-moments";
import { loadMyCircle } from "@/server/my-circle";

// Always read fresh: a moment recorded a minute ago must show.
export const dynamic = "force-dynamic";

const tagLabel = (key: string) =>
  (BEHAVIOR_TAGS as Record<string, { label: string } | undefined>)[key]
    ?.label ?? key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

// The Good moments list (task 3.14, R14.11). Every item is Recorded: a named person entered it.
// What each person may see is decided by the database (good_moments_v runs as the caller).
export default async function GoodMomentsPage() {
  const me = await loadMyCircle();
  if (me.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/more/good-moments")}`);
  if (me.status !== "ok") return <OwnerNotice kind="error" />;
  const data = await loadGoodMoments(me.supabase, me.circleId);
  if (data.status !== "ok")
    return (
      <div className="flex flex-col gap-4">
        <BackLink href="/more" label={L.backToMore} />
        <p role="alert" className="card-surface text-urgent">
          {L.loadError}
        </p>
      </div>
    );
  const days = groupByDay(data.moments, data.timeZone);
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", {
      timeZone: data.timeZone,
      hour: "numeric",
      minute: "2-digit",
    });
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/more" label={L.backToMore} />
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {L.heading}
      </h1>
      <p>{L.intro}</p>
      {days.length === 0 ? (
        <p className="card-surface">{L.empty}</p>
      ) : (
        days.map((d) => (
          <section
            key={d.day}
            className="flex flex-col gap-2"
            aria-label={d.day}
          >
            <h2 className="text-lg font-bold text-primary">{d.day}</h2>
            <ul className="flex flex-col gap-2">
              {d.moments.map((m) => (
                <li key={m.id} className="card-surface flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <InfoLabel kind="recorded" />
                    <p className="font-semibold">
                      {m.tagKeys.map(tagLabel).join(", ")}
                    </p>
                  </div>
                  <p className="text-base text-muted">
                    {time(m.observedAt)}.{" "}
                    {L.recordedBy(data.names.get(m.authorId) ?? L.someone)}.
                  </p>
                  {m.note && (
                    <p>
                      <span className="font-medium">{L.noteLabel}: </span>
                      {m.note}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {data.limited && (
        <p className="text-muted">{L.showingLatest(GOOD_MOMENTS_LIMIT)}</p>
      )}
    </div>
  );
}
