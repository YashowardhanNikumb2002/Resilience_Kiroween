import "server-only";
import { HOME_PATH } from "../lib/home";

/**
 * Who may open which path (task 1.4, R1.1, E-9). Pure, so it can be tested without a server.
 * The proxy (src/proxy.ts) calls it on every request after verifying the session.
 *
 * - The root (/) sends signed-out people to /sign-in and signed-in people to the home screen
 *   (or onboarding).
 * - Public paths are open to everyone, signed in or not. The exception is the sign-in and sign-up pages:
 *   someone who is already signed in is sent on to the home screen (or onboarding).
 * - Signed out: pages go to /sign-in with a `returnTo`, and API calls get 401.
 * - Signed in but orientation not finished: only onboarding, sign-out and the safety
 *   information. Pages go to /onboarding, API calls get 403.
 *
 * This guards the screens only. The database rules never depend on it, or on onboarding.
 */
export type GuardInput = { signedIn: boolean; onboardingComplete: boolean };
export type GuardResult =
  | { action: "next" }
  | { action: "redirect"; to: string }
  | { action: "deny"; status: 401 | 403 };

const PUBLIC = [
  /^\/sign-up(\/|$)/,
  /^\/sign-in(\/|$)/,
  /^\/invite(\/|$)/,
  /^\/safety(\/|$)/,
  /^\/api\/health$/,
  /^\/api\/report-error$/,
  /^\/api\/auth(\/|$)/,
];
const BEFORE_ONBOARDING = [
  /^\/onboarding(\/|$)/,
  // The save route behind the onboarding pages. Without it nobody could finish onboarding
  // (found in the end-to-end run, 2026-11-26).
  /^\/api\/onboarding(\/|$)/,
  /^\/sign-out(\/|$)/,
  /^\/safety(\/|$)/,
];

const matches = (path: string, list: RegExp[]) =>
  list.some((re) => re.test(path));

/** Only same-site paths are allowed as a return address, so the redirect cannot leave the app. */
export function safeReturnTo(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return HOME_PATH;
  return value;
}

export function decideAccess(path: string, who: GuardInput): GuardResult {
  // A person with a valid session who opens the sign-in or sign-up page goes straight on: to the home
  // screen, or to onboarding if it is not finished. The proxy only sets `signedIn` after
  // getClaims() has checked the token, so an expired token shows the sign-in page as usual.
  if (who.signedIn && /^\/sign-(in|up)(\/|$)/.test(path)) {
    return {
      action: "redirect",
      to: who.onboardingComplete ? HOME_PATH : "/onboarding",
    };
  }
  // The root has no screen of its own (2026-12-04): signed out goes to sign-in, signed in goes on
  // to the home screen, or to onboarding if it is not finished.
  if (path === "/") {
    if (!who.signedIn) return { action: "redirect", to: "/sign-in" };
    return {
      action: "redirect",
      to: who.onboardingComplete ? HOME_PATH : "/onboarding",
    };
  }
  if (matches(path, PUBLIC)) return { action: "next" };
  const isApi = path.startsWith("/api/");
  if (!who.signedIn) {
    return isApi
      ? { action: "deny", status: 401 }
      : {
          action: "redirect",
          to: `/sign-in?returnTo=${encodeURIComponent(safeReturnTo(path))}`,
        };
  }
  if (!who.onboardingComplete && !matches(path, BEFORE_ONBOARDING)) {
    return isApi
      ? { action: "deny", status: 403 }
      : { action: "redirect", to: "/onboarding" };
  }
  return { action: "next" };
}
