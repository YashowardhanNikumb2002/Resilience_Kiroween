"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { ownerErrorText } from "@/content/owner-labels";
type Result = {
  fieldsNew: number;
  fieldsUpdated: number;
  fieldsKept: number;
  routineTasks: number;
  preferredNameKept: boolean;
};
/**
 * Sends the saved sections for review (R15.2). The result says what was made, and says so when
 * a confirmed value or the existing preferred name was kept instead of the typed answer.
 */
export function IntakeSubmit({
  circleId,
  canSend,
  isOwner,
}: {
  circleId: string;
  canSend: boolean;
  isOwner: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  async function send() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/intake/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ circleId }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        setResult(data as unknown as Result);
        // Reload so the statuses and the section versions are the new ones.
        router.refresh();
      } else {
        setMessage(ownerErrorText(data?.code));
      }
    } catch {
      setMessage(ownerErrorText("SAVE_FAILED"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card-surface flex flex-col gap-3">
      <p>{L.submitHelp}</p>
      {result ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="font-semibold">{L.sentTitle}</p>
          <p>
            {L.sentDetails(
              result.fieldsNew + result.fieldsUpdated,
              result.routineTasks,
            )}
          </p>
          {result.fieldsKept > 0 ? <p>{L.keptConfirmed}</p> : null}
          {result.preferredNameKept ? <p>{L.keptName}</p> : null}
          <Link
            href="/more/availability"
            className="font-semibold text-primary underline"
          >
            {L.availabilityPromptAction}
          </Link>
          {isOwner ? (
            <Link
              href="/more/intake/review"
              className="font-semibold text-primary underline"
            >
              {L.reviewLink}
            </Link>
          ) : (
            <p>{L.reviewNote}</p>
          )}
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      {canSend ? null : <p className="text-muted">{L.nothingToSend}</p>}
      <Button
        type="button"
        onClick={send}
        disabled={busy || !canSend}
        className="btn-primary self-start"
      >
        {busy ? L.submitting : L.submit}
      </Button>
    </section>
  );
}
