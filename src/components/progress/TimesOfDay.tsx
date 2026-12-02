import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { TimeBand } from "@/server/trends/sections";
/**
 * Good moments, hard moments and tasks not done by time of day (R8.17). Each kind has a shape
 * and a written count, and the band with the most hard moments and tasks not done has a thicker
 * outline and the words "Most recorded here", so nothing relies on color alone (A-3).
 */
function Shape({ kind }: { kind: "good" | "hard" | "notDone" }) {
  return (
    <svg
      viewBox="0 0 12 12"
      aria-hidden="true"
      className={`size-3.5 shrink-0 ${kind === "good" ? "fill-primary" : kind === "hard" ? "fill-accent" : "fill-ink"}`}
    >
      {kind === "good" && <circle cx="6" cy="6" r="5" />}
      {kind === "hard" && <polygon points="6,1 11,11 1,11" />}
      {kind === "notDone" && <rect x="1.5" y="1.5" width="9" height="9" />}
    </svg>
  );
}
export function TimesOfDay({
  bands,
  busiest,
}: {
  bands: TimeBand[];
  busiest: TimeBand["group"] | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {bands.map((b) => {
          const top = b.group === busiest;
          return (
            <li
              key={b.group}
              className={`flex flex-col gap-1 rounded-2xl p-3 ${top ? "border-[3px] border-primary" : "border border-border"}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h3 className="text-lg font-bold">
                  {L.bands[b.group]}{" "}
                  <span className="text-base font-normal text-muted">
                    {L.bandHours[b.group]}
                  </span>
                </h3>
                {top && (
                  <span className="font-semibold text-primary">
                    {L.busiestTag}
                  </span>
                )}
              </div>
              <p className="flex items-center gap-2">
                <Shape kind="good" />
                {L.goodCount(b.good)}
              </p>
              <p className="flex items-center gap-2">
                <Shape kind="hard" />
                {L.hardCount(b.hard)}
              </p>
              <p className="flex items-center gap-2">
                <Shape kind="notDone" />
                {L.notDoneCount(b.notDone)}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted">{L.timesLegend}</p>
    </div>
  );
}
