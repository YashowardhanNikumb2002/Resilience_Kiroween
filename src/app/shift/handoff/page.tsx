import Link from "next/link";
import { redirect } from "next/navigation";
import { InfoLabel } from "@/components/safety/InfoLabel";
import { AddendumForm } from "@/components/shift/AddendumForm";
import { AddToProfileForm } from "@/components/shift/AddToProfileForm";
import { formatters } from "@/components/shift/format";
import { HandoffForm } from "@/components/shift/HandoffForm";
import { HandoffView } from "@/components/shift/HandoffView";
import { ShiftNotice } from "@/components/shift/ShiftNotice";
import { SubmittedFocus } from "@/components/shift/SubmittedFocus";
import { HANDOFF_LABELS, SHIFT_LABELS } from "@/content/shift-labels";
import { UI_LABELS } from "@/content/ui-labels";
import { isUuid } from "@/server/member-api";
import { loadHandoffForm } from "@/server/handoff-form";

// The end-of-shift handoff (tasks 3.7 and 3.10, OD-44, R5.4 to R5.8, R5.11, R5.13, R5.14, J1
// step 8). The summary comes from the shift's records; the caregiver chooses what goes on, may
// write one note, and signs with initials. The note and choices autosave. Once submitted, the handoff is shown as it
// was handed over, and only an addendum or an "add to profile" note can follow it.
export const dynamic = "force-dynamic";

function Back() {
  return (
    <Link
      href="/today"
      className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
    >
      {UI_LABELS.backToToday}
    </Link>
  );
}

export default async function HandoffPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const param = (await searchParams).shift;
  const shiftParam = typeof param === "string" && isUuid(param) ? param : null;
  const data = await loadHandoffForm(shiftParam);
  if (data.status === "signed_out")
    redirect(
      `/sign-in?returnTo=${encodeURIComponent(shiftParam ? `/shift/handoff?shift=${shiftParam}` : "/shift/handoff")}`,
    );
  if (data.status === "error" || data.status === "not_member")
    return <ShiftNotice kind={data.status} />;
  if (data.status === "no_shift")
    return (
      <section className="card-surface flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {HANDOFF_LABELS.title}
        </h1>
        <p>{HANDOFF_LABELS.noShift}</p>
        <Back />
      </section>
    );
  const fmt = formatters(data.timeZone);
  const { shift } = data;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Back />
        <h1
          id="handoff-heading"
          tabIndex={-1}
          className="text-[1.75rem] font-bold leading-tight text-primary focus:outline-none"
        >
          {data.status === "submitted"
            ? HANDOFF_LABELS.submittedTitle
            : HANDOFF_LABELS.title}
        </h1>
        <p>
          {shift.label ? `${shift.label} · ` : ""}
          {SHIFT_LABELS.shiftTime(
            fmt.date(shift.starts_at),
            fmt.time(shift.starts_at),
            fmt.time(shift.ends_at),
          )}
        </p>
      </header>

      {data.status === "draft" ? (
        <HandoffForm
          shiftId={shift.id}
          timeZone={data.timeZone}
          initialDraft={data.draft}
          initialValues={data.values}
          tasks={data.tasks}
          moments={data.moments}
          prep={data.prep}
          next={data.next}
          people={data.people}
          userId={data.userId}
        />
      ) : (
        <>
          <SubmittedFocus shiftId={shift.id} headingId="handoff-heading" />
          {!data.mine && (
            <p className="font-semibold">{HANDOFF_LABELS.otherSubmitted}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <InfoLabel kind="recorded" />
          </div>
          <HandoffView handoff={data.handoff} names={data.names} fmt={fmt} />
          {data.canAddendum && (
            <div className="card-surface flex flex-col gap-2">
              {data.leftoverDraft && (
                <p className="font-semibold">{HANDOFF_LABELS.leftoverDraft}</p>
              )}
              <AddendumForm
                handoffId={data.handoff.id}
                initialText={data.leftoverDraft ?? ""}
              />
            </div>
          )}
          {data.mine && (
            <div className="card-surface">
              <AddToProfileForm
                handoffId={data.handoff.id}
                savesDirectly={
                  data.role === "owner" || data.role === "family_caregiver"
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
