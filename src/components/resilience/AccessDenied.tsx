import Link from "next/link";
import { Button } from "@/components/ui/button";
import { UI_LABELS } from "@/content/ui-labels";

/** Shown when access is denied. It says nothing about whether the record exists (E-3). */
export function AccessDenied() {
  return (
    <section className="surface-tint rounded-2xl border border-primary/30 p-5 shadow-sm">
      <h1 className="text-xl font-semibold text-primary">
        {UI_LABELS.accessDeniedHeading}
      </h1>
      <p className="mt-2">{UI_LABELS.accessDeniedBody}</p>
      <Button asChild className="mt-4">
        <Link href="/today">{UI_LABELS.backToToday}</Link>
      </Button>
    </section>
  );
}
