import { SignOutButton } from "@/components/auth/SignOutButton";
import { SIGN_OUT_LABELS } from "@/content/ui-labels";

// Reachable before onboarding is finished (route-guard). Signing out needs a button press, never a link visit.
export default function SignOutPage() {
  return (
    <section className="card-surface flex flex-col gap-4">
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">
        {SIGN_OUT_LABELS.heading}
      </h1>
      <p>{SIGN_OUT_LABELS.body}</p>
      <SignOutButton />
    </section>
  );
}
