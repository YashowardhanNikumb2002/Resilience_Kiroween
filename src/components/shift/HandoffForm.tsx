"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DraftSaveIndicator,
  type DraftSaveStatus,
} from "@/components/resilience/DraftSaveIndicator";
import {
  readDraft,
  removeDraft,
  writeDraft,
} from "@/components/resilience/draftStore";
import { InfoLabel } from "@/components/safety/InfoLabel";
import {
  HANDOFF_LABELS,
  SHIFT_LABELS,
  shiftErrorText,
  statusHelpFor,
  normalizeInitials,
} from "@/content/shift-labels";
import {
  BEHAVIOR_TAGS,
  LABELS,
  STANDARD_TEXTS,
} from "@/content/standard-texts";
import { AddendumForm } from "./AddendumForm";
import { formatters } from "./format";
import type {
  CarryChoice,
  DraftRef,
  Person,
  SignoffValues,
  SummaryMoment,
  HandoffPrep,
  SummaryTask,
} from "./handoffTypes";
import { usePostShift } from "./postShift";
import { SECONDARY_BUTTON } from "./ShiftActionButton";
import { SUBMITTED_KEY } from "./SubmittedFocus";

/**
 * The end-of-shift handoff (tasks 3.7 and 3.10, OD-44, R5.4 to R5.8, R5.13, E-4, E-5).
 *
 * - The summary comes from the shift's records: each task with status, support level, who and
 *   when; good moments; the moments logged, including those still to finish. Nothing to retype.
 * - Each unfinished task has "Add to the next shift" or "Don't add", pre-selected by its status.
 *   A medication task is added only as a check, with the care-plan line (S-4).
 * - One optional note, then the initials, then "Sign and submit". Nothing else is asked (R5.6).
 * - The note and the choices go to the device store at once and to the server after a short pause,
 *   with retries; a reload restores unsaved changes from this device. One client id per draft.
 * - If another handoff for this shift was submitted first, the note can go into it as an addendum.
 */
const SAVE_PAUSE_MS = 1500;
const RETRY_MS = [2000, 4000, 8000, 15000, 30000];
/** `userId` is stored with the values, so a copy that belongs to someone else is never restored. */
type LocalDraft = { userId?: string; clientId: string; values: SignoffValues };
const label = (map: Record<string, string>, key: string | null | undefined) =>
  key ? (map[key] ?? key) : null;
const tagLabel = (key: string) =>
  (BEHAVIOR_TAGS as Record<string, { label: string } | undefined>)[key]
    ?.label ?? key;

export function HandoffForm({
  shiftId,
  timeZone,
  initialDraft,
  initialValues,
  tasks,
  moments,
  prep,
  next,
  people,
  userId,
}: {
  shiftId: string;
  timeZone: string;
  initialDraft: DraftRef | null;
  initialValues: SignoffValues;
  tasks: SummaryTask[];
  moments: SummaryMoment[];
  prep: HandoffPrep | null;
  next: { caregiverId: string | null; startsAt: string } | null;
  people: Person[];
  userId: string;
}) {
  const router = useRouter();
  const postShift = usePostShift();
  const fmt = formatters(timeZone);
  // The device copy is keyed by person and shift, so two people on one phone never share it.
  const storeKey = `handoff:${userId}:${shiftId}`;
  const [values, setValues] = useState(initialValues);
  const [initials, setInitials] = useState("");
  const [status, setStatus] = useState<DraftSaveStatus | null>(
    initialDraft ? "saved" : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflictState] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [otherHandoff, setOtherHandoff] = useState<string | null | undefined>(
    undefined,
  );
  const valuesRef = useRef(values);
  const draftRef = useRef<DraftRef | null>(initialDraft);
  const clientIdRef = useRef(initialDraft?.clientId ?? "");
  const savingRef = useRef<Promise<boolean> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryRef = useRef(0);
  const dirtyRef = useRef(false);
  const conflictRef = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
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

  // Unsaved changes from this device win over what the page loaded, and saving continues (E-4).
  useEffect(() => {
    let cancelled = false;
    void readDraft<LocalDraft>(storeKey).then((local) => {
      if (cancelled || !local || local.userId !== userId) return;
      if (!draftRef.current || draftRef.current.clientId === local.clientId) {
        clientIdRef.current = local.clientId;
        // Choices only for tasks that are still unfinished; new ones keep their pre-selection.
        const merged: SignoffValues = {
          note: local.values.note ?? "",
          choices: { ...valuesRef.current.choices },
        };
        for (const [k, v] of Object.entries(local.values.choices ?? {}))
          if (k in merged.choices) merged.choices[k] = v;
        valuesRef.current = merged;
        dirtyRef.current = true;
        setValues(merged);
        setStatus("not_saved");
        schedule(0);
      }
    });
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [schedule, storeKey, userId]);

  function change(next: SignoffValues) {
    valuesRef.current = next;
    dirtyRef.current = true;
    setValues(next);
    setStatus("not_saved");
    void writeDraft(storeKey, { userId, clientId: clientId(), values: next });
    if (!conflictRef.current) schedule(SAVE_PAUSE_MS);
  }
  const choose = (taskId: string, choice: CarryChoice) =>
    change({
      ...valuesRef.current,
      choices: { ...valuesRef.current.choices, [taskId]: choice },
    });

  function showError(message: string) {
    setError(message);
    // Move to the message so a screen reader hears it (WCAG 3.3.1).
    requestAnimationFrame(() => errorRef.current?.focus());
  }

  async function onSubmit() {
    setError(null);
    const signed = normalizeInitials(initials);
    if (!/^[A-Za-z]{1,4}$/.test(signed)) {
      showError(
        shiftErrorText(signed ? "INITIALS_FORMAT" : "INITIALS_REQUIRED"),
      );
      return;
    }
    setSubmitting(true);
    // Always save the choices on screen first, so the pre-selected ones are on the draft too.
    dirtyRef.current = true;
    const saved = await flush();
    if (!saved || !draftRef.current) {
      setSubmitting(false);
      return;
    }
    const result = await postShift(
      `/api/handoffs/${draftRef.current.id}/submit`,
      { version: draftRef.current.version, initials: signed },
    );
    if (result.ok) {
      await removeDraft(storeKey);
      try {
        window.sessionStorage.setItem(SUBMITTED_KEY, shiftId);
      } catch {
        /* storage blocked: the page still changes, without the focus move */
      }
      // The page swaps to the submitted view; its heading takes the focus (review on #83, M5).
      router.refresh();
      return;
    }
    setSubmitting(false);
    if (result.code === "SIGNED_OUT") return;
    if (result.code === "SHIFT_HANDOFF_SUBMITTED") {
      const id = (result.data.submittedHandoffId as string | null) ?? null;
      setOtherHandoff(id);
      if (id === null) return;
    }
    showError(shiftErrorText(result.code));
  }

  const nameOf = (id: string | null | undefined) =>
    (id && people.find((p) => p.id === id)?.name) || SHIFT_LABELS.someone;
  const done = tasks.filter((t) => !t.unfinished);
  const unfinished = tasks.filter((t) => t.unfinished);
  const good = moments.filter((m) => m.positive);
  const logged = moments.filter((m) => !m.positive);
  const recorded = (t: SummaryTask) =>
    t.recorded_by && t.recorded_at
      ? SHIFT_LABELS.recordedBy(nameOf(t.recorded_by), fmt.time(t.recorded_at))
      : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {status && <DraftSaveIndicator status={status} />}
      </div>

      {/* The summary from the records (R5.4). Recorded data, not edited here. */}
      <section
        aria-labelledby="summary-h"
        className="card-surface flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="summary-h" className="text-xl font-bold text-primary">
            {HANDOFF_LABELS.summaryHeading}
          </h2>
          <InfoLabel kind="recorded" />
        </div>
        <p className="text-muted">{HANDOFF_LABELS.summaryIntro}</p>
        <p>
          {next?.caregiverId
            ? HANDOFF_LABELS.nextLine(
                nameOf(next.caregiverId),
                `${fmt.date(next.startsAt)}, ${fmt.time(next.startsAt)}`,
              )
            : HANDOFF_LABELS.noOneNext}
        </p>
        {prep && (
          <div className="flex flex-col gap-1">
            <h3 className="font-semibold">{HANDOFF_LABELS.prepHeading}</h3>
            <p>
              {HANDOFF_LABELS.prepStatus[prep.status] ??
                HANDOFF_LABELS.prepStatus.pending}
            </p>
          </div>
        )}
        {good.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-semibold">
              {HANDOFF_LABELS.goodMomentsHeading}
            </h3>
            <ul className="flex flex-col gap-1">
              {good.map((m) => (
                <li key={m.id}>
                  {fmt.time(m.observed_at)} ·{" "}
                  {m.tag_keys.map(tagLabel).join(", ")}
                  {m.consequence ? `: ${m.consequence}` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
        {done.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-semibold">{HANDOFF_LABELS.doneHeading}</h3>
            <ul className="flex flex-col gap-2">
              {done.map((t) => {
                const support = label(
                  LABELS.supportLevel as Record<string, string>,
                  t.support_level,
                );
                return (
                  <li
                    key={t.task_definition_id}
                    className="rounded-2xl border border-border p-3"
                  >
                    <p className="font-semibold">{t.task_name}</p>
                    <p>
                      {label(
                        LABELS.taskStatus as Record<string, string>,
                        t.status,
                      )}
                      {support &&
                        ` · ${HANDOFF_LABELS.supportLevel}: ${support}`}
                    </p>
                    {recorded(t) && (
                      <p className="text-sm text-muted">{recorded(t)}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {logged.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-semibold">{HANDOFF_LABELS.momentsHeading}</h3>
            <ul className="flex flex-col gap-2">
              {logged.map((m) => (
                <li key={m.id} className="rounded-2xl border border-border p-3">
                  <p className="text-sm text-muted">
                    {fmt.time(m.observed_at)}
                    {m.tag_keys.length > 0 &&
                      ` · ${m.tag_keys.map(tagLabel).join(", ")}`}
                    {m.needs_finishing && ` · ${HANDOFF_LABELS.momentToFinish}`}
                  </p>
                  {m.behavior && <p>{m.behavior}</p>}
                  {m.escalation_shown && (
                    <p className="font-semibold">{SHIFT_LABELS.urgentShown}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* A choice for each unfinished task (R5.8). */}
      {unfinished.length > 0 && (
        <section
          aria-labelledby="unfinished-h"
          className="card-surface flex flex-col gap-3"
        >
          <h2 id="unfinished-h" className="text-xl font-bold text-primary">
            {HANDOFF_LABELS.unfinishedHeading}
          </h2>
          <p className="text-muted">{HANDOFF_LABELS.unfinishedHelp}</p>
          {unfinished.map((t) => {
            const key = t.status ?? "not_recorded";
            const choice = values.choices[t.task_definition_id];
            const reasons = (t.not_done_choices ?? [])
              .map((r) =>
                label(LABELS.notDoneChoice as Record<string, string>, r),
              )
              .join(", ");
            return (
              <fieldset
                key={t.task_definition_id}
                className="flex flex-col gap-2 rounded-2xl border border-border p-3"
              >
                <legend className="px-1 font-semibold">{t.task_name}</legend>
                <p>
                  {t.status
                    ? label(
                        LABELS.taskStatus as Record<string, string>,
                        t.status,
                      )
                    : HANDOFF_LABELS.notRecorded}
                  {t.status === "declined" && choice === "add" && (
                    <span className="ml-2 rounded-full bg-accentbg px-2 py-0.5 text-sm font-semibold text-accent">
                      {HANDOFF_LABELS.offerAgain}
                    </span>
                  )}
                </p>
                {statusHelpFor(key, t.is_medication_related) && (
                  <p className="text-sm text-muted">
                    {statusHelpFor(key, t.is_medication_related)}
                  </p>
                )}
                {reasons && (
                  <p className="text-sm">
                    {SHIFT_LABELS.reasons}: {reasons}
                  </p>
                )}
                {recorded(t) && (
                  <p className="text-sm text-muted">{recorded(t)}</p>
                )}
                {t.is_medication_related && (
                  <p className="font-semibold">
                    {STANDARD_TEXTS.medicationUncertainty.text}
                  </p>
                )}
                <div className="flex flex-col gap-1">
                  {(["add", "dont_add"] as const).map((c) => (
                    <label
                      key={c}
                      className="flex min-h-11 cursor-pointer items-center gap-3"
                    >
                      <input
                        type="radio"
                        name={`carry-${t.task_definition_id}`}
                        checked={choice === c}
                        onChange={() => choose(t.task_definition_id, c)}
                        className="size-5 shrink-0"
                      />
                      <span>
                        {c === "add"
                          ? t.is_medication_related
                            ? `${HANDOFF_LABELS.choiceAdd} · ${SHIFT_LABELS.kind.medication_check}`
                            : HANDOFF_LABELS.choiceAdd
                          : HANDOFF_LABELS.choiceDontAdd}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </section>
      )}

      {/* One optional note (R5.5). */}
      <div className="card-surface flex flex-col gap-2">
        <label
          htmlFor="handoff-note"
          className="text-xl font-bold text-primary"
        >
          {HANDOFF_LABELS.noteLabel}
        </label>
        <p id="handoff-note-help" className="text-muted">
          {HANDOFF_LABELS.noteHelp}
        </p>
        <textarea
          id="handoff-note"
          value={values.note}
          maxLength={2000}
          rows={4}
          aria-describedby="handoff-note-help"
          onChange={(e) =>
            change({ ...valuesRef.current, note: e.target.value })
          }
          className="min-h-24 w-full rounded-lg border border-border bg-surface p-3"
        />
      </div>

      {error && (
        <div
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="flex flex-col gap-2 rounded-2xl bg-urgentbg p-3 text-urgent focus:outline-none"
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
          <AddendumForm handoffId={otherHandoff} initialText={values.note} />
        </div>
      ) : (
        /* The initials are the signature; nothing else is asked (R5.6). */
        <div className="card-surface flex flex-col gap-2">
          <label htmlFor="handoff-initials" className="font-bold">
            {HANDOFF_LABELS.initialsLabel}
          </label>
          <p id="handoff-initials-help" className="text-muted">
            {HANDOFF_LABELS.initialsHelp}
          </p>
          <input
            id="handoff-initials"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={8}
            value={initials}
            aria-describedby="handoff-initials-help"
            onChange={(e) => setInitials(e.target.value)}
            className="min-h-11 w-28 rounded-lg border border-border bg-surface px-3 text-lg uppercase"
          />
          <p className="text-muted">{HANDOFF_LABELS.signIntro}</p>
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            aria-busy={submitting}
            className="btn-primary"
          >
            {submitting
              ? HANDOFF_LABELS.submitting
              : HANDOFF_LABELS.signAndSubmit}
          </button>
        </div>
      )}
    </div>
  );
}
