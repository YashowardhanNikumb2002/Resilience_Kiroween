import { ProgressTile } from "@/components/progress/ProgressTile";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import { LABELS } from "@/content/standard-texts";
import type { ProgressData } from "@/server/progress";

type Counts = Extract<ProgressData, { view: "counts" }>;

/**
 * What a professional helper sees: counts only, with no entries, notes or names (R8.13, matrix
 * "summary only"). The same tiles and the same minimum as the detailed view, but no drawer.
 */
export function CountsProgress({ data }: { data: Counts }) {
  const n = (measure: string) => data.totals[measure] ?? 0;
  const statusTotals = Object.keys(LABELS.taskStatus)
    .map((key) => ({ key, entries: n(`tasks_${key}`) }))
    .filter((s) => s.entries > 0);
  const taskTotal = statusTotals.reduce((sum, s) => sum + s.entries, 0);
  const continuityTotal =
    n("handoffs_submitted") + n("handoffs_read") + n("carried_over_closed");
  return (
    <div className="flex flex-col gap-6">
      <section className="card-surface flex flex-col gap-1">
        <h2 className="text-xl font-bold text-primary">{L.countsOnlyTitle}</h2>
        <p>{L.countsOnlyBody}</p>
      </section>
      <ProgressTile
        title={L.comfortTitle}
        entries={taskTotal + n("comfort_observations")}
      >
        <p className="text-lg font-semibold">
          {L.comfortObservations}: {n("comfort_observations")}
        </p>
        <h3 className="font-semibold">{L.taskStatusHeading}</h3>
        <ul className="flex flex-col gap-1">
          {statusTotals.map((s) => (
            <li key={s.key}>
              {(LABELS.taskStatus as Record<string, string>)[s.key]}:{" "}
              {s.entries}
            </li>
          ))}
        </ul>
      </ProgressTile>
      <ProgressTile title={L.continuityTitle} entries={continuityTotal}>
        <ul className="flex flex-col gap-1">
          <li>
            {L.handoffsSubmitted}: {n("handoffs_submitted")}
          </li>
          <li>
            {L.handoffsRead}: {n("handoffs_read")}
          </li>
          <li>
            {L.carriedOverClosed}: {n("carried_over_closed")}
          </li>
        </ul>
      </ProgressTile>
    </div>
  );
}
