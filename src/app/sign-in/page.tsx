import { SignInForm } from "@/components/auth/SignInForm";
import { BrandMark } from "@/components/shell/BrandMark";
import Link from "next/link";
import { AUTH_LABELS, OWNER_SIGNUP_LABELS } from "@/content/ui-labels";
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
  const signUpOpen = process.env.OWNER_SIGNUP_ENABLED === "true";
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
      {/* Owner sign-up (task 1.4b, OD-40) is off unless OWNER_SIGNUP_ENABLED is "true", the same
          switch as /sign-up, so the link never leads to a page that is not found. */}
      {signUpOpen ? (
        <p className="text-base text-muted">
          {OWNER_SIGNUP_LABELS.noAccount}{" "}
          <Link
            href="/sign-up"
            className="inline-flex min-h-11 items-center font-semibold text-primary underline"
          >
            {OWNER_SIGNUP_LABELS.startLink}
          </Link>
        </p>
      ) : null}
      <aside className="rounded-2xl border border-dashed border-primary bg-accentbg p-4">
        <p className="font-semibold">{AUTH_LABELS.invitedTitle}</p>
        <p>{AUTH_LABELS.invitedBody}</p>
      </aside>
    </div>
  );
}
