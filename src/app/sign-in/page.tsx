import { SignInForm } from "@/components/auth/SignInForm";
import { BrandMark } from "@/components/shell/BrandMark";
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
    <div className="flex flex-col gap-6 pt-1">
      <div className="flex flex-col items-center gap-3 text-center">
        <BrandMark />
        <p className="max-w-xs text-muted">{AUTH_LABELS.signInTagline}</p>
      </div>
      <section
        aria-labelledby="signin-heading"
        className="card-surface flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <h1
            id="signin-heading"
            className="text-[1.75rem] leading-tight font-bold"
          >
            {AUTH_LABELS.signInHeading}
          </h1>
          <p className="text-muted">{AUTH_LABELS.signInIntro}</p>
        </div>
        <SignInForm returnTo={returnTo} sessionExpired={expired} />
      </section>
      <aside className="rounded-2xl border border-dashed border-primary bg-accentbg p-4">
        <p className="font-semibold">{AUTH_LABELS.invitedTitle}</p>
        <p>{AUTH_LABELS.invitedBody}</p>
      </aside>
    </div>
  );
}
