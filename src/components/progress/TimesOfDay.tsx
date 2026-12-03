import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { TimeBand } from "@/server/trends/sections";

/**
 * Good moments, hard moments and tasks not done by time of day (R8.17). Simplified for older
 * readers (2026-12-02): instead of one mark per entry and a legend to decode, each part of the day
 * lists the three counts in words ("5 good moments", "0 hard moments"), always in the same order,
 * so the parts of the day can be compared line by line without counting. A small shape stays in
 * front of each line as a second cue; nothing relies on color or shape alone (A-3), because the
 * words carry the meaning, and the shapes are hidden from screen readers. The part of the day with
 * the most hard moments and tasks not done has a warm box and the words of `busiestTag`.
 */
type Kind = "good" | "hard" | "notDone";
const KINDS: Kind[] = ["good", "hard", "notDone"];

function Shape({ kind }: { kind: Kind }) {
  return (
    <svg
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="size-[18px] shrink-0"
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

export function TimesOfDay({
  bands,
  busiest,
}: {
  bands: TimeBand[];
  busiest: TimeBand["group"] | null;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {bands.map((b) => {
        const top = b.group === busiest;
        const empty = KINDS.every((k) => b[k] === 0);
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
              <span className="text-sm text-muted">{L.bandHours[b.group]}</span>
            </div>
            {top && (
              <p className="text-sm font-semibold text-accent">
                {L.busiestTag}
              </p>
            )}
            {empty ? (
              <p className="text-muted">{L.bandNothing}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {KINDS.map((kind) => (
                  <li
                    key={kind}
                    className={`flex items-center gap-2 ${
                      b[kind] === 0 ? "text-muted" : ""
                    }`}
                  >
                    <Shape kind={kind} />
                    <span>{L.bandLine[kind](b[kind])}</span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
