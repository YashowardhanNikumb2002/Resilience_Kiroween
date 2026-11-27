import Link from "next/link";
import { UI_LABELS } from "@/content/ui-labels";

/** Shown when access is denied. It says nothing about whether the record exists (E-3). */
export function AccessDenied() {
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <h1 className="text-xl font-semibold">{UI_LABELS.accessDeniedHeading}</h1>
      <p className="mt-2">{UI_LABELS.accessDeniedBody}</p>
      <Link
        href="/today"
        className="mt-4 inline-flex min-h-11 min-w-11 items-center rounded-lg bg-primary px-4 font-medium text-onprimary"
      >
        {UI_LABELS.backToToday}
      </Link>
    </section>
  );
}
