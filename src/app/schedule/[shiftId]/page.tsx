import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { ShiftEditor } from "@/components/schedule/ShiftEditor";
import { SuggestChange } from "@/components/schedule/SuggestionControls";
import { SCHEDULE_LABELS as L } from "@/content/schedule-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { isUuid } from "@/server/member-api";
import { loadShiftDetail } from "@/server/schedule";

// One shift (task 3.11, R19.2, R19.3, R19.5, R19.6). Its tasks show only to someone who may read
// them (the database decides). The owner edits it here; anyone else may send a suggestion.
export const dynamic = "force-dynamic";

export default async function ShiftPage({
  params,
}: {
  params: Promise<{ shiftId: string }>;
}) {
  const { shiftId } = await params;
  if (!isUuid(shiftId)) notFound();
  const data = await loadShiftDetail(shiftId, null);
  if (data.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent(`/schedule/${shiftId}`)}`);
  if (data.status === "not_found") notFound();
  if (data.status !== "ok" || !data.shift)
    return (
      <p role="alert" className="card-surface">
        {L.errors.SAVE_FAILED}
      </p>
    );
  const { shift } = data;
  const day = new Date(`${shift.date}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const names = shift.caregiverIds
    .map((id) => data.people.find((p) => p.id === id)?.name ?? L.someone)
    .join(", ");
  return (
    <div className="flex flex-col gap-5">
      <Link
        href={`/schedule?from=${shift.date}`}
        className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
      >
        {L.backToSchedule}
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {shift.label ?? L.title}
        </h1>
        <p>
          {day}, {L.shiftTime(shift.start, shift.end)}
        </p>
        <p>{names}</p>
        {shift.mine && (
          <p className="self-start rounded-full bg-primary px-2 py-0.5 text-sm font-semibold text-onprimary">
            {L.yourShift}
          </p>
        )}
      </header>

      <section
        aria-labelledby="tasks-h"
        className="card-surface flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="tasks-h" className="text-xl font-bold text-primary">
            {L.tasksHeading}
          </h2>
          <InfoLabel kind="recorded" />
        </div>
        {data.tasks === null ? (
          <p>{L.tasksHidden}</p>
        ) : data.tasks.length === 0 ? (
          <p>{L.noTasks}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {data.tasks.map((t) => (
              <li key={t.id} className="rounded-2xl border border-border p-3">
                <p className="font-semibold">
                  {t.name}
                  {t.dueTime && (
                    <span className="font-normal text-muted">
                      {" "}
                      · {t.dueTime}
                    </span>
                  )}
                </p>
                {t.addedFromHandoff && (
                  <p className="text-sm text-muted">{L.addedFromHandoff}</p>
                )}
                {t.isMedication && (
                  <p className="text-sm">
                    {STANDARD_TEXTS.medicationUncertainty.text}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.editor ? (
        <ShiftEditor
          circleId={data.circleId}
          shift={shift}
          members={data.editor.members}
          plan={data.editor.plan}
          selected={data.editor.selected}
          defaultDate={shift.date}
        />
      ) : (
        <SuggestChange circleId={data.circleId} shiftId={shift.id} />
      )}
    </div>
  );
}
