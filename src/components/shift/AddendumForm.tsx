"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { HANDOFF_LABELS, shiftErrorText } from "@/content/shift-labels";
import { usePostShift } from "./postShift";
/**
 * Adds a visible note to a submitted handoff (task 3.7, R5.11). The handoff itself never changes.
 * The typed text stays in the box when saving fails.
 */
/** The database limit for one note. Longer text is never cut: the person shortens it. */
const MAX_NOTE = 2000;
export function AddendumForm({
  handoffId,
  initialText = "",
}: {
  handoffId: string;
  initialText?: string;
}) {
  const router = useRouter();
  const postShift = usePostShift();
  const [text, setText] = useState(initialText);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (text.trim() === "") {
      setError(shiftErrorText("TEXT_REQUIRED"));
      return;
    }
    if (text.trim().length > MAX_NOTE) {
      setError(HANDOFF_LABELS.addendumTooLong(text.trim().length, MAX_NOTE));
      return;
    }
    setBusy(true);
    setError(null);
    setDone(false);
    const result = await postShift(`/api/handoffs/${handoffId}/addenda`, {
      text,
    });
    if (result.ok) {
      setText("");
      setDone(true);
      router.refresh();
    } else if (result.code !== "SIGNED_OUT")
      setError(shiftErrorText(result.code));
    setBusy(false);
  }
  const id = `addendum-${handoffId}`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-2">
      <h2 className="text-xl font-bold text-primary">
        {HANDOFF_LABELS.addendumHeading}
      </h2>
      <label htmlFor={id} className="text-muted">
        {HANDOFF_LABELS.addendumHelp}
      </label>
      <textarea
        id={id}
        value={text}
        rows={4}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setText(e.target.value)}
        className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
      />
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      {done && <p role="status">{HANDOFF_LABELS.addendumSaved}</p>}
      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy ? HANDOFF_LABELS.saving : HANDOFF_LABELS.addendumButton}
      </button>
    </form>
  );
}
