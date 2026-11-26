import type { InputHTMLAttributes, Ref } from "react";
import { AUTH_LABELS } from "@/content/ui-labels";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  /** Short help shown under the label. */
  help?: string;
  error?: string | null;
  inputRef?: Ref<HTMLInputElement>;
};

/** Labelled required text field with an error message tied to it (WCAG 2.2 AA, 44 px target). */
export function TextField({
  id,
  label,
  help,
  error,
  inputRef,
  ...input
}: Props) {
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {label}{" "}
        <span className="text-sm font-normal text-muted">
          ({AUTH_LABELS.requiredMark})
        </span>
      </label>
      {help && (
        <span id={helpId} className="text-sm text-muted">
          {help}
        </span>
      )}
      <input
        id={id}
        ref={inputRef}
        required
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [helpId, errorId].filter(Boolean).join(" ") || undefined
        }
        className="min-h-11 rounded-lg border border-border bg-surface px-3"
        {...input}
      />
      {error && (
        <span id={errorId} className="text-sm text-urgent">
          {error}
        </span>
      )}
    </div>
  );
}
