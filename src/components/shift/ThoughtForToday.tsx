"use client";
import { useState } from "react";
import { THOUGHTS, THOUGHT_LABELS, type Thought } from "@/content/thoughts";
import {
  dismissForShift,
  isDismissed,
  parseDeck,
  thoughtForShift,
} from "@/lib/thought-deck";

const KEY = "resilience.thought-deck.v1";

/**
 * One fixed, approved line below everything the shift start screen shows first (task 3.13,
 * R5.16 to R5.18). It is not a Recorded, Pattern noticed or Suggestion item, so it carries none
 * of those labels. The caregiver can hide it for this shift; that is remembered on this device
 * only. Nothing is sent anywhere. If the browser cannot store the deck, a line still shows.
 */
function choose(shiftId: string): Thought | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // No storage (a private window): a line still shows, without a deck.
  }
  const deck = parseDeck(raw);
  if (isDismissed(deck, shiftId)) return null;
  const picked = thoughtForShift(THOUGHTS, deck, shiftId);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(picked.state));
  } catch {
    // Ignore: see above.
  }
  return picked.thought;
}

/** Browser only: the screen loads it with ThoughtForTodayClient, so it never runs on the server. */
export function ThoughtForToday({ shiftId }: { shiftId: string }) {
  const [thought, setThought] = useState<Thought | null>(() => choose(shiftId));
  if (!thought) return null;
  function hide() {
    try {
      const deck = parseDeck(window.localStorage.getItem(KEY));
      window.localStorage.setItem(
        KEY,
        JSON.stringify(dismissForShift(deck, shiftId)),
      );
    } catch {
      // Hidden for now even if it cannot be remembered.
    }
    setThought(null);
    // The button is gone, so move focus to the shift status line (it takes focus, task 3.6).
    document.getElementById("shift-status")?.focus();
  }
  return (
    <section
      className="card-surface flex flex-col gap-2"
      aria-labelledby="thought-heading"
    >
      <h2 id="thought-heading" className="text-lg font-bold text-primary">
        {THOUGHT_LABELS.heading}
      </h2>
      <p className="text-lg">{thought.text}</p>
      <button
        type="button"
        onClick={hide}
        className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
      >
        {THOUGHT_LABELS.dismiss}
      </button>
    </section>
  );
}
