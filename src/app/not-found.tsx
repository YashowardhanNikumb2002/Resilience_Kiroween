import Link from "next/link";
import { NOT_FOUND_LABELS } from "@/content/ui-labels";
import { Button } from "@/components/ui/button";

// Shown for any address the app does not have, and for an invite link that cannot work (the invite
// page calls notFound()). It says nothing about why, so it does not show whether a code exists.
export default function NotFound() {
  return (
    <section className="flex flex-col gap-3 surface-tint rounded-2xl border border-primary/30 p-5 shadow-sm">
      <h1 className="text-xl font-bold text-primary">
        {NOT_FOUND_LABELS.heading}
      </h1>
      <p>{NOT_FOUND_LABELS.body}</p>
      <Button asChild className="self-start">
        <Link href="/sign-in">{NOT_FOUND_LABELS.signIn}</Link>
      </Button>
    </section>
  );
}
