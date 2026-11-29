import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OwnerSignUpForm } from "@/components/auth/OwnerSignUpForm";
import { OWNER_SIGNUP_LABELS } from "@/content/ui-labels";

export const metadata: Metadata = {
  title: "Start a care circle",
  robots: { index: false, follow: false },
};

// Task 1.4b (OD-40, P1, proposed). Public (see PUBLIC in src/server/route-guard.ts). Nothing links here
// yet: Nishita has not confirmed OD-40. The page is off (not found) unless OWNER_SIGNUP_ENABLED is
// "true". The database has its own switch, owner_signup_settings(), so both must be turned on.
// Read at request time, so the switch works without a rebuild.
export const dynamic = "force-dynamic";
export default function OwnerSignUpPage() {
  if (process.env.OWNER_SIGNUP_ENABLED !== "true") notFound();
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-2xl border border-accent/30 bg-accentbg p-4 text-accent shadow-sm">
        {OWNER_SIGNUP_LABELS.fictionalNotice}
      </p>
      <section className="card-surface flex flex-col gap-4">
        <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
          {OWNER_SIGNUP_LABELS.heading}
        </h1>
        <p>{OWNER_SIGNUP_LABELS.intro}</p>
        <OwnerSignUpForm />
      </section>
      <p className="text-base text-muted">
        {OWNER_SIGNUP_LABELS.haveAccount}{" "}
        <Link href="/sign-in" className="underline">
          {OWNER_SIGNUP_LABELS.signInLink}
        </Link>
      </p>
    </div>
  );
}
