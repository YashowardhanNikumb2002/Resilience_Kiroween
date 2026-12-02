"use client";
import { useEffect, useState } from "react";
import { HANDOFF_LABELS } from "@/content/shift-labels";
/**
 * After "Sign and submit", the page swaps to the submitted view. This moves the focus to its
 * heading and announces it, so the person is not left on a button that has gone (review on #83,
 * M5, WCAG 2.4.3 and 4.1.3). It acts only right after this person submitted, never on a later visit.
 */
export const SUBMITTED_KEY = "handoff:submitted";
export function SubmittedFocus({
  shiftId,
  headingId,
}: {
  shiftId: string;
  headingId: string;
}) {
  const [announce, setAnnounce] = useState(false);
  useEffect(() => {
    let just = false;
    try {
      just = window.sessionStorage.getItem(SUBMITTED_KEY) === shiftId;
    } catch {
      /* storage blocked: nothing to do */
    }
    if (!just) return;
    // The marker is removed only when this runs to the end, so a repeated effect still works.
    const t = setTimeout(() => {
      try {
        window.sessionStorage.removeItem(SUBMITTED_KEY);
      } catch {
        /* ignore */
      }
      document.getElementById(headingId)?.focus();
      setAnnounce(true);
    }, 50);
    return () => clearTimeout(t);
  }, [shiftId, headingId]);
  return (
    <p role="status" className="sr-only">
      {announce ? HANDOFF_LABELS.submittedFocus : ""}
    </p>
  );
}
