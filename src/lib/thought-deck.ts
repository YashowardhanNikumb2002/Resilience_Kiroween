import type { Thought } from "@/content/thoughts";

/**
 * The per-device deck for the thought for today (task 3.13, R5.17, R5.18). It lives in the
 * browser, not in the database, and holds only line numbers and shift ids: no patient data, no
 * counts shown to anyone, no streaks. A line is not repeated on this device until every approved
 * line has been shown, then a new deck starts. Only lines marked "approved" are drawn, and with
 * none the thought is simply not shown.
 */
export type DeckState = {
  /** Line ids already shown in this deck. */
  shown: number[];
  /** The line chosen for the shift now open, so a reload shows the same one. */
  current: { shiftId: string; id: number } | null;
  /** Shift ids the caregiver hid the thought for (newest last, kept short). */
  dismissed: string[];
};
export const EMPTY_DECK: DeckState = {
  shown: [],
  current: null,
  dismissed: [],
};
const MAX_DISMISSED = 60;

export const approvedOf = (bank: readonly Thought[]): Thought[] =>
  bank.filter((t) => t.status === "approved");

/** Reads what was stored. Anything unexpected gives an empty deck. */
export function parseDeck(raw: string | null): DeckState {
  if (!raw) return EMPTY_DECK;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return EMPTY_DECK;
    const o = v as Record<string, unknown>;
    const ids = (a: unknown): number[] =>
      Array.isArray(a) ? a.filter((x): x is number => Number.isInteger(x)) : [];
    const cur = o.current as Record<string, unknown> | null | undefined;
    return {
      shown: ids(o.shown),
      current:
        cur && typeof cur.shiftId === "string" && Number.isInteger(cur.id)
          ? { shiftId: cur.shiftId, id: cur.id as number }
          : null,
      dismissed: Array.isArray(o.dismissed)
        ? o.dismissed.filter((x): x is string => typeof x === "string")
        : [],
    };
  } catch {
    return EMPTY_DECK;
  }
}

/**
 * The line for this shift. The same shift gets the same line again. A new shift gets a line not
 * yet shown in this deck; when every approved line has been shown, a new deck starts and the
 * line just shown is not drawn again straight away. `random` returns a number from 0 up to 1.
 */
export function thoughtForShift(
  bank: readonly Thought[],
  state: DeckState,
  shiftId: string,
  random: () => number = Math.random,
): { thought: Thought | null; state: DeckState } {
  const approved = approvedOf(bank);
  if (approved.length === 0) return { thought: null, state };
  if (state.current?.shiftId === shiftId) {
    const same = approved.find((t) => t.id === state.current?.id);
    if (same) return { thought: same, state };
  }
  const approvedIds = new Set(approved.map((t) => t.id));
  let shown = state.shown.filter((id) => approvedIds.has(id));
  let pool = approved.filter((t) => !shown.includes(t.id));
  if (pool.length === 0) {
    // A new deck. Do not open it with the line that closed the last one.
    const last = shown[shown.length - 1];
    shown = [];
    pool =
      approved.length > 1 ? approved.filter((t) => t.id !== last) : approved;
  }
  const pick =
    pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  return {
    thought: pick,
    state: {
      ...state,
      shown: [...shown, pick.id],
      current: { shiftId, id: pick.id },
    },
  };
}

export const isDismissed = (state: DeckState, shiftId: string): boolean =>
  state.dismissed.includes(shiftId);

export const dismissForShift = (
  state: DeckState,
  shiftId: string,
): DeckState => ({
  ...state,
  dismissed: [...state.dismissed.filter((s) => s !== shiftId), shiftId].slice(
    -MAX_DISMISSED,
  ),
});
