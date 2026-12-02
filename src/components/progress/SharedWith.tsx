import Link from "next/link";
import { PROGRESS_LABELS as L } from "@/content/progress-labels";
/**
 * The owner's "Shared with Ruth and Noah" line under the period picker, as in the mockup, with a
 * link to Members, where the owner turns "Can see trends" on or off for each member (R8.13, R20).
 */
export function SharedWith({ names }: { names: string[] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-primary/5 px-3 py-1 text-sm">
      <p className="py-2">{L.sharedWith(names)}</p>
      <Link
        href="/more/members"
        className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-2"
      >
        {L.whoCanSee}
      </Link>
    </div>
  );
}
