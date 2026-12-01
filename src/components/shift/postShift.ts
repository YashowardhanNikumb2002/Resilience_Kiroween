"use client";
import { useRouter } from "next/navigation";
import { useCallback } from "react";
/**
 * Posts to a shift or handoff route (tasks 3.6 and 3.7). A signed-out answer sends the person to
 * sign-in and comes back here. Any other refusal comes back as the route's code, which the screen
 * turns into words with shiftErrorText(); a database message never reaches the screen.
 */
export type PostResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; code: string; data: Record<string, unknown> }
  | { ok: false; code: "SIGNED_OUT"; data: Record<string, unknown> };

async function postShift(
  url: string,
  body: Record<string, unknown> | undefined,
  toSignIn: (path: string) => void,
): Promise<PostResult> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = ((await res.json().catch(() => null)) ?? {}) as Record<
      string,
      unknown
    >;
    if (res.status === 401) {
      toSignIn(
        `/sign-in?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return { ok: false, code: "SIGNED_OUT", data };
    }
    if (res.ok && data.status === "ok") return { ok: true, data };
    return {
      ok: false,
      code: typeof data.code === "string" ? data.code : "SAVE_FAILED",
      data,
    };
  } catch {
    return { ok: false, code: "SAVE_FAILED", data: {} };
  }
}

/** postShift with the app router, so a signed-out answer goes to sign-in without a full reload. */
export function usePostShift() {
  const router = useRouter();
  return useCallback(
    (url: string, body?: Record<string, unknown>) =>
      postShift(url, body, (path) => router.push(path)),
    [router],
  );
}
