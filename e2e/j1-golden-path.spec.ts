import { expect, test } from "@playwright/test";
import {
  SAFETY_LINE,
  onShiftNow,
  persona,
  personaByName,
  resetDemoData,
  signIn,
  startShift,
} from "./demo";

// J1, the golden path (requirements section 5, RD §15). Each step is a demo-video step too.
// Caregiver A is whoever has a seeded shift open now (Ruth by day), so the run works at any hour.
test.describe.configure({ mode: "serial" });
test.beforeAll(resetDemoData);

const NOTE = "E2E check: settled after tea. Please offer the walk again.";
let nextName = "";

test("J1 steps 1 to 8: caregiver A works a shift and signs the handoff", async ({
  page,
}) => {
  const a = onShiftNow();

  // 1. Caregiver A signs in and completes the orientation (R1).
  await signIn(page, a);

  // 2. Opens the profile and reads preferences and hearing accommodations (R3).
  await page.goto("/more/profile");
  await expect(page.getByText(/I like having a job to do/)).toBeVisible();
  await expect(page.getByText(/Hears less in his left ear/)).toBeVisible();

  // 3. Opens the Schedule, sees their own shift, starts it and sees the previous handoff (R19, R5.2).
  await page.goto("/schedule");
  await expect(page.getByText("Your shift").first()).toBeVisible();
  await startShift(page);
  await expect(
    page.getByRole("region", { name: "Last handoff" }),
  ).toBeVisible();

  // 4. Works the checklist: one task completed with a verbal cue (R4).
  await page.goto("/tasks");
  const taskButton = page
    .getByRole("main")
    .getByRole("button")
    .filter({ hasText: "Not recorded yet" })
    .filter({ hasNotText: "Medication-related" })
    .first();
  const taskName = (await taskButton.innerText()).split("\n")[0].trim();
  await taskButton.click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: "Completed" }).check();
  await sheet
    .getByRole("radio", { name: /^Verbal cue or reassurance/ })
    .check();
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page
      .getByRole("main")
      .getByRole("button")
      .filter({ hasText: taskName })
      .first(),
  ).toContainText("Completed");

  // 5. A hard moment: Log a moment and a moment button. The record is saved at once (R14.3, R6).
  await page.getByRole("button", { name: "Log a moment", exact: true }).click();
  const moment = page.getByRole("dialog");
  await moment.getByRole("button", { name: "No", exact: true }).click();
  await moment
    .getByRole("button", { name: "Distress during hygiene", exact: true })
    .click();
  await expect(
    moment.getByText("Saved as to finish.", { exact: false }),
  ).toBeVisible();

  // 6. Approved tips beside the record, with sources and uncertainty, below the safety notice (R7, R14.6).
  const tips = moment.getByText("Ideas to try", { exact: true });
  await expect(tips).toBeVisible();
  await expect(moment.getByText(/^Source:/).first()).toBeVisible();
  await expect(moment.getByText("How sure is this?")).toBeVisible();
  const notice = await moment.getByText(SAFETY_LINE).first().boundingBox();
  const tipsBox = await tips.boundingBox();
  expect(notice && tipsBox && notice.y < tipsBox.y).toBeTruthy();

  // 7. "I tried this" and how it went (R7.11, R14.17).
  await moment.getByRole("button", { name: "I tried this" }).first().click();
  await expect(moment.getByText("Did it help?")).toBeVisible();
  await moment.getByRole("radio", { name: "Calmer" }).check();
  await expect(moment.getByRole("radio", { name: "Calmer" })).toBeChecked();
  await moment
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();

  // 8. Time left and who works next (R16.7), then the shift summary, choices, note and initials
  //    (R5.4 to R5.8). One unfinished task is added to the next shift.
  await page.goto("/shift/handoff");
  await expect(page.getByText("Done this shift")).toBeVisible();
  await expect(page.getByText(taskName).first()).toBeVisible();
  await expect(page.getByText(/Distress during hygiene/).first()).toBeVisible();
  nextName =
    ((
      await page
        .getByText(/ is next, /)
        .first()
        .innerText()
    ).match(/^(\S+) is next/) ?? [])[1] ?? "";
  expect(nextName).not.toBe("");
  await page
    .getByRole("radio", { name: "Add to the next shift" })
    .first()
    .check();
  await page
    .getByRole("textbox", { name: /Note for the next caregiver/ })
    .fill(NOTE);
  await page.getByRole("textbox", { name: "Your initials" }).fill(a.initials);
  await page.getByRole("button", { name: "Sign and submit" }).click();
  await expect(page.getByText("Handoff submitted").first()).toBeVisible();
});

test("J1 step 9: caregiver B sees the handoff and the carried-over item", async ({
  page,
}) => {
  test.skip(!nextName, "Needs steps 1 to 8.");
  const b = personaByName(nextName);
  await signIn(page, b);
  await page.goto("/today");
  const last = page.getByRole("region", { name: "Last handoff" });
  await expect(last).toContainText(NOTE);
  const carried = page.getByRole("region", { name: "Carried over" });
  await expect(carried.getByText(/^Carried over from /).first()).toBeVisible();
  // "I've read this" (R5.9).
  const read = page.getByRole("button", { name: "I've read this" }).first();
  await read.click();
  await expect(read).toBeHidden();
});

test("J1 step 10: the owner opens the progress overview (R8)", async ({
  page,
}) => {
  test.fixme(true, "The Trends screen (/progress, task 5.2) is not built yet.");
  await signIn(page, persona("owner"));
  await page.goto("/progress");
  await expect(page.getByRole("heading", { name: "Trends" })).toBeVisible();
});
