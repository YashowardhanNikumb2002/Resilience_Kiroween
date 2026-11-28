"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LABELS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import type { CareContact, PlanEntry, PlanTask } from "@/server/today-plan";
import { MedicationUncertaintyNotice } from "./MedicationUncertaintyNotice";
import {
  MedicationEntryTypePicker,
  NotDoneChoices,
  StatusPicker,
  SupportLevelPicker,
} from "./pickers";
type Form = {
  status: string | null;
  supportLevel: string | null;
  notDone: string[];
  medEntryType: string | null;
  medicationConcern: boolean;
  contextNote: string;
};
type Draft = { clientId: string; form: Form };
const SUPPORT_STATUSES = ["completed", "needs_follow_up"];
const NOT_DONE_STATUSES = [
  "declined",
  "postponed",
  "not_attempted",
  "needs_follow_up",
];
const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([key, label]) => ({ key, label }));
const SUPPORT_OPTIONS = Object.entries(LABELS.supportLevel).map(
  ([key, label]) => ({
    key,
    label,
    help: LABELS.supportLevelHelp[key as keyof typeof LABELS.supportLevelHelp],
  }),
);
function fromEntry(e: PlanEntry | undefined): Form {
  return {
    status: e?.status ?? null,
    supportLevel: e?.supportLevel ?? null,
    notDone: e?.notDoneChoices ?? [],
    medEntryType: e?.medEntryType ?? null,
    medicationConcern: e?.medicationConcern ?? false,
    contextNote: e?.contextNote ?? "",
  };
}
function draftKey(circleId: string, taskId: string, date: string) {
  return `task-draft:${circleId}:${taskId}:${date}`;
}
function readDraft(key: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
/**
 * The entry sheet (R4.3 to R4.15). The status comes first, then the support level only for
 * completed and needs follow-up. A draft is kept on this device while the person types, so a
 * dropped connection or a closed sheet loses nothing (NFR-5). The same clientId is used for
 * every retry of one entry (E-4). On an error the answers stay (E-2).
 */
export function TaskEntrySheet({
  task,
  entry,
  circleId,
  date,
  contacts,
  onClose,
  onSaved,
}: {
  task: PlanTask;
  entry: PlanEntry | undefined;
  circleId: string;
  date: string;
  contacts: CareContact[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const key = draftKey(circleId, task.id, date);
  const [initial] = useState(() => readDraft(key));
  const [clientId] = useState(
    () => entry?.clientId ?? initial?.clientId ?? crypto.randomUUID(),
  );
  const [form, setForm] = useState<Form>(
    () => initial?.form ?? fromEntry(entry),
  );
  const [version, setVersion] = useState<number | null>(entry?.version ?? null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [conflict, setConflict] = useState(false);
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify({ clientId, form }));
    } catch {
      // Storage can be full or blocked. The sheet still works, only the draft is lost.
    }
  }, [key, clientId, form]);
  const status = form.status;
  const showSupport = status !== null && SUPPORT_STATUSES.includes(status);
  const showNotDone = status !== null && NOT_DONE_STATUSES.includes(status);
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status || busy) return;
    setBusy(true);
    setMessage(null);
    setConflict(false);
    // A field that does not apply to the status is sent as null. The route keeps every field
    // left out of an edit, so the old value would stay and the database would refuse it.
    const body = {
      circleId,
      clientId,
      taskDefinitionId: task.id,
      entryDate: date,
      status,
      supportLevel: showSupport ? form.supportLevel : null,
      notDoneChoices:
        showNotDone && form.notDone.length > 0 ? form.notDone : null,
      medEntryType: task.isMedication ? form.medEntryType : null,
      medicationConcern: task.isMedication ? form.medicationConcern : false,
      contextNote: form.contextNote.trim() === "" ? null : form.contextNote,
      expectedVersion: version,
    };
    try {
      const res = await fetch("/api/tasks/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        window.localStorage.removeItem(key);
        onSaved();
        onClose();
        return;
      }
      if (res.status === 401) setSignedOut(true);
      else if (res.status === 409 && data?.latest) {
        const l = data.latest as Record<string, unknown>;
        setForm({
          status: l.status as string,
          supportLevel: (l.support_level as string | null) ?? null,
          notDone: (l.not_done_choices as string[] | null) ?? [],
          medEntryType: (l.med_entry_type as string | null) ?? null,
          medicationConcern: l.medication_concern === true,
          contextNote: (l.context_note as string | null) ?? "",
        });
        setVersion(l.version as number);
        setConflict(true);
      } else if (data?.reason === "cannot_verify_medication")
        setMessage(TASK_LABELS.cannotVerify);
      else if (data?.reason === "verified_needs_completed")
        setMessage(TASK_LABELS.verifiedNeedsCompleted);
      else if (res.status === 404) setMessage(TASK_LABELS.notFound);
      else setMessage(TASK_LABELS.saveError);
    } catch {
      setMessage(TASK_LABELS.saveError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">{task.name}</DialogTitle>
          <DialogDescription>{TASK_LABELS.draftKept}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {conflict ? (
            <div
              role="alert"
              className="rounded-2xl border-2 border-primary/40 bg-primary/10 p-4"
            >
              <p className="font-bold">{TASK_LABELS.conflictTitle}</p>
              <p>{TASK_LABELS.conflictBody}</p>
            </div>
          ) : null}
          <StatusPicker
            options={toOptions(LABELS.taskStatus)}
            value={status}
            onChange={(k) => set({ status: k })}
          />
          {showSupport ? (
            <SupportLevelPicker
              options={SUPPORT_OPTIONS}
              value={form.supportLevel}
              onChange={(k) => set({ supportLevel: k })}
            />
          ) : null}
          {showNotDone ? (
            <NotDoneChoices
              options={toOptions(LABELS.notDoneChoice)}
              value={form.notDone}
              onChange={(next) => set({ notDone: next })}
            />
          ) : null}
          {task.isMedication ? (
            <>
              <MedicationEntryTypePicker
                options={toOptions(LABELS.medicationEntryType)}
                value={form.medEntryType}
                onChange={(k) => set({ medEntryType: k })}
              />
              <label className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={form.medicationConcern}
                  onChange={(e) => set({ medicationConcern: e.target.checked })}
                  className="size-5 shrink-0"
                />
                <span className="font-medium">{TASK_LABELS.medConcern}</span>
              </label>
              {form.medicationConcern ? (
                <MedicationUncertaintyNotice contacts={contacts} />
              ) : null}
            </>
          ) : null}
          <div className="flex flex-col gap-1">
            <label htmlFor="task-note" className="font-bold">
              {TASK_LABELS.sheetNote}
            </label>
            <textarea
              id="task-note"
              value={form.contextNote}
              maxLength={2000}
              rows={3}
              onChange={(e) => set({ contextNote: e.target.value })}
              className="surface-tint rounded-xl border-2 border-primary/30 p-3"
            />
          </div>
          {message ? (
            <p role="alert" className="font-semibold text-urgent">
              {message}
            </p>
          ) : null}
          {signedOut ? (
            <p role="alert" className="font-semibold">
              {TASK_LABELS.sessionExpired}{" "}
              <Link href="/sign-in" className="underline">
                Sign in
              </Link>
            </p>
          ) : null}
          <Button
            type="submit"
            disabled={!status || busy}
            className="btn-primary"
          >
            {busy ? TASK_LABELS.saving : TASK_LABELS.save}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
