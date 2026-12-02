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
  /** Step 1 is sent after this save (from the submit route). */
  essentialsDone: boolean;
};
/**
 * Sends the saved sections for review (R15.2). The result says what was made, and says so when
 * a confirmed value or the existing preferred name was kept instead of the typed answer.
 */
export function IntakeSubmit({
  circleId,
  canSend,
  isOwner,
  reviewHref = null,
  setupDone = false,
  missing = [],
  flag = "",
  allDone = false,
  stepOneSent = false,
}: {
  circleId: string;
  canSend: boolean;
  isOwner: boolean;
  /** Set when nothing is left to send but drafts wait for the owner: show the way on instead. */
  reviewHref?: string | null;
  /** Everything is sent and nothing waits: show the way to Today instead of a dead button. */
  setupDone?: boolean;
  /** Titles of the step 1 sections the owner still has to fill in. The button waits for them. */
  missing?: string[];
  /** "?welcome=1" during setup, so the review's Back stays in the intake, not More. */
  flag?: string;
  /** Every section, step 2 too, is sent. Until then setup is not called "finished". */
  allDone?: boolean;
  /** Step 1 is sent. Until then Today sends the owner back to the intake, so no link leads there. */
  stepOneSent?: boolean;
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
          sent.routineTasks === 0 &&
          sent.essentialsDone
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
  // Today is open only once step 1 is sent (R15.7), so the links to it show only then (review on
  // #113, blocker 4). A save in this visit may have sent it.
  const todayOpen = stepOneSent || result?.essentialsDone === true;
  return (
    <section className="card-surface flex flex-col gap-3">
      {/* What saving does, only while there is something to save. */}
      {canSend || missing.length > 0 ? (
        <p>{isOwner ? L.ownerSubmitHelp : L.submitHelp}</p>
      ) : null}
      {result ? (
        <div role="status" className="flex flex-col gap-2">
          {/* The owner's save goes straight into the profile, so the owner never sees the
              caregiver's "Sent for review", even when the save added no profile detail. */}
          <p className="font-semibold">
            {result.confirmed > 0
              ? L.savedTitle
              : isOwner
                ? L.ownerSavedTitle
                : L.sentTitle}
          </p>
          {result.confirmed > 0 ? (
            <p>{L.savedDetails(result.confirmed)}</p>
          ) : isOwner ? null : (
            <p>
              {L.sentDetails(
                result.fieldsNew + result.fieldsUpdated,
                result.routineTasks,
              )}
            </p>
          )}
          {isOwner && result.routineTasks > 0 ? (
            <p>{L.routineStillDraft}</p>
          ) : null}
          {result.fieldsKept > 0 ? <p>{L.keptConfirmed}</p> : null}
          {result.preferredNameKept ? <p>{L.keptName}</p> : null}
          {/* Something left to review (the draft routine, or details a caregiver sent): the review
              is the next step, so it is the main button, and Today is a small "later" link. With
              nothing left, only Today (2026-11-29). */}
          {isOwner &&
          (result.routineTasks > 0 ||
            result.confirmed < result.fieldsNew + result.fieldsUpdated) ? (
            <>
              <Link
                href={`/more/intake/review${flag}`}
                className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
              >
                {L.reviewLink}
              </Link>
              {todayOpen ? (
                <Link
                  href={HOME_PATH}
                  className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
                >
                  {L.doThisLater}
                </Link>
              ) : null}
            </>
          ) : (
            <>
              {isOwner ? null : <p>{L.reviewNote}</p>}
              {result.confirmed > 0 && todayOpen ? (
                <Link
                  href={HOME_PATH}
                  className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
                >
                  {L.goToToday}
                </Link>
              ) : null}
            </>
          )}
        </div>
      ) : null}
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      {!canSend && setupDone && !reviewHref && !result ? (
        <>
          <p>{allDone ? L.setupDone : L.step1Done}</p>
          <Link
            href={HOME_PATH}
            className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
          >
            {L.goToToday}
          </Link>
        </>
      ) : !canSend && reviewHref && !result ? (
        <>
          <p>{L.draftsWaiting}</p>
          <Link
            href={reviewHref}
            className="btn-primary inline-flex min-h-11 items-center justify-center self-start px-5 font-semibold"
          >
            {L.reviewLink}
          </Link>
          {todayOpen ? (
            <Link
              href={HOME_PATH}
              className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
            >
              {L.doThisLater}
            </Link>
          ) : null}
        </>
      ) : (
        <>
          {missing.length > 0 ? (
            <p id="step1-missing">{L.fillStep1First(missing)}</p>
          ) : canSend ? null : (
            <p className="text-muted">{L.nothingToSend}</p>
          )}
          <Button
            type="button"
            onClick={send}
            disabled={busy || !canSend || missing.length > 0}
            aria-describedby={missing.length > 0 ? "step1-missing" : undefined}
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
        </>
      )}
    </section>
  );
}
