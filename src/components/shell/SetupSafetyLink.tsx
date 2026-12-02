import Link from "next/link";
import { SAFETY_LABELS } from "@/content/ui-labels";

/**
 * The way to the safety information from the setup screens (review on #113). The bottom
 * navigation is hidden on the intake and availability screens, and Today sends an owner with step
 * 1 open back to the intake, so this link keeps the safety page reachable whatever the setup
 * progress. Sign-out sits at the top, as on onboarding (SignedInHeader).
 */
export function SetupSafetyLink() {
  return (
    <p className="mt-6 border-t border-primary/20 pt-4">
      <Link
        href="/safety"
        className="inline-flex min-h-11 items-center font-semibold text-primary underline"
      >
        {SAFETY_LABELS.heading}
      </Link>
    </p>
  );
}
