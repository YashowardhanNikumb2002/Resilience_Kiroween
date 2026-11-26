import { DemoBanner } from "@/components/shell/DemoBanner";
import { SignInForm } from "@/components/auth/SignInForm";
import { AUTH_LABELS } from "@/content/ui-labels";
import { safeReturnTo } from "@/server/route-guard";

// Public page (see PUBLIC in src/server/route-guard.ts). The proxy sends signed-out people here
// with ?returnTo=<page they wanted>. Only same-site paths are kept (safeReturnTo).
export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const params = await searchParams;
  const raw = Array.isArray(params.returnTo)
    ? params.returnTo[0]
    : params.returnTo;
  const returnTo = safeReturnTo(raw);
  const expired = params.expired === "1";
  return (
    <>
      <DemoBanner />
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 p-4">
        <h1 className="text-2xl font-semibold">{AUTH_LABELS.signInHeading}</h1>
        <p>{AUTH_LABELS.signInIntro}</p>
        <SignInForm returnTo={returnTo} sessionExpired={expired} />
        <p className="text-sm text-muted">{AUTH_LABELS.invitedNote}</p>
      </main>
    </>
  );
}
