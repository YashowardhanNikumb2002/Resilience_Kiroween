import { PROGRESS_LABELS as L } from "@/content/progress-labels";
/**
 * The loading cards for the four Trends sections, shown while the AI week summary is written
 * (task 5.3; the model call can take several seconds). Each card has the section's real title,
 * one line of text and grey placeholder bars shaped like the content that will replace it, so the
 * page does not jump when it arrives. The bars pulse only when the phone allows motion. Screen
 * readers hear one status line instead of four. No label (Pattern noticed, Written by AI) shows
 * yet, because nothing has been noticed or written.
 */
export function TrendsLoading({ days }: { days: number }) {
  return (
    <>
      <p role="status" className="sr-only">
        {L.loadingStatus}
      </p>
      <LoadingCard title={L.summaryTitle(days)}>
        <Lines widths={["w-full", "w-full", "w-11/12", "w-full", "w-2/3"]} />
      </LoadingCard>
      <LoadingCard title={L.wentWellTitle}>
        <ul className="flex flex-col divide-y divide-primary/20">
          {[0, 1, 2].map((i) => (
            <li
              key={i}
              className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
            >
              <span className="size-10 shrink-0 rounded-full bg-primary/10" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Bar className="h-5 w-1/2" />
                <Bar className="w-full" />
                <Bar className="w-4/5" />
              </div>
            </li>
          ))}
        </ul>
      </LoadingCard>
      <LoadingCard title={L.needsChangeTitle}>
        <div className="flex items-start gap-3">
          <span className="size-10 shrink-0 rounded-full bg-accentbg" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Bar className="h-5 w-3/4" />
            <Bar className="w-full" />
            <Bar className="w-5/6" />
          </div>
        </div>
        <div className="flex flex-col gap-2 rounded-2xl border border-accent/30 bg-accentbg/40 p-3">
          <Bar className="h-6 w-28" />
          <Bar className="w-full" />
          <Bar className="w-full" />
          <Bar className="w-2/3" />
        </div>
      </LoadingCard>
      <LoadingCard title={L.timesOfDayTitle}>
        <div className="flex flex-col gap-4">
          {[5, 3, 4].map((dots, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Bar className="h-5 w-1/3" />
              <div className="flex gap-1.5">
                {Array.from({ length: dots }, (_, d) => (
                  <span key={d} className="size-6 rounded-full bg-primary/10" />
                ))}
              </div>
            </div>
          ))}
        </div>
        <Lines widths={["w-full", "w-full", "w-3/4"]} />
      </LoadingCard>
    </>
  );
}
function LoadingCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="card-surface flex flex-col gap-3"
      aria-label={title}
      aria-busy="true"
    >
      <h2 className="text-2xl font-bold text-primary">{title}</h2>
      <p className="text-sm text-muted">{L.loadingSection}</p>
      <div
        aria-hidden="true"
        className="flex flex-col gap-3 motion-safe:animate-pulse"
      >
        {children}
      </div>
    </section>
  );
}
function Lines({ widths }: { widths: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      {widths.map((w, i) => (
        <Bar key={i} className={w} />
      ))}
    </div>
  );
}
function Bar({ className = "" }: { className?: string }) {
  return (
    <span
      className={`block rounded-full bg-primary/10 ${/\bh-/.test(className) ? "" : "h-4"} ${className}`}
    />
  );
}
