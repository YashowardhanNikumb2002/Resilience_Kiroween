"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  DraftSaveIndicator,
  type DraftSaveStatus,
} from "@/components/resilience/DraftSaveIndicator";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { Button } from "@/components/ui/button";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_LABELS as L,
  SITUATION_OPTIONS,
  type IntakeSectionDef,
} from "@/content/intake-labels";
import { ROUTINE_LABELS } from "@/content/routine-labels";
import { ownerErrorText } from "@/content/owner-labels";
import { UI_LABELS } from "@/content/ui-labels";
import type { Category } from "@/lib/routine-input";
import { CATEGORIES } from "@/lib/routine-input";
const inputClass =
  "min-h-11 w-full surface-tint rounded-xl border-2 border-primary/30 px-3 py-2 shadow-sm focus-visible:border-primary";
const MAX_TASKS = 60;
type Group = "morning" | "afternoon" | "evening";
const GROUPS: Group[] = ["morning", "afternoon", "evening"];
type TaskRow = {
  key: string;
  name: string;
  timeGroup: Group;
  dueTime: string;
  category: Category;
  isMedication: boolean;
  details: string;
};
type State = {
  preferredName: string;
  fields: Record<string, string>;
  situations: string[];
  other: string;
  notes: string;
  routine: TaskRow[];
  /** "Nothing to add here": the section is saved with no answers, so step 1 can be sent. */
  nothingToAdd: boolean;
};
const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
/** Reads saved answers into screen state. Unknown shapes are ignored. */
function fromAnswers(
  def: IntakeSectionDef,
  answers: Record<string, unknown>,
): State {
  const fields: Record<string, string> = {};
  for (const f of def.fields) {
    const v = isObject(answers.fields) ? answers.fields[f.key] : undefined;
    fields[f.key] = typeof v === "string" ? v : "";
  }
  const routine: TaskRow[] = Array.isArray(answers.routine)
    ? (answers.routine as unknown[]).filter(isObject).map((t) => ({
        key: crypto.randomUUID(),
        name: typeof t.name === "string" ? t.name : "",
        timeGroup: (GROUPS as string[]).includes(t.time_group as string)
          ? (t.time_group as Group)
          : "morning",
        dueTime: typeof t.due_time === "string" ? t.due_time : "",
        category: (CATEGORIES as readonly string[]).includes(
          t.category as string,
        )
          ? (t.category as Category)
          : "other",
        isMedication: t.is_medication_related === true,
        details: typeof t.details === "string" ? t.details : "",
      }))
    : [];
  return {
    preferredName:
      typeof answers.preferred_name === "string" ? answers.preferred_name : "",
    fields,
    situations: Array.isArray(answers.situations)
      ? (answers.situations as unknown[]).filter(
          (s): s is string => typeof s === "string",
        )
      : [],
    other: typeof answers.other === "string" ? answers.other : "",
    notes: typeof answers.notes === "string" ? answers.notes : "",
    routine,
    nothingToAdd: answers.nothing_to_add === true,
  };
}
/**
 * Step 1 sections other than the first can be sent with nothing in them. The first section holds
 * the preferred name, which the person's profile needs, so it always needs an answer.
 */
function canSendEmpty(def: IntakeSectionDef): boolean {
  return (
    ESSENTIAL_SECTIONS.includes(def.key) && def.key !== "identity_connection"
  );
}
/** Builds the answers the database expects for this section. */
function toAnswers(def: IntakeSectionDef, s: State): Record<string, unknown> {
  // Only the flag is sent, so no earlier answer of this section reaches the profile. What was
  // typed stays on the screen until reload, so unticking brings it back (2026-11-29).
  if (s.nothingToAdd && canSendEmpty(def)) return { nothing_to_add: true };
  const out: Record<string, unknown> = {};
  if (def.preferredName && s.preferredName.trim() !== "")
    out.preferred_name = s.preferredName.trim();
  if (def.fields.length > 0) {
    out.fields = Object.fromEntries(
      def.fields.map((f) => [f.key, (s.fields[f.key] ?? "").trim()]),
    );
  }
  if (def.situations) {
    out.situations = s.situations;
    out.other = s.other.trim();
  }
  if (def.notes) out.notes = s.notes.trim();
  if (def.routine) {
    out.routine = s.routine
      .filter((t) => t.name.trim() !== "")
      .map((t) => ({
        name: t.name.trim(),
        time_group: t.timeGroup,
        // A medication reminder gets no time (S-4).
        ...(!t.isMedication && t.dueTime !== "" ? { due_time: t.dueTime } : {}),
        category: t.category,
        is_medication_related: t.isMedication,
        // A medication task has no extra details (S-4, review on #3).
        ...(!t.isMedication && t.details.trim() !== ""
          ? { details: t.details.trim() }
          : {}),
      }));
  }
  return out;
}
/**
 * One intake section (R15.1). Answers save as the person types, after a short pause and when a
 * field loses focus, so finishing later loses nothing. Saves run one after another with the
 * latest version (E-5). On a conflict the typed text stays and the person chooses: keep it, or
 * use the latest saved answers. Nothing is overwritten silently.
 */
export function IntakeSection({
  circleId,
  def,
  initialAnswers,
  initialVersion,
  backHref = "/more/intake",
}: {
  circleId: string;
  def: IntakeSectionDef;
  initialAnswers: Record<string, unknown>;
  initialVersion: number | null;
  /** Where "Save and go back" leads. */
  backHref?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>(() =>
    fromAnswers(def, initialAnswers),
  );
  const [status, setStatus] = useState<DraftSaveStatus>("saved");
  const [message, setMessage] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    version: number;
    answers: Record<string, unknown>;
  } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const canBeEmpty = canSendEmpty(def);
  const answers = toAnswers(def, state);
  const answersJson = JSON.stringify(answers);
  const answersRef = useRef(answers);
  const versionRef = useRef<number | null>(initialVersion);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const conflictRef = useRef(false);
  const lastSaved = useRef(answersJson);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    answersRef.current = answers;
  });
  async function run(): Promise<boolean> {
    // An unanswered conflict blocks saving, so a stale version never overwrites newer answers.
    if (conflictRef.current) return false;
    const sending = JSON.stringify(answersRef.current);
    if (sending === lastSaved.current) {
      setStatus("saved");
      return true;
    }
    setStatus("saving");
    try {
      const res = await fetch(`/api/intake/${def.key}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          circleId,
          answers: answersRef.current,
          expectedVersion: versionRef.current,
        }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        versionRef.current = data.version as number;
        lastSaved.current = sending;
        setMessage(null);
        setStatus(
          JSON.stringify(answersRef.current) === sending ? "saved" : "saving",
        );
        return true;
      }
      if (res.status === 409 && data?.code === "VERSION_CONFLICT") {
        const latest = data.latest as {
          version: number;
          answers: Record<string, unknown>;
        } | null;
        if (latest && isObject(latest.answers)) {
          conflictRef.current = true;
          setConflict(latest);
          setStatus("not_saved");
          return false;
        }
      }
      setMessage(ownerErrorText(data?.code));
    } catch {
      setMessage(ownerErrorText("SAVE_FAILED"));
    }
    setStatus("not_saved");
    return false;
  }
  function flush(): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = chain.current.then(run);
    chain.current = next;
    return next;
  }
  // Save after a short pause. The first render saves nothing.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (conflictRef.current) return;
    setStatus("not_saved");
    if (timer.current) clearTimeout(timer.current);
    // No cleanup on purpose: a pending save still runs if the person leaves the screen.
    timer.current = setTimeout(() => void flush(), 1200);
    // flush reads refs, so it never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answersJson]);
  function keepMine() {
    if (!conflict) return;
    versionRef.current = conflict.version;
    conflictRef.current = false;
    setConflict(null);
    void flush();
  }
  function takeLatest() {
    if (!conflict) return;
    versionRef.current = conflict.version;
    lastSaved.current = JSON.stringify(conflict.answers);
    conflictRef.current = false;
    setState(fromAnswers(def, conflict.answers));
    setConflict(null);
    setStatus("saved");
  }
  async function saveAndBack() {
    setLeaving(true);
    const saved = await flush();
    if (saved) router.push(backHref);
    else setLeaving(false);
  }
  const setField = (key: string, value: string) =>
    setState((s) => ({ ...s, fields: { ...s.fields, [key]: value } }));
  const updateTask = (key: string, patch: Partial<TaskRow>) =>
    setState((s) => ({
      ...s,
      routine: s.routine.map((t) => (t.key === key ? { ...t, ...patch } : t)),
    }));
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void saveAndBack();
      }}
      onBlurCapture={() => {
        if (!conflictRef.current && timer.current) void flush();
      }}
    >
      <p className="text-muted">{L.draftNote}</p>
      <DraftSaveIndicator status={status} />
      {/* A failed save is shown where the status is, with a way to retry (review on #113). The
          answers stay on screen. The message at the bottom stays too, next to the buttons; it is
          the one screen readers hear (role="alert"), so this copy is not a second alert. */}
      {message && !conflict ? (
        <div className="card-surface flex flex-col gap-2">
          <p className="font-semibold text-urgent">{message}</p>
          <Button
            type="button"
            variant="outline"
            disabled={leaving || status === "saving"}
            onClick={() => void flush()}
            className="self-start"
          >
            {UI_LABELS.tryAgain}
          </Button>
        </div>
      ) : null}
      {conflict ? (
        <div role="alert" className="card-surface flex flex-col gap-3">
          <h2 className="text-lg font-bold">{L.conflictTitle}</h2>
          <p>{L.conflictBody}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={keepMine}>
              {L.keepMine}
            </Button>
            <Button type="button" variant="outline" onClick={takeLatest}>
              {L.useLatest}
            </Button>
          </div>
        </div>
      ) : null}
      {canBeEmpty ? (
        <label className="flex min-h-11 items-start gap-3 card-surface">
          <input
            type="checkbox"
            checked={state.nothingToAdd}
            onChange={(e) =>
              setState((s) => ({ ...s, nothingToAdd: e.target.checked }))
            }
            className="mt-1 size-5 shrink-0"
          />
          <span className="flex flex-col gap-1">
            <span className="font-bold">{L.nothingToAdd}</span>
            <span className="text-muted">{L.nothingToAddHelp}</span>
          </span>
        </label>
      ) : null}
      {state.nothingToAdd ? null : (
        <>
          {def.preferredName ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="preferred-name" className="font-bold">
                {L.preferredNameLabel}
              </label>
              <p id="preferred-name-help" className="text-muted">
                {L.preferredNameHelp}
              </p>
              <input
                id="preferred-name"
                value={state.preferredName}
                maxLength={60}
                aria-describedby="preferred-name-help"
                onChange={(e) =>
                  setState((s) => ({ ...s, preferredName: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          ) : null}
          {def.fields.map((f) => (
            <div key={f.key} className="flex flex-col gap-1">
              <label htmlFor={`f-${f.key}`} className="font-bold">
                {f.label}
              </label>
              {f.help ? (
                <p id={`f-${f.key}-help`} className="text-muted">
                  {f.help}
                </p>
              ) : null}
              {f.multiline ? (
                <textarea
                  id={`f-${f.key}`}
                  rows={3}
                  maxLength={2000}
                  value={state.fields[f.key] ?? ""}
                  aria-describedby={f.help ? `f-${f.key}-help` : undefined}
                  onChange={(e) => setField(f.key, e.target.value)}
                  className={inputClass}
                />
              ) : (
                <input
                  id={`f-${f.key}`}
                  maxLength={2000}
                  value={state.fields[f.key] ?? ""}
                  aria-describedby={f.help ? `f-${f.key}-help` : undefined}
                  onChange={(e) => setField(f.key, e.target.value)}
                  className={inputClass}
                />
              )}
            </div>
          ))}
          {def.situations ? (
            <>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 font-bold">{L.situationsLegend}</legend>
                {SITUATION_OPTIONS.map((o) => (
                  <label
                    key={o.key}
                    className="flex min-h-11 items-center gap-3"
                  >
                    <input
                      type="checkbox"
                      checked={state.situations.includes(o.key)}
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          situations: e.target.checked
                            ? [...s.situations, o.key]
                            : s.situations.filter((k) => k !== o.key),
                        }))
                      }
                      className="size-5 shrink-0"
                    />
                    <span className="font-medium">{o.label}</span>
                  </label>
                ))}
              </fieldset>
              <div className="flex flex-col gap-1">
                <label htmlFor="other-situations" className="font-bold">
                  {L.otherSituations}
                </label>
                <textarea
                  id="other-situations"
                  rows={3}
                  maxLength={2000}
                  value={state.other}
                  onChange={(e) =>
                    setState((s) => ({ ...s, other: e.target.value }))
                  }
                  className={inputClass}
                />
              </div>
            </>
          ) : null}
          {def.notes ? (
            <div className="flex flex-col gap-1">
              <label htmlFor="care-notes" className="font-bold">
                {L.notesLabel}
              </label>
              <p id="care-notes-help" className="text-muted">
                {L.notesHelp}
              </p>
              <textarea
                id="care-notes"
                rows={6}
                maxLength={4000}
                value={state.notes}
                aria-describedby="care-notes-help"
                onChange={(e) =>
                  setState((s) => ({ ...s, notes: e.target.value }))
                }
                className={inputClass}
              />
            </div>
          ) : null}
          {def.routine ? (
            <section
              className="flex flex-col gap-3"
              aria-labelledby="routine-h"
            >
              <h2 id="routine-h" className="text-2xl font-bold text-primary">
                {L.routineHeading}
              </h2>
              <p>{L.routineHelp}</p>
              {state.routine.map((t, i) => (
                <div
                  key={t.key}
                  role="group"
                  aria-labelledby={`${t.key}-h`}
                  className="card-surface flex flex-col gap-3"
                >
                  <h3 id={`${t.key}-h`} className="text-lg font-bold">
                    {L.routineTask(i + 1)}
                  </h3>
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`${t.key}-name`} className="font-medium">
                      {L.taskName}
                    </label>
                    <input
                      id={`${t.key}-name`}
                      value={t.name}
                      maxLength={120}
                      onChange={(e) =>
                        updateTask(t.key, { name: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`${t.key}-group`} className="font-medium">
                      {L.taskTime}
                    </label>
                    <RoleSelect
                      id={`${t.key}-group`}
                      value={t.timeGroup}
                      onChange={(e) =>
                        updateTask(t.key, {
                          timeGroup: e.target.value as Group,
                        })
                      }
                    >
                      {GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {L.groups[g]}
                        </option>
                      ))}
                    </RoleSelect>
                  </div>
                  {t.isMedication ? null : (
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${t.key}-time`} className="font-medium">
                        {L.taskExactTime}
                      </label>
                      <input
                        id={`${t.key}-time`}
                        type="time"
                        value={t.dueTime}
                        onChange={(e) =>
                          updateTask(t.key, { dueTime: e.target.value })
                        }
                        className={inputClass}
                      />
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <label htmlFor={`${t.key}-cat`} className="font-medium">
                      {L.taskCategory}
                    </label>
                    <RoleSelect
                      id={`${t.key}-cat`}
                      value={t.category}
                      onChange={(e) =>
                        updateTask(t.key, {
                          category: e.target.value as Category,
                        })
                      }
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {L.categories[c]}
                        </option>
                      ))}
                    </RoleSelect>
                  </div>
                  <label className="flex min-h-11 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={t.isMedication}
                      onChange={(e) =>
                        updateTask(t.key, {
                          isMedication: e.target.checked,
                          dueTime: e.target.checked ? "" : t.dueTime,
                        })
                      }
                      className="size-5 shrink-0"
                    />
                    <span className="font-medium">{L.taskMedication}</span>
                  </label>
                  {t.isMedication ? (
                    <p className="text-muted">{L.medicationNote}</p>
                  ) : null}
                  {/* A medication task has no extra details (S-4, review on #3). The typed text
                      stays on the screen in case the switch was a slip, but it is not saved. */}
                  {t.isMedication ? (
                    t.details.trim() !== "" ? (
                      <p className="text-muted">
                        {ROUTINE_LABELS.detailsMedicationNote}
                      </p>
                    ) : null
                  ) : (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={`${t.key}-details`}
                        className="font-medium"
                      >
                        {ROUTINE_LABELS.details}
                      </label>
                      <span id={`${t.key}-details-help`} className="text-muted">
                        {ROUTINE_LABELS.detailsHelp}
                      </span>
                      <textarea
                        id={`${t.key}-details`}
                        value={t.details}
                        maxLength={2000}
                        rows={3}
                        aria-describedby={`${t.key}-details-help`}
                        onChange={(e) =>
                          updateTask(t.key, { details: e.target.value })
                        }
                        className={`${inputClass} min-h-20`}
                      />
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="self-start"
                    onClick={() =>
                      setState((s) => ({
                        ...s,
                        routine: s.routine.filter((x) => x.key !== t.key),
                      }))
                    }
                  >
                    {L.routineRemove}
                  </Button>
                </div>
              ))}
              {state.routine.length < MAX_TASKS ? (
                <Button
                  type="button"
                  variant="outline"
                  className="self-start"
                  onClick={() =>
                    setState((s) => ({
                      ...s,
                      routine: [
                        ...s.routine,
                        {
                          key: crypto.randomUUID(),
                          name: "",
                          timeGroup: "morning",
                          dueTime: "",
                          category: "other",
                          isMedication: false,
                          details: "",
                        },
                      ],
                    }))
                  }
                >
                  {L.routineAdd}
                </Button>
              ) : null}
            </section>
          ) : null}
        </>
      )}
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={leaving} className="btn-primary">
          {L.saveAndBack}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={leaving}
          onClick={() => void flush()}
        >
          {L.saveNow}
        </Button>
      </div>
    </form>
  );
}
