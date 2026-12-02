import { describe, expect, it } from "vitest";
import {
  ESSENTIAL_SECTIONS,
  INTAKE_SECTION_KEYS,
  type IntakeSectionKey,
} from "@/content/intake-labels";
import {
  laterSectionWaiting,
  stepOneSectionClosed,
  stepOneSent,
} from "./intake-essentials";

type Status = "not_started" | "in_progress" | "submitted" | "reviewed";
const forms = (statuses: Partial<Record<IntakeSectionKey, Status>> = {}) =>
  Object.fromEntries(
    INTAKE_SECTION_KEYS.map((k) => [
      k,
      { status: statuses[k] ?? "not_started", answers: {} },
    ]),
  ) as Record<
    IntakeSectionKey,
    { status: Status; answers: Record<string, unknown> }
  >;
const allStepOne = (status: Status) =>
  Object.fromEntries(ESSENTIAL_SECTIONS.map((k) => [k, status]));
const later = INTAKE_SECTION_KEYS.filter(
  (k) => !ESSENTIAL_SECTIONS.includes(k),
);

// The step 1 redirect on the section page and the hidden Edit links in the summary (task 2.9,
// review on #121) both come from stepOneSectionClosed().
describe("step 1 closes once it is sent (task 2.9)", () => {
  it("every step 1 section is closed once all four are submitted or reviewed", () => {
    for (const status of ["submitted", "reviewed"] as Status[]) {
      const f = forms(allStepOne(status));
      expect(stepOneSent(f)).toBe(true);
      for (const k of ESSENTIAL_SECTIONS)
        expect(stepOneSectionClosed(f, k), `${status} ${k}`).toBe(true);
    }
  });

  it("a mix of submitted and reviewed still counts as sent", () => {
    const f = forms({
      identity_connection: "reviewed",
      daily_support: "submitted",
      hearing_vision: "reviewed",
      stressful_situations: "submitted",
    });
    expect(stepOneSectionClosed(f, "daily_support")).toBe(true);
  });

  it("nothing closes while any step 1 section is not sent", () => {
    for (const open of ["not_started", "in_progress"] as Status[])
      for (const k of ESSENTIAL_SECTIONS) {
        const f = forms({ ...allStepOne("submitted"), [k]: open });
        expect(stepOneSent(f), `${k} ${open}`).toBe(false);
        for (const s of ESSENTIAL_SECTIONS)
          expect(stepOneSectionClosed(f, s), `${k} ${open} -> ${s}`).toBe(
            false,
          );
      }
  });

  it("step 2 sections are never closed, even after step 1 is sent", () => {
    const f = forms(allStepOne("submitted"));
    for (const k of later) expect(stepOneSectionClosed(f, k), k).toBe(false);
    const allSent = forms(
      Object.fromEntries(INTAKE_SECTION_KEYS.map((k) => [k, "submitted"])),
    );
    for (const k of later)
      expect(stepOneSectionClosed(allSent, k), k).toBe(false);
  });
});

// R15.11: the Later step opens only after step 1 is sent (review on #113).
describe("step 2 waits for step 1 (R15.11)", () => {
  it("every Later section waits while any step 1 section is not sent", () => {
    const f = forms({
      ...allStepOne("submitted"),
      hearing_vision: "in_progress",
    });
    for (const k of later) expect(laterSectionWaiting(f, k), k).toBe(true);
    for (const k of later)
      expect(laterSectionWaiting(forms(), k), k).toBe(true);
  });
  it("Later sections open once step 1 is sent, and step 1 sections never wait", () => {
    const f = forms(allStepOne("reviewed"));
    for (const k of later) expect(laterSectionWaiting(f, k), k).toBe(false);
    for (const k of ESSENTIAL_SECTIONS) {
      expect(laterSectionWaiting(f, k), k).toBe(false);
      expect(laterSectionWaiting(forms(), k), k).toBe(false);
    }
  });
});
