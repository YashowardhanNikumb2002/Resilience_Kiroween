"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { shiftErrorText } from "@/content/shift-labels";

/**
 * One action on the shift start screen (task 3.6): start the shift, or mark the handoff read.
 * Posts to its route, then refreshes the page so the server reads fresh data. On a refusal it shows
 * the route's code as plain words, never a database message.
 */
export function ShiftActionButton({
  url,
  label,
  busyLabel,
  variant = "primary",
  focusId,
}: {
  url: string;
  label: string;
  busyLabel: string;
  variant?: "primary" | "secondary";
  /**
   * The element that takes focus after a success, because the refresh removes this button. Give
   * it tabIndex={-1} and role="status", so the new text is also read out (WCAG 2.4.3, 4.1.3).
   */
  focusId?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onClick() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { method: "POST" });
      const data = (await res.json().catch(() => null)) as {
        status?: string;
        code?: string;
      } | null;
      if (res.status === 401) {
        router.push(
          `/sign-in?returnTo=${encodeURIComponent(window.location.pathname)}`,
        );
        return;
      }
      if (res.ok && data?.status === "ok") {
        if (focusId) document.getElementById(focusId)?.focus();
        router.refresh();
        setBusy(false);
        return;
      }
      setError(shiftErrorText(data?.code));
    } catch {
      setError(shiftErrorText("SAVE_FAILED"));
    }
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
        className={
          variant === "primary"
            ? "btn-primary"
            : "inline-flex min-h-11 items-center justify-center rounded-2xl border-2 border-primary px-4 font-semibold text-primary disabled:opacity-70"
        }
      >
        {busy ? busyLabel : label}
      </button>
    </div>
  );
}
