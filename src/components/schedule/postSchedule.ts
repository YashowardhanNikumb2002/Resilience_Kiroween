"use client";
/** POST to a schedule route; returns ok with the body, or the error code (task 3.11). */
export async function postSchedule(
  url: string,
  body: unknown,
): Promise<
  { ok: true; data: Record<string, unknown> } | { ok: false; code: string }
> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (res.ok && data?.status === "ok") return { ok: true, data };
    if (res.status === 401) return { ok: false, code: "SESSION_EXPIRED" };
    return { ok: false, code: (data?.code as string) ?? "SAVE_FAILED" };
  } catch {
    return { ok: false, code: "SAVE_FAILED" };
  }
}
