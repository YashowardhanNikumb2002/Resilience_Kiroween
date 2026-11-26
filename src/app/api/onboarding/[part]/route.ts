import { ONBOARDING_PARTS } from "@/content/ui-labels";
import { requireUser } from "@/server/auth";

// POST /api/onboarding/[part] (task 1.4, R1.6, R1.8). Marks one onboarding part done for the
// signed-in person. The database function keeps the first completion time. The part comes from
// the address and is checked against the fixed list before it reaches the database.
export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/onboarding/[part]">,
): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { part } = await ctx.params;
  const found = ONBOARDING_PARTS.find((p) => p.slug === part);
  if (!found) {
    return Response.json(
      { status: "error", code: "NOT_FOUND" },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  const { error } = await auth.supabase.rpc("complete_onboarding_part", {
    p_part: found.key,
  });
  if (error) {
    return Response.json(
      { status: "error", code: "SAVE_FAILED" },
      { status: 500, headers: { "cache-control": "no-store" } },
    );
  }
  const { data: done } = await auth.supabase.rpc("my_onboarding_complete");
  return Response.json(
    { status: "ok", onboardingComplete: done === true },
    { headers: { "cache-control": "no-store" } },
  );
}
