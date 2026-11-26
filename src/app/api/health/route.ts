import { checkHealth } from "@/server/health";

// GET /api/health (task 0.12). Called by the scheduled GitHub Action. Not cached: route handlers
// are dynamic by default in this Next.js version, and the header below stops any CDN caching.
export async function GET(): Promise<Response> {
  const result = await checkHealth();
  return Response.json(result, {
    status: result.status === "ok" ? 200 : 503,
    headers: { "cache-control": "no-store" },
  });
}
