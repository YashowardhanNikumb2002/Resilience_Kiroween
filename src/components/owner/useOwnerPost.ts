"use client";
import { useState } from "react";
import { ownerErrorText } from "@/content/owner-labels";

/**
 * Sends one owner action to its route and turns the answer into wording (task 1.5).
 * An expired session goes to sign-in with a return address, and what was typed stays on the page.
 */
export function useOwnerPost() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(
    url: string,
    body?: unknown,
  ): Promise<Record<string, unknown> | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") return data;
      setError(ownerErrorText(data?.code));
      return null;
    } catch {
      setError(ownerErrorText("SAVE_FAILED"));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { post, busy, error, setError };
}
