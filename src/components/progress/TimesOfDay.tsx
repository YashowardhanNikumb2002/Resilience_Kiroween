import {
  PROGRESS_LABELS as L,
  TIME_MARKS_MAX,
} from "@/content/progress-labels";
import type { TimeBand } from "@/server/trends/sections";

/**
 * Good moments, hard moments and tasks not done by time of day (R8.17), drawn as in the mockup
 * (`docs/decisions/images/progress-trends-ai-mockup.png`): a legend, then per band one mark per
 * recorded entry. Nothing relies on color alone (A-3): each kind has its own shape (filled circle,
 * filled triangle, outlined square), the marks are hidden from screen readers and each band has a
 * screen-reader sentence with the counts. The band with the most hard moments and tasks not done
 * has a warm box and the words of `busiestTag`.
 */
type Kind = "good" | "hard" | "notDone";
const KINDS: Kind[] = ["good", "hard", "notDone"];

function Shape({
  kind,
  className = "size-[18px]",
}: {
  kind: Kind;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {kind === "good" && (
        <circle cx="9" cy="9" r="8.5" className="fill-primary" />
      )}
      {kind === "hard" && (
        <polygon points="9,1 17.5,17 0.5,17" className="fill-accent" />
      )}
      {kind === "notDone" && (
        <rect
          x="1.25"
          y="1.25"
          width="15.5"
          height="15.5"
          rx="2"
          strokeWidth="2.5"
          className="fill-surface stroke-muted"
        />
      )}
    </svg>
  );
}

function Marks({ band }: { band: TimeBand }) {
  const groups = KINDS.map((kind) => ({ kind, n: band[kind] })).filter(
    (g) => g.n > 0,
  );
  if (groups.length === 0) {
    return (
      <p aria-hidden="true" className="text-sm text-muted">
        {L.bandNothing}
      </p>
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      {groups.map(({ kind, n }) => (
        <span key={kind} className="flex flex-wrap items-center gap-1">
          {Array.from({ length: Math.min(n, TIME_MARKS_MAX) }, (_, i) => (
            <Shape key={i} kind={kind} />
          ))}
          {n > TIME_MARKS_MAX && (
            <span className="text-sm font-semibold text-muted">
              {L.moreMarks(n - TIME_MARKS_MAX)}
            </span>
          )}
        </span>
      ))}
    </div>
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
    <div className="flex flex-col gap-3">
      <ul className="flex flex-wrap gap-x-5 gap-y-2" aria-label={L.legendLabel}>
        {KINDS.map((kind) => (
          <li key={kind} className="flex items-center gap-2">
            <Shape kind={kind} />
            {L.legend[kind]}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-2">
        {bands.map((b) => {
          const top = b.group === busiest;
          return (
            <li
              key={b.group}
              className={`flex flex-col gap-1.5 ${
                top
                  ? "-mx-2 rounded-2xl border-2 border-accent/40 bg-accentbg/70 px-2 py-2"
                  : "py-1"
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h3 className="font-bold">{L.bands[b.group]}</h3>
                <span className="text-sm text-muted">
                  {L.bandHours[b.group]}
                </span>
              </div>
              {top && (
                <p className="text-sm font-semibold text-accent">
                  {L.busiestTag}
                </p>
              )}
              <p className="sr-only">
                {L.bandCountsSr(
                  L.goodCount(b.good),
                  L.hardCount(b.hard),
                  L.notDoneCount(b.notDone),
                )}
              </p>
              <Marks band={b} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
