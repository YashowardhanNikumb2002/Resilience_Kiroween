"use client";

import { TextField } from "@/components/auth/TextField";
import { RoleSelect } from "@/components/owner/RoleSelect";
import {
  RECOMMENDATION_LABELS as L,
  RECOMMENDATION_TIME_GROUPS,
} from "@/content/recommendation-labels";

/** When a confirmed item happens in the plan (R13.4, G22). Strings, "" when empty. */
export type ScheduleValues = {
  group: string;
  shift: string;
  time: string;
  from: string;
  to: string;
};

export const EMPTY_SCHEDULE: ScheduleValues = {
  group: "",
  shift: "",
  time: "",
  from: "",
  to: "",
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The messages to show, by field. Empty when the schedule can be sent. */
export function scheduleProblems(v: ScheduleValues): Record<string, string> {
  const next: Record<string, string> = {};
  if (!v.group) next.group = L.timeRequired;
  if (v.group === "named_shift" && v.shift.trim() === "")
    next.shift = L.shiftRequired;
  if (v.time !== "" && !TIME.test(v.time)) next.time = L.timeInvalid;
  if (v.from && v.to && v.to < v.from) next.to = L.datesInvalid;
  return next;
}

/** The schedule part of a request body. */
export function scheduleBody(v: ScheduleValues) {
  return {
    timeGroup: v.group,
    shiftLabel: v.group === "named_shift" ? v.shift : null,
    dueTime: v.time === "" ? null : v.time,
    validFrom: v.from === "" ? null : v.from,
    validTo: v.to === "" ? null : v.to,
  };
}

const dateInput =
  "min-h-11 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3";

export function ScheduleFields({
  idBase,
  value,
  onChange,
  problems,
  today,
}: {
  idBase: string;
  value: ScheduleValues;
  onChange: (next: ScheduleValues) => void;
  problems: Record<string, string>;
  today: string;
}) {
  const set = (patch: Partial<ScheduleValues>) =>
    onChange({ ...value, ...patch });
  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-group`} className="font-medium">
          {L.timeGroupLabel}
        </label>
        <RoleSelect
          id={`${idBase}-group`}
          value={value.group}
          aria-invalid={problems.group ? true : undefined}
          aria-describedby={
            problems.group ? `${idBase}-group-error` : undefined
          }
          onChange={(e) => set({ group: e.target.value })}
        >
          <option value="" disabled>
            {L.chooseTimeGroup}
          </option>
          {RECOMMENDATION_TIME_GROUPS.map((g) => (
            <option key={g} value={g}>
              {L.timeGroups[g]}
            </option>
          ))}
        </RoleSelect>
        {problems.group && (
          <span id={`${idBase}-group-error`} className="text-base text-urgent">
            {problems.group}
          </span>
        )}
      </div>
      {value.group === "named_shift" && (
        <TextField
          id={`${idBase}-shift`}
          label={L.shiftLabel}
          value={value.shift}
          maxLength={60}
          error={problems.shift}
          autoComplete="off"
          onChange={(e) => set({ shift: e.target.value })}
        />
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-time`} className="font-medium">
          {L.dueTimeLabel}
        </label>
        <input
          id={`${idBase}-time`}
          type="time"
          value={value.time}
          aria-invalid={problems.time ? true : undefined}
          aria-describedby={problems.time ? `${idBase}-time-error` : undefined}
          onChange={(e) => set({ time: e.target.value })}
          className={dateInput}
        />
        {problems.time && (
          <span id={`${idBase}-time-error`} className="text-base text-urgent">
            {problems.time}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-from`} className="font-medium">
          {L.fromLabel}
        </label>
        <span id={`${idBase}-from-help`} className="text-base text-muted">
          {L.fromHelp}
        </span>
        <input
          id={`${idBase}-from`}
          aria-describedby={`${idBase}-from-help`}
          type="date"
          min={today}
          value={value.from}
          onChange={(e) => set({ from: e.target.value })}
          className={dateInput}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idBase}-to`} className="font-medium">
          {L.toLabel}
        </label>
        <span id={`${idBase}-to-help`} className="text-base text-muted">
          {L.toHelp}
        </span>
        <input
          id={`${idBase}-to`}
          aria-describedby={
            problems.to
              ? `${idBase}-to-help ${idBase}-to-error`
              : `${idBase}-to-help`
          }
          type="date"
          min={value.from || today}
          value={value.to}
          aria-invalid={problems.to ? true : undefined}
          onChange={(e) => set({ to: e.target.value })}
          className={dateInput}
        />
        {problems.to && (
          <span id={`${idBase}-to-error`} className="text-base text-urgent">
            {problems.to}
          </span>
        )}
      </div>
    </>
  );
}
/** The schedule fields in screen order, for moving focus to the first one with a problem. */
export const scheduleFieldIds = (idBase: string) => [
  { key: "group", id: `${idBase}-group` },
  { key: "shift", id: `${idBase}-shift` },
  { key: "time", id: `${idBase}-time` },
  { key: "to", id: `${idBase}-to` },
];
/**
 * After a check finds problems, focus moves to the first field with one, so a keyboard or screen
 * reader user lands on it and hears its message (review on #114).
 */
export function focusFirstProblem(
  problems: Record<string, string>,
  fields: { key: string; id: string }[],
) {
  const first = fields.find((f) => problems[f.key]);
  if (first)
    requestAnimationFrame(() => document.getElementById(first.id)?.focus());
}
