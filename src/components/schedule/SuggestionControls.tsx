"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  scheduleErrorText,
  SCHEDULE_LABELS as L,
} from "@/content/schedule-labels";
import { postSchedule } from "./postSchedule";
/**
 * "Suggest a change" (task 3.11, R19.6): a short note to the owner about this shift. It changes
 * nothing. The typed note stays if sending fails.
 */
export function SuggestChange({
  circleId,
  shiftId,
}: {
  circleId: string;
  shiftId: string;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (sent)
    return (
      <p role="status" className="card-surface font-semibold">
        {L.suggestSent}
      </p>
    );
  if (!open)
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary"
        >
          {L.suggestButton}
        </button>
        <p className="text-sm text-muted">{L.suggestHelp}</p>
      </div>
    );
  return (
    <form
      className="card-surface flex flex-col gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!text.trim()) return;
        if (text.trim().length > 500) {
          setError(L.suggestTooLong);
          return;
        }
        setBusy(true);
        setError(null);
        const r = await postSchedule("/api/schedule/requests", {
          circleId,
          shiftId,
          taskDefinitionId: null,
          text,
        });
        setBusy(false);
        if (r.ok) setSent(true);
        else setError(scheduleErrorText(r.code));
      }}
    >
      <label htmlFor="suggest-text" className="font-bold">
        {L.suggestLabel}
      </label>
      <p id="suggest-help" className="text-sm text-muted">
        {L.suggestHelp}
      </p>
      <textarea
        id="suggest-text"
        rows={3}
        maxLength={500}
        value={text}
        aria-describedby="suggest-help"
        onChange={(e) => setText(e.target.value)}
        className="min-h-20 w-full rounded-lg border border-border bg-surface p-3"
      />
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !text.trim()}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy ? L.saving : L.suggestSend}
      </button>
    </form>
  );
}
/** The owner marks a suggestion as handled (R19.6). */
export function CloseSuggestion({
  circleId,
  suggestionId,
}: {
  circleId: string;
  suggestionId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await postSchedule(
            `/api/schedule/requests/${suggestionId}/close`,
            { circleId },
          );
          setBusy(false);
          if (r.ok) router.refresh();
          else setError(scheduleErrorText(r.code));
        }}
        className="inline-flex min-h-11 items-center justify-center self-start rounded-2xl border-2 border-primary px-4 font-semibold text-primary disabled:opacity-70"
      >
        {busy ? L.saving : L.closeSuggestion}
      </button>
      {error && (
        <p role="alert" className="text-urgent">
          {error}
        </p>
      )}
    </div>
  );
}
