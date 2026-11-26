import type { Metadata } from "next";
import Link from "next/link";
import { DemoBanner } from "@/components/shell/DemoBanner";
import { OwnerSignUpForm } from "@/components/auth/OwnerSignUpForm";
import { OWNER_SIGNUP_LABELS } from "@/content/ui-labels";

export const metadata: Metadata = {
  title: "Start a care circle",
  robots: { index: false, follow: false },
};

// Task 1.4b (OD-40, P1, proposed). Deliberately NOT in PUBLIC in src/server/route-guard.ts and not
// linked from anywhere: signed-out visitors are sent to /sign-in. Add it to PUBLIC only when
// create_circle() exists and Nishita has confirmed OD-40.
export default function OwnerSignUpPage() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">
          {OWNER_SIGNUP_LABELS.heading}
        </h1>
        <p>{OWNER_SIGNUP_LABELS.intro}</p>
        <p className="rounded-lg bg-accentbg p-3 text-accent">
          {OWNER_SIGNUP_LABELS.fictionalNotice}
        </p>
        <OwnerSignUpForm />
        <p className="text-sm text-muted">
          {OWNER_SIGNUP_LABELS.haveAccount}{" "}
          <Link href="/sign-in" className="underline">
            {OWNER_SIGNUP_LABELS.signInLink}
          </Link>
        </p>
      </main>
    </>
  );
}
