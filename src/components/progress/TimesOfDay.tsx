import { PROGRESS_LABELS as L } from "@/content/progress-labels";
import type { TimeBand } from "@/server/trends/sections";

/**
 * Good moments, hard moments and tasks not done by time of day (R8.17), as one horizontal bar per
 * part of the day (2026-12-02, simplified for older readers). The bar is split into a colored part
 * per kind, sized by its count; all bars share one scale, so a busier part of the day has a longer
 * bar. Under each bar, the same three counts are written out ("5 good moments"), always in the same
 * order, so nothing relies on color alone (A-3). The kinds also differ by more than color: good is
 * solid purple, hard is solid brown, and not done is grey stripes; a small gap separates the parts.
 * Bars are hidden from screen readers, which read the written counts. The part of the day with the
 * most hard moments and tasks not done has a warm box and the words of `busiestTag`.
 */
type Kind = "good" | "hard" | "notDone";
const KINDS: Kind[] = ["good", "hard", "notDone"];

/** The look of each kind, used for the bar parts and the small swatches. */
const FILL: Record<Kind, string> = {
  good: "bg-primary",
  hard: "bg-accent",
  notDone:
    "bg-surface [background-image:repeating-linear-gradient(135deg,var(--muted)_0_3px,transparent_3px_7px)]",
};
/** The number inside a bar part, when the part is wide enough to hold it. */
const NUMBER: Record<Kind, string> = {
  good: "text-onprimary",
  hard: "text-onprimary",
  notDone: "rounded bg-surface px-1 text-ink",
};
/** A part narrower than this share of the bar shows no number inside (the words below have it). */
const MIN_SHARE_FOR_NUMBER = 0.12;

function Swatch({ kind }: { kind: Kind }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-4 shrink-0 rounded-sm ring-1 ring-border/40 ${FILL[kind]}`}
    />
  );
}

function Bar({ band, scale }: { band: TimeBand; scale: number }) {
  const total = KINDS.reduce((n, k) => n + band[k], 0);
  return (
    <div
      aria-hidden="true"
      className="h-8 w-full overflow-hidden rounded-full bg-primary/10"
    >
      {total > 0 && (
        <div
          className="flex h-full gap-0.5"
          style={{ width: `${(total / scale) * 100}%` }}
        >
          {KINDS.filter((k) => band[k] > 0).map((k) => (
            <div
              key={k}
              className={`flex h-full items-center justify-center text-sm font-bold ${FILL[k]}`}
              style={{ flexGrow: band[k], flexBasis: 0 }}
            >
              {band[k] / scale >= MIN_SHARE_FOR_NUMBER && (
                <span className={NUMBER[k]}>{band[k]}</span>
              )}
            </div>
          ))}
        </div>
      )}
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
  // One scale for every bar: the longest bar is the part of the day with the most entries.
  const scale = Math.max(
    1,
    ...bands.map((b) => KINDS.reduce((n, k) => n + b[k], 0)),
  );
  return (
    <ul className="flex flex-col gap-3">
      {bands.map((b) => {
        const top = b.group === busiest;
        const empty = KINDS.every((k) => b[k] === 0);
        return (
          <li
            key={b.group}
            className={`flex flex-col gap-2 ${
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
            <Bar band={b} scale={scale} />
            {empty ? (
              <p className="text-muted">{L.bandNothing}</p>
            ) : (
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {KINDS.map((kind) => (
                  <li
                    key={kind}
                    className={`flex items-center gap-2 ${
                      b[kind] === 0 ? "text-muted" : ""
                    }`}
                  >
                    <Swatch kind={kind} />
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
