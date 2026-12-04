"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  INFO_POINT_TOPICS,
  UI_LABELS,
  type InfoPointTopic,
} from "@/content/ui-labels";

/**
 * Info point: an "i" button beside a feature that opens a short plain-language explanation (R17.5).
 *
 * Opens only on activation (tap, Enter or Space on a native button). It does not open on hover or on
 * bare focus. It stays open until the close button, a tap outside (on release, so a scroll does not close it), or Escape. Escape only counts when
 * focus is on the button, inside the panel or on the page itself, not in another control. Focus returns
 * to the button after the close button, Escape or a tap outside. After a tap outside, focus stays on the
 * control the person tapped, such as a text field, so the tap never steals focus from another control.
 * When the tap lands on something that cannot take focus and focus would be lost (on the page itself, or
 * inside the explanation that just closed), focus goes back to the button.
 *
 * `topic` is a key of `INFO_POINT_TOPICS` in `src/content/ui-labels.ts`. It names the feature in the
 * button name, for example "More about the behavior bar".
 *
 * `variant="quiet"` is for a header: a small outlined "i" with no fill, and the explanation opens as a
 * popover under the button, so the button stays in line with the text beside it. The popover is placed
 * against the nearest positioned ancestor, so give that ancestor `relative` and center the button in it.
 * `variant="compact"` keeps the default look with a smaller visible circle (28 px) inside the 44 by 44 px
 * button, for lists such as the join screen. Its explanation opens as a small popover (16 rem) under the button, aligned to its right edge,
 * so the row does not move.
 * The button stays 44 by 44 px in every variant.
 */
export function InfoPoint({
  topic,
  variant = "default",
  children,
}: {
  topic: InfoPointTopic;
  variant?: "default" | "quiet" | "compact";
  children: ReactNode;
}) {
  const quiet = variant === "quiet";
  const compact = variant === "compact";
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // The focus check runs one tick after a tap outside, after the panel has closed, so it must
  // outlive the closing. It is cleared only when the info point unmounts (review on #52).
  const focusTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(
    () => () => {
      if (focusTimer.current !== undefined) clearTimeout(focusTimer.current);
    },
    [],
  );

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
    // A tap outside closes the panel on release, not on press. When a finger starts a scroll the
    // browser cancels the pointer, so no release arrives and the panel stays open. A press that
    // began inside the button or panel never closes it, even if it ends outside.
    let pressedOutside = false;
    function isOutside(target: EventTarget | null) {
      // Check the button and the panel, not their wrapper. The wrapper is as wide as the panel,
      // so a tap on the empty space beside the button must count as outside.
      const node = target as Node;
      return !(
        buttonRef.current?.contains(node) || panelRef.current?.contains(node)
      );
    }
    function onPointerDown(event: PointerEvent) {
      pressedOutside = isOutside(event.target);
    }
    function onPointerUp(event: PointerEvent) {
      if (pressedOutside && isOutside(event.target)) {
        setOpen(false);
        // For a touch, the browser moves focus after the pointer is released (with the mouse events
        // it sends next), so look at focus one tick later, when it has settled.
        if (focusTimer.current !== undefined) clearTimeout(focusTimer.current);
        focusTimer.current = setTimeout(() => {
          const active = document.activeElement;
          if (
            !active ||
            active === document.body ||
            panelRef.current?.contains(active)
          ) {
            buttonRef.current?.focus();
          }
        }, 0);
      }
      pressedOutside = false;
    }
    function onPointerCancel() {
      pressedOutside = false;
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", onPointerCancel);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [open]);

  return (
    <div
      className={
        compact
          ? "relative inline-flex max-w-full min-w-0 flex-col items-end"
          : "inline-flex max-w-full min-w-0 flex-col items-start gap-2"
      }
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${UI_LABELS.infoPointButtonPrefix} ${INFO_POINT_TOPICS[topic]}`}
        onClick={() => setOpen((value) => !value)}
        className={
          quiet || compact
            ? "inline-flex size-11 items-center justify-center rounded-full border-0 bg-transparent text-base font-semibold text-primary"
            : "inline-flex size-11 items-center justify-center rounded-full border border-border bg-surface text-base font-semibold text-primary"
        }
      >
        <span
          aria-hidden="true"
          className={
            quiet
              ? "inline-flex size-6 items-center justify-center rounded-full border border-border text-sm font-semibold text-muted"
              : compact
                ? "inline-flex size-7 items-center justify-center rounded-full border border-border bg-surface text-sm font-semibold text-primary"
                : undefined
          }
        >
          i
        </span>
      </button>
      <div
        ref={panelRef}
        id={panelId}
        hidden={!open}
        className={
          quiet
            ? "absolute top-full left-1/2 z-20 mt-1 w-[min(22rem,calc(100vw-2rem))] min-w-0 -translate-x-1/2 rounded-lg border border-border bg-surface p-3 text-sm text-ink shadow-card"
            : compact
              ? "absolute top-full right-0 z-20 mt-1 w-[min(16rem,calc(100vw-3rem))] rounded-lg border border-border bg-surface p-2 text-sm text-ink shadow-card"
              : "w-full max-w-sm min-w-0 rounded-lg border border-border bg-surface p-3 text-sm text-ink"
        }
      >
        <div className="[overflow-wrap:anywhere]">{children}</div>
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
