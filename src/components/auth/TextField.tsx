"use client";

import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type Ref,
} from "react";
import { AUTH_LABELS } from "@/content/ui-labels";
import { Button } from "@/components/ui/button";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  /** Short help shown under the label. */
  help?: string;
  error?: string | null;
  inputRef?: Ref<HTMLInputElement>;
  /**
   * For password fields: adds a Show or Hide button, with this accessible name
   * (for example "Show password"). The field is hidden again when the form is sent,
   * so browsers still save it as a password.
   */
  revealName?: string;
};

/** Labelled required text field with an error message tied to it (WCAG 2.2 AA, 44 px target). */
export function TextField({
  id,
  label,
  help,
  error,
  inputRef,
  revealName,
  ...input
}: Props) {
  const [shown, setShown] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = wrapper.current?.closest("form");
    if (!revealName || !form) return;
    const hide = () => setShown(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, [revealName]);
  const helpId = help ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div ref={wrapper} className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium">
        {label}{" "}
        <span className="text-base font-normal text-muted">
          ({AUTH_LABELS.requiredMark})
        </span>
      </label>
      {help && (
        <span id={helpId} className="text-base text-muted">
          {help}
        </span>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          ref={inputRef}
          required
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [helpId, errorId].filter(Boolean).join(" ") || undefined
          }
          className="min-h-11 min-w-0 flex-1 surface-tint rounded-xl border-2 border-primary/30 shadow-sm focus-visible:border-primary px-3"
          {...input}
          {...(revealName
            ? {
                type: shown ? "text" : "password",
                autoCapitalize: "none",
                autoCorrect: "off",
                spellCheck: false,
              }
            : {})}
        />
        {revealName && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShown((v) => !v)}
            aria-pressed={shown}
            aria-controls={id}
            aria-label={revealName}
            className="min-w-16 px-3 text-base"
          >
            {shown ? AUTH_LABELS.hidePassword : AUTH_LABELS.showPassword}
          </Button>
        )}
      </div>
      {error && (
        <span id={errorId} className="text-base text-urgent">
          {error}
        </span>
      )}
    </div>
  );
}
