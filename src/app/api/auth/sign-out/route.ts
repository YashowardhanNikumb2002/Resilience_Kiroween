import { serverClient } from "@/server/supabase";

// POST /api/auth/sign-out (task 1.4). Ends the session and clears the cookies. Works even when the
// session has already ended. POST only, so a link or a prefetch can never sign someone out.
export async function POST(): Promise<Response> {
  try {
    const supabase = await serverClient();
    await supabase.auth.signOut();
  } catch {
    return Response.json(
      { status: "error", code: "AUTH_UNAVAILABLE" },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  return Response.json(
    { status: "ok" },
    { headers: { "cache-control": "no-store" } },
  );
}
