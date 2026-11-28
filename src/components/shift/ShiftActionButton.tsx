"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { shiftErrorText } from "@/content/shift-labels";
import { usePostShift } from "./postShift";
/**
 * One action on the shift screens (tasks 3.6 and 3.7): start the shift, mark the handoff read,
 * mark a carried-over item done, or decide a proposed profile note. Posts to its route, then
 * refreshes the page so the server reads fresh data. On a refusal it shows the route's code as
 * plain words, never a database message.
 */
export const SECONDARY_BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-2xl border-2 border-primary px-4 font-semibold text-primary disabled:opacity-70";
export function ShiftActionButton({
  url,
  label,
  busyLabel,
  body,
  variant = "primary",
  focusId,
}: {
  url: string;
  label: string;
  busyLabel: string;
  body?: Record<string, unknown>;
  variant?: "primary" | "secondary";
  /**
   * The element that takes focus after a success, because the refresh removes this button. Give
   * it tabIndex={-1} and role="status", so the new text is also read out (WCAG 2.4.3, 4.1.3).
   */
  focusId?: string;
}) {
  const router = useRouter();
  const postShift = usePostShift();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onClick() {
    setBusy(true);
    setError(null);
    const result = await postShift(url, body);
    if (result.ok) {
      if (focusId) document.getElementById(focusId)?.focus();
      router.refresh();
    } else if (result.code !== "SIGNED_OUT")
      setError(shiftErrorText(result.code));
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="rounded-2xl bg-urgentbg p-3 text-urgent">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-busy={busy}
        className={variant === "primary" ? "btn-primary" : SECONDARY_BUTTON}
      >
        {busy ? busyLabel : label}
      </button>
    </div>
  );
}
