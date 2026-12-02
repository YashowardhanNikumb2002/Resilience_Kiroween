import Link from "next/link";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";

/** The period choice. Plain links, so it works without script and by keyboard. */
export function PeriodPicker({ days }: { days: number }) {
  return (
    <nav aria-label={L.periodLabel} className="flex flex-wrap gap-2">
      {L.periods.map((p) => (
        <Link
          key={p.days}
          href={`/progress?days=${p.days}`}
          aria-current={p.days === days ? "page" : undefined}
          className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 font-semibold ${
            p.days === days
              ? "border-primary bg-primary text-onprimary underline"
              : "border-primary/40 text-ink"
          }`}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}
