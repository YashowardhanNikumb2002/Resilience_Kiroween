"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Icon } from "@/components/icons";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
/**
 * "Check for new entries": loads the Trends screen again from the server. It never forces a new
 * AI call: a summary is written again only when the entries changed since the saved one. After a
 * failed call the same entries wait 10 minutes before the next try (the server's backoff, which
 * is kept per server instance), so tapping again soon after a failure shows the fixed sentences
 * without a new call. The screen stays as it is until the new one is ready.
 */
export function RefreshTrends() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      onClick={() => start(() => router.refresh())}
      disabled={pending}
      aria-live="polite"
      className="-ml-0.5 inline-flex min-h-11 items-center gap-1.5 rounded-xl pr-2 font-semibold text-primary underline underline-offset-2 disabled:opacity-70"
    >
      <Icon
        name="refresh"
        className={`size-5 ${pending ? "motion-safe:animate-spin" : ""}`}
      />
      {pending ? L.refreshing : L.refreshButton}
    </button>
  );
}
