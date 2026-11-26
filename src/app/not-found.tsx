import Link from "next/link";
import { NOT_FOUND_LABELS } from "@/content/ui-labels";

// Shown for any address the app does not have, and for an invite link that cannot work (the invite
// page calls notFound()). It says nothing about why, so it does not show whether a code exists.
export default function NotFound() {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
      <h1 className="text-xl font-semibold">{NOT_FOUND_LABELS.heading}</h1>
      <p>{NOT_FOUND_LABELS.body}</p>
      <Link
        href="/sign-in"
        className="inline-flex min-h-11 min-w-11 items-center self-start rounded-lg bg-primary px-4 font-medium text-onprimary"
      >
        {NOT_FOUND_LABELS.signIn}
      </Link>
    </section>
  );
}
