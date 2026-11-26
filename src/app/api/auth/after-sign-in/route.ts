import { serverClient } from "@/server/supabase";

// POST /api/auth/after-sign-in (task 1.4). The sign-in screen calls this after a successful
// sign-in to learn where to send the person next. The sign-in itself is recorded in the audit log
// by the database (auth.sessions trigger, task 1.2); if the hosted project refuses that trigger,
// the entry is written from here instead (fallback noted in tasks.md, 1.2).
export async function POST(): Promise<Response> {
  const supabase = await serverClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) {
    return Response.json(
      { status: "error", code: "SESSION_EXPIRED" },
      { status: 401 },
    );
  }
  const { data: done } = await supabase.rpc("my_onboarding_complete");
  const onboardingComplete = done === true;
  return Response.json(
    {
      status: "ok",
      onboardingComplete,
      next: onboardingComplete ? "/" : "/onboarding",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
