"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RoutineTaskFields } from "@/components/routine/RoutineTaskFields";
import { Button } from "@/components/ui/button";
import { ownerErrorText } from "@/content/owner-labels";
import { PLAN_REQUEST_LABELS as L } from "@/content/plan-request-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import {
  taskProblem,
  type RoutineTaskInput,
  type TaskProblem,
} from "@/lib/routine-input";
/**
 * One waiting request, for the owner (proposed task 2.13). The owner can change the task, then
 * add it to the routine, or not add it. Each choice is one explicit press and is audited.
 */
export function PlanRequestReview({
  id,
  task,
  fromLine,
}: {
  id: string;
  task: RoutineTaskInput;
  fromLine: string;
}) {
  const router = useRouter();
  const [row, setRow] = useState<RoutineTaskInput>(task);
  const [problem, setProblem] = useState<TaskProblem | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function decide(decision: "approve" | "decline") {
    if (busy) return;
    if (decision === "approve") {
      const p = taskProblem(row) ?? undefined;
      setProblem(p);
      if (p) return setMessage(ROUTINE_LABELS.fixFirst);
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/plan-requests/${id}/decide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          decision,
          task: decision === "approve" ? row : undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        router.refresh();
        return;
      }
      setMessage(ownerErrorText(data?.code));
    } catch {
      setMessage(ownerErrorText("SAVE_FAILED"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-labelledby={`req-${id}-from`}
      className="card-surface flex flex-col gap-4"
    >
      <p id={`req-${id}-from`} className="font-semibold">
        {fromLine}
      </p>
      <RoutineTaskFields
        idPrefix={`req-${id}`}
        row={row}
        problem={problem}
        onChange={(patch) => setRow((r) => ({ ...r, ...patch }))}
      />
      <p className="text-muted">{L.joinsRoutine}</p>
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={busy}
          onClick={() => void decide("approve")}
        >
          {busy ? L.busy : L.approve}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void decide("decline")}
        >
          {L.decline}
        </Button>
      </div>
    </section>
  );
}
