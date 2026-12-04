import { describe, expect, it } from "vitest";
import { normalizeInitials, shiftErrorText } from "./shift-labels";

describe("initials (review on #138)", () => {
  it("removes dots, spaces and hyphens, so J.R. signs as JR", () => {
    expect(normalizeInitials("J.R.")).toBe("JR");
    expect(normalizeInitials(" r b ")).toBe("rb");
    expect(normalizeInitials("A-M")).toBe("AM");
  });
  it("keeps anything else, so the screen can explain the letters rule", () => {
    expect(normalizeInitials("É2")).toBe("É2");
    expect(shiftErrorText("INITIALS_FORMAT")).toMatch(/A to Z/);
  });
});

// Task 3.10, done-when: "a medication task never reads as 'give later'" (S-4, R5.8, OD-27).
import {
  HANDOFF_LABELS,
  SHIFT_LABELS,
  SHIFT_ERRORS,
  statusHelpFor,
} from "./shift-labels";
import { LABELS, STANDARD_TEXTS } from "./standard-texts";
const GIVE_LATER =
  /give\s+(it\s+|them\s+|the\s+(dose|medic\w*|pill\w*)\s+)?(it\s+)?(later|again|now)|take\s+(it\s+|them\s+)?later|later\s+dose|catch\s*up\s+(on\s+)?(the\s+)?(dose|medic)|make\s+up\s+(the\s+)?dose|double\s+(the\s+)?dose|extra\s+dose|dose\s+later|medic\w*\s+later/i;
/** Every string a function-valued label can return, with sample arguments. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "function")
    try {
      return strings((value as (...a: string[]) => unknown)("A", "B", "C"));
    } catch {
      return [];
    }
  if (value && typeof value === "object")
    return Object.values(value).flatMap(strings);
  return [];
}
describe("a medication task never reads as 'give later' (task 3.10)", () => {
  const medicationStrings = [
    ...strings(HANDOFF_LABELS),
    ...strings(SHIFT_LABELS),
    ...strings(SHIFT_ERRORS),
    ...strings(LABELS.taskStatus),
    STANDARD_TEXTS.medicationUncertainty.text,
    ...["postponed", "not_attempted", "needs_follow_up", "declined"].flatMap(
      (s) => statusHelpFor(s, true) ?? [],
    ),
  ];
  it("the pattern catches the wordings it is meant to stop", () => {
    for (const bad of [
      "Give it later",
      "Give the dose later",
      "Take them later",
      "Give later",
      "Catch up on the dose",
      "Double the dose",
    ])
      expect(GIVE_LATER.test(bad), bad).toBe(true);
  });
  it("no screen text for the handoff, the start screen or the statuses says to give it later", () => {
    for (const text of medicationStrings)
      expect(GIVE_LATER.test(text), text).toBe(false);
    expect(medicationStrings.length).toBeGreaterThan(50);
  });
  it("a postponed medication task shows no 'moved to later' line, and the care-plan line is the one shown", () => {
    expect(statusHelpFor("postponed", true)).toBeNull();
    expect(statusHelpFor("postponed", false)).toBe("Moved to later.");
    expect(SHIFT_LABELS.kind.medication_check).toBe("Medication: check only");
    expect(STANDARD_TEXTS.medicationUncertainty.text).toMatch(/care plan/);
  });
});
