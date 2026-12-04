"use client";
import { RoleSelect } from "@/components/owner/RoleSelect";
import { ROUTINE_LABELS as L } from "@/content/routine-labels";
import {
  CATEGORIES,
  MAX_DETAILS,
  TIME_GROUPS,
  type Category,
  type RoutineTaskInput,
  type TaskProblem,
  type TimeGroup,
} from "@/lib/routine-input";
export const routineInput =
  "min-h-11 w-full surface-tint rounded-xl border-2 border-primary/30 px-3 py-2 shadow-sm focus-visible:border-primary";
const input = routineInput;
/**
 * The fields of one routine task (R4.1). Shared by the routine editor and the "Add a task" sheet
 * on Tasks, so both ask the same questions and follow the same rules: a medication task has no
 * time (S-4), and the name carries no medication information.
 */
export function RoutineTaskFields({
  row,
  problem: p,
  onChange,
  idPrefix,
  withDetails = false,
}: {
  row: RoutineTaskInput;
  problem: TaskProblem | undefined;
  onChange: (patch: Partial<RoutineTaskInput>) => void;
  /** Prefix for the field ids. The name field's id is `${idPrefix}-name`. */
  idPrefix: string;
  /** Show the extra details field. The routine editor only: a task request has no details. */
  withDetails?: boolean;
}) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idPrefix}-name`} className="font-medium">
          {L.name}
        </label>
        <input
          id={`${idPrefix}-name`}
          aria-describedby={`${idPrefix}-name-help`}
          value={row.name}
          maxLength={120}
          onChange={(e) => onChange({ name: e.target.value })}
          aria-invalid={p === "name_required" || p === "name_too_long"}
          className={input}
        />
        <p id={`${idPrefix}-name-help`} className="text-base text-muted">
          {L.nameHelp}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idPrefix}-group`} className="font-medium">
          {L.timeGroup}
        </label>
        <RoleSelect
          id={`${idPrefix}-group`}
          value={row.timeGroup}
          onChange={(e) =>
            onChange({
              timeGroup: e.target.value as TimeGroup,
              shiftLabel:
                e.target.value === "named_shift"
                  ? (row.shiftLabel ?? "")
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
      {row.timeGroup === "named_shift" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-shift`} className="font-medium">
            {L.shiftLabel}
          </label>
          <input
            id={`${idPrefix}-shift`}
            value={row.shiftLabel ?? ""}
            maxLength={60}
            onChange={(e) => onChange({ shiftLabel: e.target.value })}
            className={input}
          />
        </div>
      ) : null}
      {row.isMedicationRelated ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-time`} className="font-medium">
            {L.dueTime}
          </label>
          <input
            id={`${idPrefix}-time`}
            type="time"
            value={row.dueTime ?? ""}
            onChange={(e) => onChange({ dueTime: e.target.value || null })}
            className={input}
          />
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${idPrefix}-category`} className="font-medium">
          {L.category}
        </label>
        <RoleSelect
          id={`${idPrefix}-category`}
          value={row.category}
          onChange={(e) => onChange({ category: e.target.value as Category })}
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
          checked={row.isMedicationRelated}
          onChange={(e) =>
            onChange({
              isMedicationRelated: e.target.checked,
              // A medication task has no time (S-4).
              dueTime: e.target.checked ? null : row.dueTime,
            })
          }
          className="size-5 shrink-0"
        />
        <span className="font-medium">{L.medication}</span>
      </label>
      {row.isMedicationRelated ? (
        <p className="text-muted">{L.medicationHelp}</p>
      ) : null}
      {/* A medication task has no extra details (S-4, review on #3). The typed text stays on the
          screen in case the switch was a slip, but it is not sent. */}
      {withDetails ? (
        row.isMedicationRelated ? (
          row.details ? (
            <p className="text-muted">{L.detailsMedicationNote}</p>
          ) : null
        ) : (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${idPrefix}-details`} className="font-medium">
              {L.details}
            </label>
            <span id={`${idPrefix}-details-help`} className="text-muted">
              {L.detailsHelp}
            </span>
            <textarea
              id={`${idPrefix}-details`}
              value={row.details ?? ""}
              maxLength={MAX_DETAILS}
              rows={3}
              aria-describedby={`${idPrefix}-details-help`}
              aria-invalid={p === "details_too_long"}
              onChange={(e) => onChange({ details: e.target.value || null })}
              className={`${input} min-h-20`}
            />
          </div>
        )
      ) : null}
      {p ? (
        <p role="alert" className="font-semibold text-urgent">
          {L.problems[p]}
        </p>
      ) : null}
    </>
  );
}
