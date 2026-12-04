"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { Button } from "@/components/ui/button";
import { ownerErrorText } from "@/content/owner-labels";
import { ROUTINE_LABELS as L } from "@/content/routine-labels";
import {
  CATEGORIES,
  MAX_DETAILS,
  MAX_TASKS,
  TIME_GROUPS,
  taskProblem,
  type Category,
  type RoutineTaskInput,
  type TaskProblem,
  type TimeGroup,
} from "@/lib/routine-input";
type Row = RoutineTaskInput & { key: string };
const input =
  "min-h-11 w-full surface-tint rounded-xl border-2 border-primary/30 px-3 py-2 shadow-sm focus-visible:border-primary";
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
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [activate, setActivate] = useState(false);
  const [rows, setRows] = useState<Row[]>(() =>
    initialTasks.map((t) => ({ ...t, key: `task-${t.id}` })),
  );
  const [problems, setProblems] = useState<Record<string, TaskProblem>>({});
  const [nameProblem, setNameProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const update = (key: string, patch: Partial<RoutineTaskInput>) =>
    setRows((list) =>
      list.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );
  function add() {
    if (rows.length >= MAX_TASKS) return setMessage(L.tooMany);
    setMessage(null);
    setRows((list) => [
      ...list,
      {
        key: crypto.randomUUID(),
        id: null,
        name: "",
        timeGroup: "morning",
        shiftLabel: null,
        dueTime: null,
        isMedicationRelated: false,
        category: "other",
        details: null,
      },
    ]);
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
            <div className="flex flex-col gap-1">
              <label htmlFor={`${r.key}-name`} className="font-medium">
                {L.name}
              </label>
              <input
                id={`${r.key}-name`}
                aria-describedby={`${r.key}-name-help`}
                value={r.name}
                maxLength={120}
                onChange={(e) => update(r.key, { name: e.target.value })}
                aria-invalid={p === "name_required" || p === "name_too_long"}
                className={input}
              />
              <p id={`${r.key}-name-help`} className="text-base text-muted">
                {L.nameHelp}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${r.key}-group`} className="font-medium">
                {L.timeGroup}
              </label>
              <RoleSelect
                id={`${r.key}-group`}
                value={r.timeGroup}
                onChange={(e) =>
                  update(r.key, {
                    timeGroup: e.target.value as TimeGroup,
                    shiftLabel:
                      e.target.value === "named_shift"
                        ? (r.shiftLabel ?? "")
                        : null,
                  })
                }
              >
                {TIME_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {L.groups[g]}
                  </option>
                ))}
              </RoleSelect>
            </div>
            {r.timeGroup === "named_shift" ? (
              <div className="flex flex-col gap-1">
                <label htmlFor={`${r.key}-shift`} className="font-medium">
                  {L.shiftLabel}
                </label>
                <input
                  id={`${r.key}-shift`}
                  value={r.shiftLabel ?? ""}
                  maxLength={60}
                  onChange={(e) =>
                    update(r.key, { shiftLabel: e.target.value })
                  }
                  className={input}
                />
              </div>
            ) : null}
            {r.isMedicationRelated ? null : (
              <div className="flex flex-col gap-1">
                <label htmlFor={`${r.key}-time`} className="font-medium">
                  {L.dueTime}
                </label>
                <input
                  id={`${r.key}-time`}
                  type="time"
                  value={r.dueTime ?? ""}
                  onChange={(e) =>
                    update(r.key, { dueTime: e.target.value || null })
                  }
                  className={input}
                />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label htmlFor={`${r.key}-category`} className="font-medium">
                {L.category}
              </label>
              <RoleSelect
                id={`${r.key}-category`}
                value={r.category}
                onChange={(e) =>
                  update(r.key, { category: e.target.value as Category })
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
                checked={r.isMedicationRelated}
                onChange={(e) =>
                  update(r.key, {
                    isMedicationRelated: e.target.checked,
                    // A medication task has no time (S-4).
                    dueTime: e.target.checked ? null : r.dueTime,
                  })
                }
                className="size-5 shrink-0"
              />
              <span className="font-medium">{L.medication}</span>
            </label>
            {r.isMedicationRelated ? (
              <p className="text-muted">{L.medicationHelp}</p>
            ) : null}
            {/* A medication task has no extra details (S-4, review on #3). The typed text stays
                on the screen in case the switch was a slip, but it is not sent. */}
            {r.isMedicationRelated ? (
              r.details ? (
                <p className="text-muted">{L.detailsMedicationNote}</p>
              ) : null
            ) : (
              <div className="flex flex-col gap-1">
                <label htmlFor={`${r.key}-details`} className="font-medium">
                  {L.details}
                </label>
                <span id={`${r.key}-details-help`} className="text-muted">
                  {L.detailsHelp}
                </span>
                <textarea
                  id={`${r.key}-details`}
                  value={r.details ?? ""}
                  maxLength={MAX_DETAILS}
                  rows={3}
                  aria-describedby={`${r.key}-details-help`}
                  aria-invalid={p === "details_too_long"}
                  onChange={(e) =>
                    update(r.key, { details: e.target.value || null })
                  }
                  className={`${input} min-h-20`}
                />
              </div>
            )}
            {p ? (
              <p role="alert" className="font-semibold text-urgent">
                {L.problems[p]}
              </p>
            ) : null}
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
