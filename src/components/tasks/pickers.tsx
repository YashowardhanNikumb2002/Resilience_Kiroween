"use client";
import { TASK_LABELS } from "@/content/task-labels";
/** A group of radio buttons. Each option is at least 44 px tall (NFR, A-3). */
function RadioGroup({
  legend,
  name,
  options,
  value,
  onChange,
  help,
}: {
  legend: string;
  name: string;
  options: { key: string; label: string; help?: string }[];
  value: string | null;
  onChange: (key: string) => void;
  help?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">{legend}</legend>
      {help ? <p className="text-muted">{help}</p> : null}
      {options.map((o) => (
        <label
          key={o.key}
          className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border-2 border-primary/30 p-2 has-[:checked]:border-primary has-[:checked]:bg-primary/10"
        >
          <input
            type="radio"
            name={name}
            value={o.key}
            checked={value === o.key}
            onChange={() => onChange(o.key)}
            className="mt-1 size-5 shrink-0"
          />
          <span>
            <span className="block font-medium">{o.label}</span>
            {o.help ? <span className="block text-muted">{o.help}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
export function StatusPicker(props: {
  options: { key: string; label: string }[];
  value: string | null;
  onChange: (key: string) => void;
}) {
  return (
    <RadioGroup legend={TASK_LABELS.sheetStatus} name="status" {...props} />
  );
}
/** Shown only for completed and needs follow-up (R4.6, R4.7). "Not recorded" never blocks a save. */
export function SupportLevelPicker(props: {
  options: { key: string; label: string; help?: string }[];
  value: string | null;
  onChange: (key: string | null) => void;
}) {
  return (
    <RadioGroup
      legend={TASK_LABELS.sheetSupport}
      name="supportLevel"
      help={TASK_LABELS.supportHint}
      options={[
        ...props.options,
        { key: "", label: TASK_LABELS.supportNotRecorded },
      ]}
      value={props.value ?? ""}
      onChange={(k) => props.onChange(k === "" ? null : k)}
    />
  );
}
export function MedicationEntryTypePicker(props: {
  options: { key: string; label: string }[];
  value: string | null;
  onChange: (key: string) => void;
}) {
  return (
    <RadioGroup
      legend={TASK_LABELS.sheetMedType}
      name="medEntryType"
      {...props}
    />
  );
}
/**
 * A dose concern (R4.13, task 2.10): none, or one of unsure, missed or given twice. One choice,
 * so radio buttons, and "No concern about a dose" clears it (review on #129). Choosing a kind
 * shows the medication notice; nothing here marks a dose as given or suggests an action.
 */
export function DoseConcernPicker({
  concern,
  kind,
  onChange,
}: {
  concern: boolean;
  kind: string | null;
  onChange: (next: { concern: boolean; kind: string | null }) => void;
}) {
  return (
    <RadioGroup
      legend={TASK_LABELS.doseConcernTitle}
      name="doseConcern"
      options={[
        { key: "none", label: TASK_LABELS.doseConcernNone },
        ...Object.entries(TASK_LABELS.doseConcern).map(([key, label]) => ({
          key,
          label,
        })),
      ]}
      // A concern saved before the kind was stored reads as "unsure".
      value={concern ? (kind ?? "unsure") : "none"}
      onChange={(key) =>
        onChange(
          key === "none"
            ? { concern: false, kind: null }
            : { concern: true, kind: key },
        )
      }
    />
  );
}
/** "What got in the way?" (R4.15). At most three choices, all optional. */
export function NotDoneChoices({
  options,
  value,
  onChange,
}: {
  options: { key: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const full = value.length >= 3;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-bold">{TASK_LABELS.sheetNotDone}</legend>
      {options.map((o) => {
        const checked = value.includes(o.key);
        return (
          <label
            key={o.key}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-2 border-primary/30 p-2 has-[:checked]:border-primary has-[:checked]:bg-primary/10"
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={!checked && full}
              onChange={() =>
                onChange(
                  checked
                    ? value.filter((v) => v !== o.key)
                    : [...value, o.key],
                )
              }
              className="size-5 shrink-0"
            />
            <span className="font-medium">{o.label}</span>
          </label>
        );
      })}
      {full ? <p className="text-muted">{TASK_LABELS.tooMany}</p> : null}
    </fieldset>
  );
}
