import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/server/route-guard";

/**
 * Next.js 16 proxy (formerly middleware), task 1.4.
 * 1. Refreshes the Supabase session and verifies it with getClaims(), never getSession(),
 *    which does not check the token (Supabase docs, "Setting up Server-Side Auth for Next.js").
 * 2. Applies the screen guard in src/server/route-guard.ts.
 * Runs on Node.js (the default for proxy in Next.js 16). Database rules do not depend on it.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let signedIn = false;
  let onboardingComplete = false;
  if (url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list)
            response.cookies.set(name, value, options);
          for (const [h, v] of Object.entries(headers ?? {}))
            response.headers.set(h, v);
        },
      },
    });
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
    if (signedIn) {
      const { data: done } = await supabase.rpc("my_onboarding_complete");
      onboardingComplete = done === true;
    }
  }

  const result = decideAccess(request.nextUrl.pathname, {
    signedIn,
    onboardingComplete,
  });
  if (result.action === "next") return response;

  // Any other response must carry the refreshed cookies and cache headers (Supabase docs).
  const other =
    result.action === "redirect"
      ? NextResponse.redirect(new URL(result.to, request.url))
      : NextResponse.json(
          {
            status: "error",
            code:
              result.status === 401 ? "SESSION_EXPIRED" : "ONBOARDING_REQUIRED",
          },
          { status: result.status },
        );
  for (const c of response.cookies.getAll()) other.cookies.set(c);
  for (const h of ["cache-control", "expires", "pragma"]) {
    const v = response.headers.get(h);
    if (v) other.headers.set(h, v);
  }
  return other;
}

export const config = {
  // Everything except Next.js build files and images.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
