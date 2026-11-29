"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { INTAKE_LABELS as L } from "@/content/intake-labels";
import { ownerErrorText } from "@/content/owner-labels";
import { HOME_PATH } from "@/lib/home";
type Result = {
  fieldsNew: number;
  fieldsUpdated: number;
  fieldsKept: number;
  routineTasks: number;
  preferredNameKept: boolean;
  /** Details the owner's own save confirmed in the same request (owner only, otherwise 0). */
  confirmed: number;
  draftsLeft: number | null;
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
        const sent = data as unknown as Result;
        // The owner's answers went straight into the profile and there is nothing else to read
        // (no skipped answer, no draft routine to turn on): go to Today.
        if (
          isOwner &&
          sent.confirmed > 0 &&
          sent.draftsLeft === 0 &&
          sent.fieldsKept === 0 &&
          !sent.preferredNameKept &&
          sent.routineTasks === 0
        ) {
          router.push(HOME_PATH);
          return;
        }
        setResult(sent);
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
      <p>{isOwner ? L.ownerSubmitHelp : L.submitHelp}</p>
      {result ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="font-semibold">
            {result.confirmed > 0 ? L.savedTitle : L.sentTitle}
          </p>
          <p>
            {result.confirmed > 0
              ? L.savedDetails(result.confirmed)
              : L.sentDetails(
                  result.fieldsNew + result.fieldsUpdated,
                  result.routineTasks,
                )}
          </p>
          {result.confirmed > 0 && result.routineTasks > 0 ? (
            <p>{L.routineStillDraft}</p>
          ) : null}
          {result.fieldsKept > 0 ? <p>{L.keptConfirmed}</p> : null}
          {result.preferredNameKept ? <p>{L.keptName}</p> : null}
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
          {result.confirmed > 0 ? (
            <Link
              href={HOME_PATH}
              className="font-semibold text-primary underline"
            >
              {L.goToToday}
            </Link>
          ) : null}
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
        {busy
          ? isOwner
            ? L.ownerSubmitting
            : L.submitting
          : isOwner
            ? L.ownerSubmit
            : L.submit}
      </Button>
    </section>
  );
}
