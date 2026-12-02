import { describe, expect, it } from "vitest";
import { todayReminders } from "./today-reminders";

// The order of the setup reminders on Today (task 2.9, review on #121; Suchith 2026-12-01).
describe("setup reminders on Today", () => {
  it('shows "Finish setting up" before "Add your availability" when both apply', () => {
    expect(
      todayReminders({ stepTwoOpen: true, needsAvailability: true }),
    ).toEqual(["finishSetup", "availability"]);
  });

  it("shows each one only when it applies", () => {
    expect(
      todayReminders({ stepTwoOpen: true, needsAvailability: false }),
    ).toEqual(["finishSetup"]);
    expect(
      todayReminders({ stepTwoOpen: false, needsAvailability: true }),
    ).toEqual(["availability"]);
    expect(
      todayReminders({ stepTwoOpen: false, needsAvailability: false }),
    ).toEqual([]);
  });
});
