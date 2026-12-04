import { expect, test } from "@playwright/test";
import {
  isHelper,
  onShiftNow,
  personaByName,
  resetDemoData,
  signIn,
  startShift,
} from "./demo";
// J3, handoff continuity (requirements section 5), in the OD-44 form (task 3.10). Caregiver A
// leaves the pre-selected choices: the postponed walk is added to the next shift and the declined
// bath is not. Caregiver B then sees the walk under "Carried over" and the bath as declined in the
// handoff summary (R5.8). A medication task is never offered as something to give later (S-4).
// The "add to profile" part of J3 is covered by the database tests (handoffs.test.ts).
test.describe.configure({ mode: "serial" });
test.beforeAll(resetDemoData);
const NOTE = "E2E check J3: the bath was declined, offer it again before tea.";
const WALK = "Walk, 15 minutes";
const BATH = "Bath or wash up";
let nextName = "";
async function record(
  page: import("@playwright/test").Page,
  task: string,
  status: string,
) {
  await page.goto("/tasks");
  const button = page
    .getByRole("main")
    .getByRole("button")
    .filter({ hasText: task })
    .first();
  test.skip(
    !(await button.isVisible()),
    `${task} is not on this shift's list.`,
  );
  await button.click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: status, exact: true }).check();
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet).toBeHidden();
}
test("J3 steps 1 to 3: caregiver A keeps the pre-selected choices and signs", async ({
  page,
}) => {
  const a = onShiftNow();
  await signIn(page, a);
  await startShift(page);
  // Task 3.12: the time left and who is next show on the shift (R16).
  await page.goto("/today");
  await expect(
    page.getByText(/left in this shift\. .+ is next\./),
  ).toBeVisible();
  await record(page, WALK, "Postponed");
  await record(page, BATH, "Declined");
  await page.goto("/shift/handoff");
  const group = (task: string) =>
    page.getByRole("group").filter({ hasText: task }).first();
  // Pre-selected: the postponed walk is added, the declined bath is not (R5.8).
  await expect(
    group(WALK).getByRole("radio", { name: "Add to the next shift" }),
  ).toBeChecked();
  await expect(
    group(BATH).getByRole("radio", { name: "Don't add" }),
  ).toBeChecked();
  await expect(group(BATH)).toContainText("Declined");
  // A medication task is only ever a check, with the care-plan line, never "give later".
  await expect(page.getByText(/give (it |them )?later/i)).toHaveCount(0);
  const meds = page
    .getByRole("group")
    .filter({ hasText: "Follow your care plan or contact the prescriber" });
  for (const m of await meds.all()) await expect(m).not.toContainText(/later/i);
  nextName =
    ((
      await page
        .getByText(/ is next, /)
        .first()
        .innerText()
    ).match(/^(\S+) is next/) ?? [])[1] ?? "";
  expect(nextName).not.toBe("");
  await page
    .getByRole("textbox", { name: /Note for the next caregiver/ })
    .fill(NOTE);
  await page.getByRole("textbox", { name: "Your initials" }).fill(a.initials);
  await page.getByRole("button", { name: "Sign and submit" }).click();
  await expect(page.getByText("Handoff submitted").first()).toBeVisible();
});
test("J3 steps 4 to 5: caregiver B sees the walk carried over and the bath as declined", async ({
  page,
}) => {
  test.skip(!nextName, "Needs steps 1 to 3.");
  const b = personaByName(nextName);
  await signIn(page, b);
  await page.goto("/today");
  const last = page.getByRole("region", { name: "Last handoff" });
  await expect(last).toContainText(NOTE);
  const carried = page.getByRole("region", { name: "Carried over" });
  await expect(carried.getByText(WALK).first()).toBeVisible();
  // The declined bath is information only: not in "Carried over" as a to-do.
  await expect(carried.getByText(BATH)).toHaveCount(0);
  // The handoff summary shows the bath as declined, for a reader with the task summary part. A
  // professional helper has it only when the owner switches it on (R20), so is not checked here.
  if (!isHelper(b)) {
    await expect(last).toContainText(BATH);
    await expect(last).toContainText("Declined");
    // Task 3.12 (R16.5): the handoff says how the preparation for the next caregiver went.
    await expect(last).toContainText("Preparing for the next caregiver");
  }
  // "I've read this" (R5.9).
  const read = page.getByRole("button", { name: "I've read this" }).first();
  await read.click();
  await expect(read).toBeHidden();
});
