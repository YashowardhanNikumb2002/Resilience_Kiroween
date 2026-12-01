"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { draftKey, readDraft, removeDraft, writeDraft } from "./taskDrafts";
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
  medicationConcernKind?: string | null;
  contextNote: string;
};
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
    medicationConcernKind: e?.medicationConcernKind ?? null,
    contextNote: e?.contextNote ?? "",
  };
}
// A medication type is recorded only for these statuses. For declined, postponed and not attempted
// it is sent as null, so an old verified type cannot stay on the entry (task 2.2 note).
const MED_TYPE_STATUSES = ["completed", "needs_follow_up"];
/**
 * The entry sheet (R4.3 to R4.15). The status comes first, then the support level only for
 * completed and needs follow-up. A draft is kept in this tab while the person types, so a
 * dropped connection or a closed sheet loses nothing (NFR-5). It is written only after a change,
 * keyed by the signed-in person, remembers the version it started from, and is dropped when the
 * entry has changed since. The same clientId is used for every retry of one entry (E-4). On an
 * error the answers stay (E-2).
 */
export function TaskEntrySheet({
  task,
  entry,
  circleId,
  date,
  contacts,
  userId,
  onClose,
  onSaved,
}: {
  task: PlanTask;
  entry: PlanEntry | undefined;
  userId: string;
  circleId: string;
  date: string;
  contacts: CareContact[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const key = draftKey(userId, circleId, task.id, date);
  const startVersion = entry?.version ?? null;
  // A draft counts only if the entry is still at the version the draft started from. If someone
  // saved in between, restoring it could overwrite their change.
  const [initial] = useState(() => {
    const d = readDraft<Form>(key);
    if (!d) return { draft: null, outdated: false };
    return d.baseVersion === startVersion
      ? { draft: d, outdated: false }
      : { draft: null, outdated: true };
  });
  const [clientId] = useState(
    () => entry?.clientId ?? initial.draft?.clientId ?? crypto.randomUUID(),
  );
  const [form, setForm] = useState<Form>(
    () => initial.draft?.form ?? fromEntry(entry),
  );
  const [version, setVersion] = useState<number | null>(startVersion);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(
    initial.outdated ? TASK_LABELS.draftOutdated : null,
  );
  const [signedOut, setSignedOut] = useState(false);
  // On a 409 the person's answers stay, and the saved version is shown next to them.
  const [saved, setSaved] = useState<Form | null>(null);
  // The draft is written only after the person changes something, never when the sheet opens.
  const changed = useRef(initial.draft !== null);
  useEffect(() => {
    if (!changed.current) return;
    writeDraft<Form>(key, { clientId, form, baseVersion: startVersion });
  }, [key, clientId, form, startVersion]);
  const status = form.status;
  const showSupport = status !== null && SUPPORT_STATUSES.includes(status);
  const showNotDone = status !== null && NOT_DONE_STATUSES.includes(status);
  const showMedType = status !== null && MED_TYPE_STATUSES.includes(status);
  const set = (patch: Partial<Form>) => {
    changed.current = true;
    setForm((f) => ({ ...f, ...patch }));
  };
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!status || busy) return;
    setBusy(true);
    setMessage(null);
    setSaved(null);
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
      medEntryType: task.isMedication && showMedType ? form.medEntryType : null,
      medicationConcern: task.isMedication ? form.medicationConcern : false,
      medicationConcernKind:
        task.isMedication && form.medicationConcern
          ? (form.medicationConcernKind ?? "unsure")
          : null,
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
        removeDraft(key);
        onSaved();
        onClose();
        return;
      }
      if (res.status === 401) setSignedOut(true);
      else if (res.status === 409 && data?.latest) {
        const l = data.latest as Record<string, unknown>;
        // Keep what the person typed. Show the saved version beside it and let them choose.
        setSaved({
          status: l.status as string,
          supportLevel: (l.support_level as string | null) ?? null,
          notDone: (l.not_done_choices as string[] | null) ?? [],
          medEntryType: (l.med_entry_type as string | null) ?? null,
          medicationConcern: l.medication_concern === true,
          medicationConcernKind:
            (l.medication_concern_kind as string | null) ?? null,
          contextNote: (l.context_note as string | null) ?? "",
        });
        setVersion(l.version as number);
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
        {task.details ? (
          <section
            aria-label={TASK_LABELS.extraDetails}
            className="rounded-2xl border-2 border-primary/30 p-3"
          >
            <p className="font-semibold">{TASK_LABELS.extraDetails}</p>
            <p className="whitespace-pre-wrap">{task.details}</p>
          </section>
        ) : null}
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
          {saved ? (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border-2 border-primary/40 bg-primary/10 p-4"
            >
              <p className="font-bold">{TASK_LABELS.conflictTitle}</p>
              <p>{TASK_LABELS.conflictBody}</p>
              <VersionSummary title={TASK_LABELS.conflictSaved} value={saved} />
              <VersionSummary title={TASK_LABELS.conflictMine} value={form} />
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    changed.current = true;
                    setForm(saved);
                    setSaved(null);
                  }}
                >
                  {TASK_LABELS.useSaved}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setSaved(null)}
                >
                  {TASK_LABELS.keepMine}
                </Button>
              </div>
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
              {showMedType ? (
                <MedicationEntryTypePicker
                  options={toOptions(LABELS.medicationEntryType)}
                  value={form.medEntryType}
                  onChange={(k) => set({ medEntryType: k })}
                />
              ) : null}
              <fieldset className="flex flex-col">
                <legend className="font-medium">
                  {TASK_LABELS.doseConcernTitle}
                </legend>
                {Object.entries(TASK_LABELS.doseConcern).map(([key, label]) => (
                  <label key={key} className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={
                        form.medicationConcern &&
                        (form.medicationConcernKind ?? "unsure") === key
                      }
                      onChange={(e) =>
                        set({
                          medicationConcern: e.target.checked,
                          medicationConcernKind: e.target.checked ? key : null,
                        })
                      }
                      className="size-5 shrink-0"
                    />
                    <span className="font-medium">{label}</span>
                  </label>
                ))}
              </fieldset>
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

/** One version of the entry, in words, for the "this entry changed" comparison. */
function VersionSummary({ title, value }: { title: string; value: Form }) {
  const statusWord = value.status
    ? (LABELS.taskStatus[value.status as keyof typeof LABELS.taskStatus] ??
      value.status)
    : TASK_LABELS.notRecorded;
  const support = value.supportLevel
    ? (LABELS.supportLevel[
        value.supportLevel as keyof typeof LABELS.supportLevel
      ] ?? value.supportLevel)
    : null;
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-surface p-3">
      <p className="font-bold">{title}</p>
      <p>
        {statusWord}
        {support ? `. ${support}` : ""}
      </p>
      <p className="[overflow-wrap:anywhere]">
        {value.contextNote.trim() === ""
          ? TASK_LABELS.conflictNoNote
          : value.contextNote}
      </p>
    </div>
  );
}
