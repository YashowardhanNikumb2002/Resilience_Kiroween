import { DemoBanner } from "@/components/shell/DemoBanner";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { SIGN_OUT_LABELS } from "@/content/ui-labels";

// Reachable before onboarding is finished (route-guard). Signing out needs a button press, never a link visit.
export default function SignOutPage() {
  return (
    <>
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{SIGN_OUT_LABELS.heading}</h1>
        <p>{SIGN_OUT_LABELS.body}</p>
        <SignOutButton />
      </main>
    </>
  );
}
