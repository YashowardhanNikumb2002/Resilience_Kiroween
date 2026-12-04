import Link from "next/link";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";

/** The period choice. Plain links, so it works without script and by keyboard. */
export function PeriodPicker({ days }: { days: number }) {
  return (
    <nav
      aria-label={L.periodLabel}
      className="flex gap-1 rounded-full border border-border p-1"
    >
      {L.periods.map((p) => (
        <Link
          key={p.days}
          href={`/progress?days=${p.days}`}
          aria-current={p.days === days ? "page" : undefined}
          aria-label={p.label}
          className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3 font-semibold ${
            p.days === days ? "bg-primary text-onprimary underline" : "text-ink"
          }`}
        >
          {p.short}
        </Link>
      ))}
    </nav>
  );
}
