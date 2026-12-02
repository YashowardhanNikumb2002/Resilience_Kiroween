"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
// Screens where the reminder would only be in the way: the setup itself, onboarding, sign-in.
const HIDDEN = [
  /^\/more\/intake(\/|$)/,
  /^\/onboarding(\/|$)/,
  /^\/sign-/,
  /^\/invite(\/|$)/,
  /^\/safety(\/|$)/,
];
/** The reminder bar. It has no close button: it stays until step 1 is sent (R15.7). */
export function IntakeNagBanner() {
  const path = usePathname();
  if (HIDDEN.some((re) => re.test(path))) return null;
  return (
    <div
      role="status"
      className="card-surface mb-4 flex flex-col gap-2 border-2 border-primary/40"
    >
      <p className="flex items-start gap-2 font-semibold">
        <Icon name="info" className="mt-0.5 shrink-0" />
        {L.nagText}
      </p>
      <Link
        href="/more/intake"
        className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5"
      >
        {L.nagAction}
      </Link>
    </div>
  );
}
