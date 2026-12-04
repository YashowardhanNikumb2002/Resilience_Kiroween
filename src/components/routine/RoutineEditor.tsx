"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  RoutineTaskFields,
  routineInput as input,
} from "@/components/routine/RoutineTaskFields";
import {
  hasUnsavedChanges,
  useBeforeUnloadWarning,
  useUnsavedChanges,
} from "@/components/routine/unsaved-changes";
import { Button } from "@/components/ui/button";
import { ownerErrorText } from "@/content/owner-labels";
import { ROUTINE_LABELS as L } from "@/content/routine-labels";
import {
  MAX_TASKS,
  taskProblem,
  type RoutineTaskInput,
  type TaskProblem,
} from "@/lib/routine-input";
type Row = RoutineTaskInput & { key: string };
/** Key of the empty task added when the editor opens from "Add a task" on Tasks. */
const NEW_FROM_TASKS = "task-new-from-tasks";
const blankRow = (): Row => ({
  key: crypto.randomUUID(),
  id: null,
  name: "",
  timeGroup: "morning",
  shiftLabel: null,
  dueTime: null,
  isMedicationRelated: false,
  category: "other",
  details: null,
});
/**
 * The owner's routine editor (R4.1, R4.14). Nothing is saved until the owner presses Save.
 * What was typed stays on the screen when a save fails (E-2). Removing a task only switches it
 * off in the database, so earlier entries stay (R4.11).
 */
export function RoutineEditor({
  circleId,
  templateId,
  version,
  initialName,
  initialTasks,
  isActive,
  saved,
  returnTo = null,
  startWithNewTask = false,
}: {
  circleId: string;
  templateId: string | null;
  version: number | null;
  initialName: string;
  initialTasks: RoutineTaskInput[];
  isActive: boolean;
  saved: boolean;
  /** Set when opened from "Review the drafts": a save goes back there. */
  returnTo?: string | null;
  /** Opened from "Add a task" on Tasks: the editor starts with one empty task at the end. */
  startWithNewTask?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [activate, setActivate] = useState(false);
  // Move the focus to a new task's name, so the screen reader and the scroll both go there.
  const focusKey = useRef<string | null>(null);
  const [rows, setRows] = useState<Row[]>(() => {
    const list: Row[] = initialTasks.map((t) => ({
      ...t,
      key: `task-${t.id}`,
    }));
    if (startWithNewTask && list.length < MAX_TASKS)
      list.push({ ...blankRow(), key: NEW_FROM_TASKS });
    return list;
  });
  const [problems, setProblems] = useState<Record<string, TaskProblem>>({});
  const [nameProblem, setNameProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // What was loaded, to tell whether anything was changed. Row keys are left out.
  const snapshot = (n: string, a: boolean, r: Row[]) => ({
    n,
    a,
    r: r.map((x) => ({ ...x, key: "" })),
  });
  const [initialSnapshot] = useState(() => snapshot(name, activate, rows));
  const { setDirty } = useUnsavedChanges();
  const unsaved =
    !busy && hasUnsavedChanges(initialSnapshot, snapshot(name, activate, rows));
  useBeforeUnloadWarning(unsaved);
  useEffect(() => {
    setDirty(unsaved);
    return () => setDirty(false);
  }, [unsaved, setDirty]);
  const update = (key: string, patch: Partial<RoutineTaskInput>) =>
    setRows((list) =>
      list.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );
  useEffect(() => {
    if (!focusKey.current) return;
    document.getElementById(`${focusKey.current}-name`)?.focus();
    focusKey.current = null;
  }, [rows]);
  // Opened from Tasks: go straight to the empty task at the end.
  useEffect(() => {
    if (startWithNewTask)
      document.getElementById(`${NEW_FROM_TASKS}-name`)?.focus();
  }, [startWithNewTask]);
  function add() {
    if (rows.length >= MAX_TASKS) return setMessage(L.tooMany);
    setMessage(null);
    const row = blankRow();
    focusKey.current = row.key;
    setRows((list) => [...list, row]);
  }
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const found: Record<string, TaskProblem> = {};
    for (const r of rows) {
      const p = taskProblem(r);
      if (p) found[r.key] = p;
    }
    const badName = name.trim() === "";
    setProblems(found);
    setNameProblem(badName);
    if (badName || Object.keys(found).length > 0) return setMessage(L.fixFirst);
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/routine", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          circleId,
          templateId,
          expectedVersion: version,
          name,
          activate,
          tasks: rows.map((r) => ({
            id: r.id,
            name: r.name,
            timeGroup: r.timeGroup,
            shiftLabel: r.shiftLabel,
            dueTime: r.dueTime,
            isMedicationRelated: r.isMedicationRelated,
            category: r.category,
            // Always sent: without it, every save cleared the extra details (found 2026-11-29).
            // A medication task sends none, which clears them (S-4, review on #3).
            details: r.isMedicationRelated ? null : (r.details ?? null),
          })),
        }),
      });
      const data = (await res.json().catch(() => null)) as Record<
        string,
        unknown
      > | null;
      if (res.ok && data?.status === "ok") {
        // From the intake's review, a save goes back to the review, where the owner turns the
        // routine on. Otherwise reload with the saved data, so new tasks get their ids.
        if (returnTo) {
          router.push(returnTo);
          router.refresh();
          return;
        }
        router.replace("/more/routine?saved=1");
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
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {startWithNewTask ? (
        <p className="card-surface">{L.fromTasksNote}</p>
      ) : null}
      {saved ? (
        <p role="status" className="card-surface font-semibold">
          {isActive ? L.saved : L.savedInactive}
        </p>
      ) : null}
      {!isActive && templateId ? (
        <div className="card-surface flex flex-col gap-2">
          <p>{L.inactiveNote}</p>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              checked={activate}
              onChange={(e) => setActivate(e.target.checked)}
              aria-describedby="routine-activate-help"
              className="size-5 shrink-0"
            />
            <span className="font-medium">{L.activate}</span>
          </label>
          <p id="routine-activate-help" className="text-base text-muted">
            {L.activateHelp}
          </p>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <label htmlFor="routine-name" className="font-bold">
          {L.routineName}
        </label>
        <input
          id="routine-name"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={nameProblem}
          className={input}
        />
        {nameProblem ? (
          <p role="alert" className="font-semibold text-urgent">
            {L.nameRequired}
          </p>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="card-surface">{L.empty}</p> : null}
      {rows.map((r, i) => {
        const p = problems[r.key];
        return (
          <div
            key={r.key}
            role="group"
            aria-labelledby={`${r.key}-heading`}
            className="card-surface flex flex-col gap-3"
          >
            <h2 id={`${r.key}-heading`} className="text-lg font-bold">
              {L.taskHeading(i + 1)}
            </h2>
            <RoutineTaskFields
              idPrefix={r.key}
              row={r}
              problem={p}
              withDetails
              onChange={(patch) => update(r.key, patch)}
            />
            <Button
              type="button"
              variant="outline"
              className="self-start"
              onClick={() =>
                setRows((list) => list.filter((x) => x.key !== r.key))
              }
            >
              {L.remove}
            </Button>
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        onClick={add}
        className="self-start"
      >
        {L.addTask}
      </Button>
      <p className="text-muted">{L.removeNote}</p>
      {message ? (
        <p role="alert" className="font-semibold text-urgent">
          {message}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="btn-primary">
        {busy ? L.saving : L.save}
      </Button>
    </form>
  );
}
