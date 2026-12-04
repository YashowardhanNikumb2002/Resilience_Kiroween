// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { STANDARD_TEXTS } from "@/content/standard-texts";
import { TASK_LABELS } from "@/content/task-labels";
import { MedicationUncertaintyNotice } from "./MedicationUncertaintyNotice";
import { DoseConcernPicker } from "./pickers";
afterEach(cleanup);
// Task 2.10 (R4.13, S-4). Fictional contacts.
const contacts = [
  { title: "Pharmacy", details: "555-0100" },
  { title: "Care team nurse", details: "555-0101" },
];
const LINE = STANDARD_TEXTS.medicationUncertainty.text;
// The words an instruction about a dose would use. None may appear in what the notice shows.
const ACTION_WORDS =
  /\b(take|give|skip|double|extra|make up|catch up|wait|later|should|must|try)\b/i;
// The same wiring as TaskEntrySheet: the notice shows once a concern is chosen.
function Harness() {
  const [v, setV] = useState<{ concern: boolean; kind: string | null }>({
    concern: false,
    kind: null,
  });
  return (
    <div>
      <DoseConcernPicker concern={v.concern} kind={v.kind} onChange={setV} />
      {v.concern ? <MedicationUncertaintyNotice contacts={contacts} /> : null}
    </div>
  );
}
describe("dose concern: the notice and the picker", () => {
  it("the standard line points to the care plan, the prescriber or the pharmacist", () => {
    expect(LINE).toMatch(/care plan/i);
    expect(LINE).toMatch(/prescriber or pharmacist/i);
  });
  it("shows nothing until a concern is chosen", () => {
    render(<Harness />);
    expect(screen.queryByRole("status")).toBeNull();
  });
  for (const [kind, label] of Object.entries(TASK_LABELS.doseConcern)) {
    it(`"${label}" shows the line and the care contacts, and nothing about what to do`, async () => {
      const user = userEvent.setup();
      render(<Harness />);
      await user.click(screen.getByRole("radio", { name: label }));
      const notice = screen.getByRole("status");
      expect(notice.textContent).toContain(LINE);
      expect(notice.textContent).toContain("Pharmacy: 555-0100");
      expect(notice.textContent).toContain("Care team nurse: 555-0101");
      expect(
        (screen.getByRole("radio", { name: label }) as HTMLInputElement)
          .checked,
        kind,
      ).toBe(true);
      const withoutLine = (notice.textContent ?? "")
        .replace(LINE, "")
        .replace(TASK_LABELS.medContactsTitle, "");
      expect(withoutLine).not.toMatch(ACTION_WORDS);
    });
  }
  it("the picker's own labels say what may have happened, not what to do", () => {
    for (const label of [
      TASK_LABELS.doseConcernTitle,
      TASK_LABELS.doseConcernNone,
      ...Object.values(TASK_LABELS.doseConcern),
    ])
      expect(label).not.toMatch(ACTION_WORDS);
  });
  it("with no care contact recorded, only the line shows", () => {
    render(<MedicationUncertaintyNotice contacts={[]} />);
    expect(screen.getByRole("status").textContent).toBe(LINE);
  });
});
