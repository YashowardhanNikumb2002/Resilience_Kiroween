"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SHIFT_LABELS, shiftErrorText } from "@/content/shift-labels";
import { usePostShift } from "./postShift";
import { SECONDARY_BUTTON, ShiftActionButton } from "./ShiftActionButton";
/**
 * Mark a carried-over item done, or close it without doing it with a short reason (task 3.7,
 * R5.10). Shown on every open to-do and medication check; close_carried_over_item() decides
 * whether this person may, and a refusal shows as plain words.
 */
// The item disappears once closed, so focus goes to the section heading (review on #81).
const FOCUS_AFTER = "carried-over-heading";
export function CloseItemControls({ itemId }: { itemId: string }) {
  const router = useRouter();
  const postShift = usePostShift();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/carried-over/${itemId}/close`;
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim() === "") {
      setError(shiftErrorText("REASON_REQUIRED"));
      return;
    }
    setBusy(true);
    setError(null);
    const result = await postShift(url, { how: "closed", reason });
    if (result.ok) {
      setOpen(false);
      document.getElementById(FOCUS_AFTER)?.focus();
      router.refresh();
    } else if (result.code !== "SIGNED_OUT")
      setError(shiftErrorText(result.code));
    setBusy(false);
  }
  if (!open)
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        <ShiftActionButton
          url={url}
          body={{ how: "completed" }}
          label={SHIFT_LABELS.markDone}
          focusId={FOCUS_AFTER}
          busyLabel={SHIFT_LABELS.closing}
          variant="secondary"
        />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 self-start rounded-2xl px-2 font-semibold text-primary underline"
        >
          {SHIFT_LABELS.closeWithReason}
        </button>
      </div>
    );
  const id = `close-reason-${itemId}`;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-2 flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {SHIFT_LABELS.closeReasonLabel}
      </label>
      <input
        id={id}
        value={reason}
        maxLength={300}
        onChange={(e) => setReason(e.target.value)}
        aria-invalid={error ? true : undefined}
        className="min-h-11 rounded-lg border border-border bg-surface px-3"
      />
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className={SECONDARY_BUTTON}
        >
          {busy ? SHIFT_LABELS.closing : SHIFT_LABELS.closeConfirm}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="min-h-11 rounded-2xl px-3 font-semibold text-primary underline"
        >
          {SHIFT_LABELS.cancel}
        </button>
      </div>
    </form>
  );
}
