import { redirect } from "next/navigation";
import { CountsProgress } from "@/components/progress/CountsProgress";
import { PeriodPicker } from "@/components/progress/PeriodPicker";
import { ProgressNotice } from "@/components/progress/ProgressNotice";
import { SharedWith } from "@/components/progress/SharedWith";
import { TrendsView } from "@/components/progress/TrendsView";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { loadProgress } from "@/server/progress";
// Read fresh: a saved entry must show at once.
export const dynamic = "force-dynamic";
// The Trends tab (task 5.2, R8, R8.13 to R8.21, OD-46). The owner and members the owner switched
// on "Can see trends" for see the sections; a professional helper sees counts only. What any of
// them can read is decided by row-level security; the role here only picks what to render.
export default async function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { days, regenerate } = await searchParams;
  const data = await loadProgress(days, regenerate === "1");
  if (data.status === "signed_out")
    redirect(`/sign-in?returnTo=${encodeURIComponent("/progress")}`);
  if (data.status !== "ok") return <ProgressNotice kind={data.status} />;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-[1.75rem] font-bold leading-tight text-primary">
          {L.title}
        </h1>
        <PeriodPicker days={data.days} />
        {data.view === "trends" && data.sharedWith && (
          <SharedWith names={data.sharedWith} />
        )}
      </header>
      {data.view === "trends" ? (
        <TrendsView data={data} />
      ) : (
        <>
          <CountsProgress data={data} />
          <p className="text-muted">{STANDARD_TEXTS.trendNote.text}</p>
        </>
      )}
    </div>
  );
}
