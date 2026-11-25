"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { UI_LABELS } from "@/content/ui-labels";

/**
 * Info point: an "i" button beside a feature that opens a short plain-language explanation (R17.5).
 *
 * Opens only on activation (tap, Enter or Space on a native button). It does not open on hover or on
 * bare focus. It stays open until the close button, a tap outside, or Escape. Escape only counts when
 * focus is on the button, inside the panel or on the page itself, not in another control. Focus returns
 * to the button after the close button or Escape. After a tap outside, focus stays where the person tapped,
 * unless it was inside the explanation, so the tap never steals focus from another control.
 *
 * `topic` names the feature in the button name, for example "the behavior bar".
 */
export function InfoPoint({
  topic,
  children,
}: {
  topic: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      // Leave Escape alone when focus is in some other control, such as a text field.
      const active = document.activeElement;
      const inside =
        buttonRef.current?.contains(active) ||
        panelRef.current?.contains(active);
      if (active && active !== document.body && !inside) return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      // Check the button and the panel, not their wrapper. The wrapper is as wide as the panel,
      // so a tap on the empty space beside the button must count as outside.
      const target = event.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div className="inline-flex flex-col items-start gap-2">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${UI_LABELS.infoPointButtonPrefix} ${topic}`}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-base font-semibold text-primary"
      >
        <span aria-hidden="true">i</span>
      </button>
      <div
        ref={panelRef}
        id={panelId}
        hidden={!open}
        className="w-full max-w-sm rounded-lg border border-border bg-surface p-3 text-sm text-ink"
      >
        <div className="break-words">{children}</div>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
          className="mt-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border px-3 font-medium text-primary"
        >
          {UI_LABELS.infoPointClose}
        </button>
      </div>
    </div>
  );
}
