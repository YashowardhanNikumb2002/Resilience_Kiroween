"use client";
import { useEffect, useRef, useState } from "react";
import { makeReference } from "./makeReference";

/**
 * Reference ID for an error screen (E-8). Uses Next's `digest` when it exists, because the
 * server already logged that one. An error thrown in the browser has no digest, so this makes
 * a reference and sends only that reference (and the page route) to `/api/report-error`, which
 * logs it. It never reads the error message or stack.
 */
export function useReferenceId(error: unknown): string {
  const [{ id, needsReport }] = useState(() => {
    const digest =
      typeof error === "object" && error !== null && "digest" in error
        ? (error as { digest?: unknown }).digest
        : undefined;
    if (typeof digest === "string" && digest.length > 0) {
      return { id: digest, needsReport: false };
    }
    return { id: makeReference(), needsReport: true };
  });
  const reported = useRef(false);

  useEffect(() => {
    if (!needsReport || reported.current) return;
    reported.current = true;
    // Best effort: a failed report must never break the error screen.
    fetch("/api/report-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        errorRef: id,
        route: window.location.pathname,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [id, needsReport]);

  return id;
}
