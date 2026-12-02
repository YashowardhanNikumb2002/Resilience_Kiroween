"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  scheduleErrorText,
  SCHEDULE_LABELS as L,
} from "@/content/schedule-labels";
import { LABELS } from "@/content/standard-texts";
import {
  availabilityLines,
  preselectTasks,
  type AvailabilitySlot,
} from "@/lib/schedule";
import { postSchedule } from "./postSchedule";
/**
 * The owner's shift editor (task 3.11, R19.2, R19.5). Each caregiver's availability and limits show
 * beside their name. Tasks with a time in the shift are picked for a new shift, and the picks
 * follow the times until the owner changes one. Saving writes the shift, then its tasks; both are
 * owner only and audited in the database. On an error everything typed stays.
 */
type Member = {
  id: string;
  name: string;
  role: string;
  slots: AvailabilitySlot[];
  limits: string | null;
};
type PlanTask = {
  id: string;
  name: string;
  due_time: string | null;
  time_group: "morning" | "afternoon" | "evening" | "named_shift";
  is_medication_related: boolean;
};
export function ShiftEditor({
  circleId,
  shift,
  members,
  plan,
  selected,
  defaultDate,
}: {
  circleId: string;
  shift: {
    id: string;
    version: number;
    date: string;
    start: string;
    end: string;
    label: string | null;
    caregiverIds: string[];
  } | null;
  members: Member[];
  plan: PlanTask[];
  selected: string[];
  defaultDate: string;
}) {
  const router = useRouter();
  const [date, setDate] = useState(shift?.date ?? defaultDate);
  const [start, setStart] = useState(shift?.start ?? "11:00");
  const [end, setEnd] = useState(shift?.end ?? "19:00");
  const [label, setLabel] = useState(shift?.label ?? "");
  const [who, setWho] = useState<string[]>(shift?.caregiverIds ?? []);
  const [tasks, setTasks] = useState<string[]>(
    shift ? selected : preselectTasks(plan, "11:00", "19:00"),
  );
  // A new shift's picks follow its times until the owner changes a pick (R19.5).
  const picked = useRef(Boolean(shift));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const times = (s: string, e: string) => {
    if (!picked.current && /^\d\d:\d\d$/.test(s) && /^\d\d:\d\d$/.test(e))
      setTasks(preselectTasks(plan, s, e));
  };
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  async function save() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = await postSchedule("/api/schedule/shifts", {
      circleId,
      shiftId: shift?.id ?? null,
      expectedVersion: shift?.version ?? null,
      date,
      start,
      end,
      label: label.trim() || null,
      caregiverIds: who,
      taskIds: tasks,
    });
    setBusy(false);
    if (!result.ok) {
      setError(scheduleErrorText(result.code));
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setMessage(L.saved);
    if (!shift) router.push(`/schedule/${result.data.id as string}`);
    else router.refresh();
  }

  const input =
    "min-h-11 min-w-0 rounded-lg border border-border bg-surface px-3";
  const roles = LABELS.role as Record<string, string>;
  return (
    <form
      className="card-surface flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <h2 className="text-xl font-bold text-primary">
        {shift ? L.editShift : L.newShift}
      </h2>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{L.date}</span>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={input}
          required
        />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-medium">{L.start}</span>
          <input
            type="time"
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              times(e.target.value, end);
            }}
            className={input}
            required
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{L.end}</span>
          <input
            type="time"
            value={end}
            onChange={(e) => {
              setEnd(e.target.value);
              times(start, e.target.value);
            }}
            className={input}
            required
          />
        </label>
      </div>
      <label className="flex flex-col gap-1">
        <span className="font-medium">{L.label}</span>
        <span className="text-sm text-muted">{L.labelHelp}</span>
        <input
          type="text"
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className={input}
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="font-bold">{L.caregivers}</legend>
        {members.map((m) => {
          const lines = availabilityLines(m.slots, L.dayNames);
          return (
            <div
              key={m.id}
              className="flex flex-col gap-1 rounded-2xl border border-border p-3"
            >
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={who.includes(m.id)}
                  onChange={() => setWho((w) => toggle(w, m.id))}
                  className="size-5 shrink-0"
                />
                <span className="font-semibold">
                  {m.name}
                  <span className="font-normal text-muted">
                    {" "}
                    · {roles[m.role] ?? m.role}
                  </span>
                </span>
              </label>
              <p className="text-sm">
                <span className="font-semibold">{L.availability}:</span>{" "}
                {lines.length ? lines.join("; ") : L.noAvailability}
              </p>
              {m.limits && (
                <p className="text-sm">
                  <span className="font-semibold">{L.limits}:</span> {m.limits}
                </p>
              )}
            </div>
          );
        })}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="font-bold">{L.tasks}</legend>
        <p className="text-sm text-muted">{L.tasksHelp}</p>
        {plan.map((t) => (
          <label
            key={t.id}
            className="flex min-h-11 cursor-pointer items-center gap-3"
          >
            <input
              type="checkbox"
              checked={tasks.includes(t.id)}
              onChange={() => {
                picked.current = true;
                setTasks((list) => toggle(list, t.id));
              }}
              className="size-5 shrink-0"
            />
            <span>
              {t.name}
              <span className="text-sm text-muted">
                {" "}
                · {t.due_time ? t.due_time.slice(0, 5) : L.noTime}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className="rounded-2xl bg-urgentbg p-3 text-urgent focus:outline-none"
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="font-semibold">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        aria-busy={busy}
        className="btn-primary"
      >
        {busy ? L.saving : L.save}
      </button>
    </form>
  );
}
