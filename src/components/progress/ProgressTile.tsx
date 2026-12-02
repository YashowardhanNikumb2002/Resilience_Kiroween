import { InfoLabel } from "@/components/safety/InfoLabel";
import { NotEnoughEntries } from "@/components/progress/NotEnoughEntries";
import { PROGRESS_MINIMUM_ENTRIES } from "@/content/progress-labels";

/**
 * One tile of the Progress screen. Every item inside is Recorded (a named person entered it).
 * With fewer than the minimum entries (OI-8) the tile shows the R8.9 "not enough entries" text
 * and none of its figures, so nothing is filled in from too little data (R8.9).
 */
export function ProgressTile({
  title,
  entries,
  children,
}: {
  title: string;
  /** Entries behind this tile in the period. */
  entries: number;
  children: React.ReactNode;
}) {
  return (
    <section className="card-surface flex flex-col gap-3" aria-label={title}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-2xl font-bold text-primary">{title}</h2>
        <InfoLabel kind="recorded" />
      </div>
      {entries < PROGRESS_MINIMUM_ENTRIES ? <NotEnoughEntries /> : children}
    </section>
  );
}
