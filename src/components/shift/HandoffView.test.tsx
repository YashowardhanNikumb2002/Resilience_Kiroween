// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { HANDOFF_LABELS, SHIFT_LABELS } from "@/content/shift-labels";
import { LABELS, STANDARD_TEXTS } from "@/content/standard-texts";
import type { Handoff } from "@/server/shift-start";
import { formatters } from "./format";
import { HandoffView } from "./HandoffView";
afterEach(cleanup);
// Task 3.10 (J3) and 3.12 (R16.5): what the next caregiver reads in the submitted handoff.
const fmt = formatters("America/New_York");
const base: Handoff = {
  id: "h1",
  author_id: "u1",
  submitted_at: "2026-11-25T22:00:00Z",
  view: "full",
  next_shift_priorities: null,
  items: [
    {
      task_name: "Bath",
      status: "declined",
      support_level: null,
      is_medication_related: false,
      not_done_choices: ["tired"],
    },
    {
      task_name: "Morning medicines",
      status: "postponed",
      support_level: null,
      is_medication_related: true,
      not_done_choices: null,
    },
  ],
  signoff: {
    note: "Offer the bath again tomorrow.",
    signed_initials: "RB",
    signed_at: "2026-11-25T22:00:00Z",
    author_id: "u1",
    added: [
      {
        task_name: "Morning medicines",
        status: "postponed",
        is_medication_related: true,
        not_done_choices: null,
      },
    ],
    not_added: [
      {
        task_name: "Bath",
        status: "declined",
        is_medication_related: false,
        not_done_choices: ["tired"],
      },
    ],
    prep: {
      status: "done",
      completed_at: "2026-11-25T21:55:00Z",
      lead_minutes: 10,
    },
  },
};
const view = (h: Handoff) =>
  render(
    <HandoffView handoff={h} names={new Map([["u1", "Ruth"]])} fmt={fmt} />,
  );
describe("the submitted handoff as the next caregiver reads it", () => {
  it("shows the declined bath as declined, with no support level", () => {
    view(base);
    const bath = screen.getByText("Bath", { selector: ".rounded-2xl p" });
    const card = bath.closest("li") as HTMLElement;
    expect(card.textContent).toContain(LABELS.taskStatus.declined);
    expect(card.textContent).not.toContain(HANDOFF_LABELS.supportLevel);
    expect(card.textContent).not.toMatch(/failed|refused|missed|overdue/i);
  });
  it("shows a medication carry-over as a check with the care-plan line, never as 'give later'", () => {
    view(base);
    const added = screen.getByRole("heading", {
      name: HANDOFF_LABELS.addedHeading,
    }).parentElement as HTMLElement;
    expect(added.textContent).toContain(SHIFT_LABELS.kind.medication_check);
    expect(added.textContent).toContain(
      STANDARD_TEXTS.medicationUncertainty.text,
    );
    expect(document.body.textContent).not.toMatch(
      /give\\s+(it\\s+)?later|take\\s+(it\\s+)?later|later dose/i,
    );
  });
  it("shows the preparation task as done, not needed today or not done yet, and nothing when there is none", () => {
    for (const status of ["done", "not_needed", "pending"] as const) {
      const { unmount } = view({
        ...base,
        signoff: {
          ...base.signoff!,
          prep: { status, completed_at: null, lead_minutes: 10 },
        },
      });
      expect(
        screen.getByRole("heading", { name: HANDOFF_LABELS.prepHeading }),
      ).toBeTruthy();
      expect(
        screen.getByText(HANDOFF_LABELS.prepStatus[status], {
          selector: "p",
        }),
      ).toBeTruthy();
      unmount();
    }
    view({ ...base, signoff: { ...base.signoff!, prep: null } });
    expect(
      screen.queryByRole("heading", { name: HANDOFF_LABELS.prepHeading }),
    ).toBeNull();
  });
});
