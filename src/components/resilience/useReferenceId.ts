"use client";

import { useState } from "react";

/**
 * Reference ID for an error screen (E-8). Uses Next's `digest` when it exists, so the ID
 * matches the server log. Otherwise makes a short random ID. It never reads the error
 * message or stack.
 */
export function useReferenceId(error: unknown): string {
  const [id] = useState(() => {
    const digest =
      typeof error === "object" && error !== null && "digest" in error
        ? (error as { digest?: unknown }).digest
        : undefined;
    if (typeof digest === "string" && digest.length > 0) return digest;
    return crypto.randomUUID().slice(0, 8).toUpperCase();
  });
  return id;
}
