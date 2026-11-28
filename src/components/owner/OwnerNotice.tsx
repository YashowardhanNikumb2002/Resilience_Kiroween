import Link from "next/link";
import { OWNER_LABELS } from "@/content/owner-labels";

/** Shown to someone who is not an owner, or when the page could not load. Says nothing more (E-3). */
export function OwnerNotice({ kind }: { kind: "not_owner" | "error" }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-4">
      <h1 className="text-xl font-semibold">
        {kind === "not_owner"
          ? OWNER_LABELS.ownerOnlyHeading
          : OWNER_LABELS.moreHeading}
      </h1>
      <p className="mt-2">
        {kind === "not_owner"
          ? OWNER_LABELS.notOwnerBody
          : OWNER_LABELS.loadFailed}
      </p>
      <Link
        href="/more"
        className="mt-4 inline-flex min-h-11 min-w-11 items-center rounded-lg border border-border px-4 font-medium"
      >
        {OWNER_LABELS.backToMore}
      </Link>
    </section>
  );
}
