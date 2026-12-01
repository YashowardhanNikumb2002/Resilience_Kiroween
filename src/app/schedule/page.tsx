import Link from "next/link";
import { redirect } from "next/navigation";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { CloseSuggestion } from "@/components/schedule/SuggestionControls";
import { SCHEDULE_LABELS as L } from "@/content/schedule-labels";
import { addDays } from "@/lib/schedule";
import { loadScheduleWeek } from "@/server/schedule";

// The Schedule tab (task 3.11, R19). Shifts as time blocks by day, each with who works it and
// when. The owner opens every shift and sees open suggestions; anyone else opens only their own
// shifts (marked "Your shift" in words, not color alone, R17.4), unless the owner allowed more.
export const dynamic = "force-dynamic";

const dayTitle = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "short",
    day: "numeric",
  });

export default async function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const p = (await searchParams).from;
  const data = await loadScheduleWeek(typeof p === "string" ? p : null);
  if (data.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/schedule")}`);
  if (data.status !== "ok")
    return (
      <p role="alert" className="card-surface">
        {data.status === "not_member" ? L.notMember : L.errors.SAVE_FAILED}
      </p>
    );
  const owner = data.role === "owner";
  const nameOf = (id: string) =>
    data.people.find((x) => x.id === id)?.name ?? L.someone;
  const shiftById = new Map(data.shifts.map((s) => [s.id, s]));
  const nav =
    "inline-flex min-h-11 items-center rounded-2xl border-2 border-primary/50 px-3 font-semibold text-primary";
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {L.title}
        </h1>
        <p className="text-muted">{L.intro}</p>
        <nav aria-label={L.title} className="flex flex-wrap gap-2">
          <Link
            href={`/schedule?from=${addDays(data.from, -7)}`}
            className={nav}
          >
            {L.previousWeek}
          </Link>
          {data.from !== data.today && (
            <Link href="/schedule" className={nav}>
              {L.thisWeek}
            </Link>
          )}
          <Link
            href={`/schedule?from=${addDays(data.from, 7)}`}
            className={nav}
          >
            {L.nextWeek}
          </Link>
        </nav>
        {owner && (
          <Link
            href={`/schedule/new?date=${data.from}`}
            className="btn-primary self-start"
          >
            {L.newShift}
          </Link>
        )}
      </header>

      {owner && (
        <section
          aria-labelledby="sugg-h"
          className="card-surface flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="sugg-h" className="text-xl font-bold text-primary">
              {L.suggestionsHeading}
            </h2>
            <InfoLabel kind="recorded" />
          </div>
          {data.suggestions.length === 0 ? (
            <p>{L.noSuggestions}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.suggestions.map((s) => {
                const shift = s.shiftId ? shiftById.get(s.shiftId) : null;
                const what = shift
                  ? `${dayTitle(shift.date)}, ${L.shiftTime(shift.start, shift.end)}`
                  : (s.taskName ?? "");
                return (
                  <li
                    key={s.id}
                    className="rounded-2xl border border-border p-3"
                  >
                    <p className="text-sm text-muted">
                      {L.suggestionFrom(
                        nameOf(s.authorId),
                        new Date(s.createdAt).toLocaleString("en-US", {
                          timeZone: data.timeZone,
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        }),
                      )}
                    </p>
                    {what && (
                      <p className="text-sm">{L.suggestionAbout(what)}</p>
                    )}
                    <p className="whitespace-pre-line">{s.text}</p>
                    <CloseSuggestion
                      circleId={data.circleId}
                      suggestionId={s.id}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {data.days.map((day) => {
        const shifts = data.shifts.filter((s) => s.date === day);
        return (
          <section
            key={day}
            aria-labelledby={`day-${day}`}
            className="flex flex-col gap-2"
          >
            <h2 id={`day-${day}`} className="text-lg font-bold text-primary">
              {dayTitle(day)}
            </h2>
            {shifts.length === 0 ? (
              <p className="text-muted">{L.noShifts}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {shifts.map((s) => {
                  const body = (
                    <>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">
                          {L.shiftTime(s.start, s.end)}
                        </span>
                        {s.label && (
                          <span className="text-muted">· {s.label}</span>
                        )}
                        {s.mine && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-onprimary">
                            {L.yourShift}
                          </span>
                        )}
                      </span>
                      <span>{s.caregiverIds.map(nameOf).join(", ")}</span>
                    </>
                  );
                  return (
                    <li key={s.id}>
                      {s.canOpen ? (
                        <Link
                          href={`/schedule/${s.id}`}
                          className={`card-surface flex min-h-14 flex-col gap-1 transition hover:-translate-y-0.5 ${s.mine ? "border-2 border-primary" : ""}`}
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="flex min-h-14 flex-col gap-1 rounded-3xl border border-border bg-surface/60 p-5">
                          {body}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
