import Link from "next/link";
import { OWNER_LABELS } from "@/content/owner-labels";
import { Button } from "@/components/ui/button";

/** Shown to someone who is not an owner, or when the page could not load. Says nothing more (E-3). */
export function OwnerNotice({ kind }: { kind: "not_owner" | "error" }) {
  return (
    <section className="surface-tint rounded-2xl border border-primary/30 p-5 shadow-sm">
      <h1 className="text-xl font-bold text-primary">
        {kind === "not_owner"
          ? OWNER_LABELS.ownerOnlyHeading
          : OWNER_LABELS.moreHeading}
      </h1>
      <p className="mt-2">
        {kind === "not_owner"
          ? OWNER_LABELS.notOwnerBody
          : OWNER_LABELS.loadFailed}
      </p>
      <Button asChild variant="outline" className="mt-4">
        <Link href="/more">{OWNER_LABELS.backToMore}</Link>
      </Button>
    </section>
  );
}
