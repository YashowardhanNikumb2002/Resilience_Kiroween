"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RoleSelect } from "@/components/owner/RoleSelect";
import {
  DraftSaveIndicator,
  type DraftSaveStatus,
} from "@/components/resilience/DraftSaveIndicator";
import {
  readDraft,
  removeDraft,
  writeDraft,
} from "@/components/resilience/draftStore";
import { HANDOFF_LABELS, shiftErrorText } from "@/content/shift-labels";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { AddendumForm } from "./AddendumForm";
import type { DraftRef, HandoffValues, Person } from "./handoffTypes";
import { usePostShift } from "./postShift";
import { SECONDARY_BUTTON } from "./ShiftActionButton";

/**
 * The end-of-shift handoff form (task 3.7, R5.4 to R5.6, R5.13, E-4, E-5).
 *
 * - Pre-filled from the shift's records by the server; every field can be changed.
 * - Every change goes to the local draft store at once, and to the server after a short pause.
 *   A save that fails is retried with growing waits; a completed save removes the local copy.
 *   A reload restores unsaved text from this device and keeps saving.
 * - One client id per draft, so a retried first save never makes a second draft.
 * - Submit saves first, then asks the database to submit. An empty "What did not go as planned"
 *   or "Priorities" needs "Nothing to report?" ticked. Notes still to finish never block submit.
 * - If another handoff for this shift was submitted first, the typed text can go into it as an
 *   addendum instead (review on #54).
 */
type TextKey = Exclude<
  keyof HandoffValues,
  | "coverageCaregiverId"
  | "coverageDate"
  | "coverageStart"
  | "coverageEnd"
  | "nextCaregiverId"
>;
const SECTIONS: [TextKey, keyof typeof HANDOFF_LABELS.sections][] = [
  ["completedCare", "completed_care"],
  ["exceptions", "exceptions"],
  ["observationHighlights", "observation_highlights"],
  ["incidentsResponse", "incidents_response"],
  ["nextShiftPriorities", "next_shift_priorities"],
];
const SAVE_PAUSE_MS = 1500;
const RETRY_MS = [2000, 4000, 8000, 15000, 30000];
/** `userId` is stored with the text, so a copy that belongs to someone else is never restored. */
type LocalDraft = { userId?: string; clientId: string; values: HandoffValues };

/** The typed text as one addendum, for when another handoff was submitted first. */
function asAddendum(v: HandoffValues): string {
  return SECTIONS.map(([key, section]) =>
    v[key].trim()
      ? `${HANDOFF_LABELS.sections[section].label}:\n${v[key].trim()}`
      : "",
  )
    .filter(Boolean)
    .join("\n\n");
}

export function HandoffForm({
  shiftId,
  initialDraft,
  initialValues,
  people,
  toFinish,
  helperSections,
  medicationInExceptions,
  userId,
}: {
  shiftId: string;
  initialDraft: DraftRef | null;
  initialValues: HandoffValues;
  people: Person[];
  toFinish: number;
  helperSections: string[];
  medicationInExceptions: boolean;
  userId: string;
}) {
  const router = useRouter();
  const postShift = usePostShift();
  // The device copy is keyed by person and shift, so two people on one phone never share it.
  const storeKey = `handoff:${userId}:${shiftId}`;
  const [values, setValues] = useState(initialValues);
  // No indicator until there is a draft or a change: nothing has been saved yet, and nothing is lost.
  const [status, setStatus] = useState<DraftSaveStatus | null>(
    initialDraft ? "saved" : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflictState] = useState(false);
  const [confirmExceptions, setConfirmExceptions] = useState(false);
  const [confirmPriorities, setConfirmPriorities] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [otherHandoff, setOtherHandoff] = useState<string | null | undefined>(
    undefined,
  );
  // The latest values and draft, read by saves that started earlier.
  const valuesRef = useRef(values);
  const draftRef = useRef<DraftRef | null>(initialDraft);
  const clientIdRef = useRef(initialDraft?.clientId ?? "");
  const savingRef = useRef<Promise<boolean> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryRef = useRef(0);
  const dirtyRef = useRef(false);
  const conflictRef = useRef(false);
  const setConflict = (on: boolean) => {
    conflictRef.current = on;
    setConflictState(on);
  };

  const clientId = useCallback(() => {
    if (!clientIdRef.current) clientIdRef.current = crypto.randomUUID();
    return clientIdRef.current;
  }, []);

  /** Saves the latest values once; true when the server has them. */
  const saveOnce = useCallback(
    async (keepMine = false): Promise<boolean> => {
      const sent = valuesRef.current;
      setStatus("saving");
      const result = await postShift("/api/handoffs/draft", {
        shiftId,
        clientId: clientId(),
        // With no version the route writes over whatever is saved ("Keep mine", E-5).
        expectedVersion: keepMine ? null : (draftRef.current?.version ?? null),
        values: sent,
      });
      if (result.ok) {
        draftRef.current = {
          id: result.data.id as string,
          clientId: clientId(),
          version: result.data.version as number,
        };
        retryRef.current = 0;
        setConflict(false);
        setError(null);
        if (valuesRef.current === sent) {
          dirtyRef.current = false;
          setStatus("saved");
          await removeDraft(storeKey);
        }
        return true;
      }
      setStatus("not_saved");
      if (result.code === "SIGNED_OUT") return false;
      if (result.code === "VERSION_CONFLICT") setConflict(true);
      setError(shiftErrorText(result.code));
      return false;
    },
    [clientId, postShift, shiftId, storeKey],
  );

  /** Waits for a save in flight, then saves if anything changed since. */
  const flush = useCallback(
    async (keepMine = false): Promise<boolean> => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = null;
      if (savingRef.current) await savingRef.current;
      if (!dirtyRef.current && draftRef.current && !keepMine) return true;
      const run = saveOnce(keepMine);
      savingRef.current = run;
      const ok = await run;
      savingRef.current = null;
      return ok;
    },
    [saveOnce],
  );

  const schedule = useCallback(
    (delay: number) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const tick = async () => {
        timerRef.current = null;
        const ok = await flush();
        // A failed save (not a conflict or a refusal the person must fix) is tried again.
        if (!ok && dirtyRef.current && !conflictRef.current) {
          const wait =
            RETRY_MS[Math.min(retryRef.current, RETRY_MS.length - 1)];
          retryRef.current += 1;
          timerRef.current = setTimeout(tick, wait);
        }
      };
      timerRef.current = setTimeout(tick, delay);
    },
    [flush],
  );

  // Unsaved text from this device wins over what the page loaded, and saving continues (E-4).
  useEffect(() => {
    let cancelled = false;
    void readDraft<LocalDraft>(storeKey).then((local) => {
      if (cancelled || !local || local.userId !== userId) return;
      if (!draftRef.current || draftRef.current.clientId === local.clientId) {
        clientIdRef.current = local.clientId;
        valuesRef.current = local.values;
        dirtyRef.current = true;
        setValues(local.values);
        setStatus("not_saved");
        schedule(0);
      }
    });
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [schedule, storeKey, userId]);

  function change<K extends keyof HandoffValues>(key: K, value: string) {
    const next = { ...valuesRef.current, [key]: value };
    valuesRef.current = next;
    dirtyRef.current = true;
    setValues(next);
    setStatus("not_saved");
    void writeDraft(storeKey, { userId, clientId: clientId(), values: next });
    if (!conflictRef.current) schedule(SAVE_PAUSE_MS);
  }

  async function onSubmit() {
    setError(null);
    const v = valuesRef.current;
    if (!v.exceptions.trim() && !confirmExceptions) {
      setError(shiftErrorText("CONFIRM_NOTHING_IN_EXCEPTIONS"));
      return;
    }
    if (!v.nextShiftPriorities.trim() && !confirmPriorities) {
      setError(shiftErrorText("CONFIRM_NOTHING_IN_PRIORITIES"));
      return;
    }
    setSubmitting(true);
    const saved = await flush();
    if (!saved || !draftRef.current) {
      setSubmitting(false);
      return;
    }
    const result = await postShift(
      `/api/handoffs/${draftRef.current.id}/submit`,
      {
        version: draftRef.current.version,
        confirmNothingInExceptions: confirmExceptions,
        confirmNothingInPriorities: confirmPriorities,
      },
    );
    if (result.ok) {
      await removeDraft(storeKey);
      router.refresh();
      return;
    }
    setSubmitting(false);
    if (result.code === "SIGNED_OUT") return;
    if (result.code === "SHIFT_HANDOFF_SUBMITTED") {
      const id = (result.data.submittedHandoffId as string | null) ?? null;
      setOtherHandoff(id);
      // No id: this person cannot read the other handoff, so they cannot add a note to it
      // either. Say what to do instead of offering a form that would be refused.
      if (id === null) return;
    }
    setError(shiftErrorText(result.code));
  }

  const nameOf = (id: string) => people.find((p) => p.id === id)?.name;
  const visible = helperSections
    .map((s) => HANDOFF_LABELS.helperSectionNames[s] ?? null)
    .filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {status && <DraftSaveIndicator status={status} />}
      </div>

      <fieldset className="card-surface flex flex-col gap-3">
        <legend className="text-xl font-bold text-primary">
          {HANDOFF_LABELS.coverage}
        </legend>
        <label htmlFor="coverage-who" className="font-medium">
          {HANDOFF_LABELS.coverageWho}
        </label>
        <RoleSelect
          id="coverage-who"
          value={values.coverageCaregiverId}
          onChange={(e) => change("coverageCaregiverId", e.target.value)}
        >
          {!nameOf(values.coverageCaregiverId) && <option value="" />}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </RoleSelect>
        <label htmlFor="coverage-date" className="font-medium">
          {HANDOFF_LABELS.coverageDate}
        </label>
        <input
          id="coverage-date"
          type="date"
          value={values.coverageDate}
          onChange={(e) => change("coverageDate", e.target.value)}
          className="min-h-11 rounded-lg border border-border bg-surface px-3"
        />
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="coverage-start" className="font-medium">
              {HANDOFF_LABELS.coverageStart}
            </label>
            <input
              id="coverage-start"
              type="time"
              value={values.coverageStart}
              onChange={(e) => change("coverageStart", e.target.value)}
              className="min-h-11 min-w-0 rounded-lg border border-border bg-surface px-3"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="coverage-end" className="font-medium">
              {HANDOFF_LABELS.coverageEnd}
            </label>
            <input
              id="coverage-end"
              type="time"
              value={values.coverageEnd}
              onChange={(e) => change("coverageEnd", e.target.value)}
              className="min-h-11 min-w-0 rounded-lg border border-border bg-surface px-3"
            />
          </div>
        </div>
        <label htmlFor="coverage-next" className="font-medium">
          {HANDOFF_LABELS.nextPerson}
        </label>
        <RoleSelect
          id="coverage-next"
          value={values.nextCaregiverId}
          onChange={(e) => change("nextCaregiverId", e.target.value)}
        >
          <option value="">{HANDOFF_LABELS.notSure}</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </RoleSelect>
      </fieldset>

      {SECTIONS.map(([key, section]) => {
        const id = `handoff-${section}`;
        const confirmable =
          key === "exceptions" || key === "nextShiftPriorities";
        const confirmed =
          key === "exceptions" ? confirmExceptions : confirmPriorities;
        const setConfirmed =
          key === "exceptions" ? setConfirmExceptions : setConfirmPriorities;
        return (
          <div key={key} className="card-surface flex flex-col gap-2">
            <label htmlFor={id} className="text-xl font-bold text-primary">
              {HANDOFF_LABELS.sections[section].label}
            </label>
            <p id={`${id}-help`} className="text-muted">
              {HANDOFF_LABELS.sections[section].help}
            </p>
            <textarea
              id={id}
              value={values[key]}
              maxLength={4000}
              rows={4}
              aria-describedby={`${id}-help`}
              onChange={(e) => change(key, e.target.value)}
              className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
            />
            {key === "exceptions" && medicationInExceptions && (
              <p>{STANDARD_TEXTS.medicationUncertainty.text}</p>
            )}
            {key === "incidentsResponse" && toFinish > 0 && (
              <p className="text-muted">{HANDOFF_LABELS.toFinish(toFinish)}</p>
            )}
            {confirmable && !values[key].trim() && (
              <div className="flex flex-col gap-1">
                <p className="font-semibold">
                  {HANDOFF_LABELS.nothingToReport}
                </p>
                <label className="flex min-h-11 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="h-6 w-6 shrink-0"
                  />
                  {HANDOFF_LABELS.confirmNothing}
                </label>
              </div>
            )}
          </div>
        );
      })}

      {visible.length > 0 && (
        <p className="text-muted">
          {HANDOFF_LABELS.helpersSee} {visible.join(", ")}.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-2xl bg-urgentbg p-3 text-urgent"
        >
          <p>{error}</p>
          {conflict && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => void flush(true)}
              >
                {HANDOFF_LABELS.keepMine}
              </button>
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={async () => {
                  await removeDraft(storeKey);
                  window.location.reload();
                }}
              >
                {HANDOFF_LABELS.useLatest}
              </button>
            </div>
          )}
        </div>
      )}

      {otherHandoff === null ? (
        <p role="status" className="card-surface font-semibold">
          {HANDOFF_LABELS.submittedByOther}
        </p>
      ) : otherHandoff ? (
        <div className="card-surface">
          <AddendumForm
            handoffId={otherHandoff}
            initialText={asAddendum(values)}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-muted">{HANDOFF_LABELS.submitIntro}</p>
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            aria-busy={submitting}
            className="btn-primary"
          >
            {submitting ? HANDOFF_LABELS.submitting : HANDOFF_LABELS.submit}
          </button>
        </div>
      )}
    </div>
  );
}
