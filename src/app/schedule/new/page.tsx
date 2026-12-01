import Link from "next/link";
import { redirect } from "next/navigation";
import { ShiftEditor } from "@/components/schedule/ShiftEditor";
import { SCHEDULE_LABELS as L } from "@/content/schedule-labels";
import { loadShiftDetail, todayIn } from "@/server/schedule";

// A new shift (task 3.11, R19.2). Owner only: anyone else sees that only the owner changes the
// schedule, and the database refuses them in any case.
export const dynamic = "force-dynamic";

export default async function NewShiftPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const d = (await searchParams).date;
  const date =
    typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
  const data = await loadShiftDetail(null, date);
  if (data.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/schedule/new")}`);
  const back = (
    <Link
      href="/schedule"
      className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
    >
      {L.backToSchedule}
    </Link>
  );
  if (data.status !== "ok" || !data.editor)
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p role="alert" className="card-surface">
          {data.status === "not_found" ? L.notOwner : L.errors.SAVE_FAILED}
        </p>
      </div>
    );
  return (
    <div className="flex flex-col gap-4">
      {back}
      <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
        {L.newShift}
      </h1>
      <ShiftEditor
        circleId={data.circleId}
        shift={null}
        members={data.editor.members}
        plan={data.editor.plan}
        selected={data.editor.selected}
        defaultDate={date ?? todayIn(data.timeZone)}
      />
    </div>
  );
}
