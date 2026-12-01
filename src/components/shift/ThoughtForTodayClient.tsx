"use client";
import dynamic from "next/dynamic";

/**
 * The thought reads this device's storage, so it is drawn in the browser only. Loading it with
 * ssr: false keeps the server page and the first browser render the same (no mismatch).
 */
export const ThoughtForTodayClient = dynamic(
  () => import("./ThoughtForToday").then((m) => m.ThoughtForToday),
  { ssr: false },
);
