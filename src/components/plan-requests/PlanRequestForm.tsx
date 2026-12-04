"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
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
const blank = (): RoutineTaskInput => ({
  id: null,
  name: "",
  timeGroup: "morning",
  shiftLabel: null,
  dueTime: null,
  isMedicationRelated: false,
  category: "other",
});
/**
 * One task to ask the owner for (proposed task 2.13). Same fields and rules as the routine
 * editor. Nothing changes in the routine until the owner decides. What was typed stays on the
 * screen when sending fails (E-2).
 */
export function PlanRequestForm({ circleId }: { circleId: string }) {
  const router = useRouter();
  const [row, setRow] = useState<RoutineTaskInput>(blank);
  const [problem, setProblem] = useState<TaskProblem | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const p = taskProblem(row) ?? undefined;
    setProblem(p);
    setSent(false);
    if (p) return setMessage(ROUTINE_LABELS.fixFirst);
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/plan-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ circleId, task: row }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        setRow(blank());
        setSent(true);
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
    <form
      onSubmit={onSubmit}
      noValidate
      className="card-surface flex flex-col gap-4"
    >
      <RoutineTaskFields
        idPrefix="request"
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
      {sent ? (
        <p role="status" className="font-semibold">
          {L.sent}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="self-start">
        {busy ? L.sending : L.send}
      </Button>
    </form>
  );
}
