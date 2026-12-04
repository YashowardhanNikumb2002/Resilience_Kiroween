import { expect, test } from "@playwright/test";
import {
  SAFETY_LINE,
  onShiftNow,
  resetDemoData,
  signIn,
  startShift,
} from "./demo";

// J7, in-the-moment behavior (requirements section 5), and the safety notice of task 3.3.
test.beforeAll(resetDemoData);

test("J7: a hard moment is saved before any tip, checks ticked, a tip tried, and the handoff lists it", async ({
  page,
}) => {
  const a = onShiftNow();
  await signIn(page, a);
  await startShift(page);

  await page.getByRole("button", { name: "Log a moment", exact: true }).click();
  const moment = page.getByRole("dialog");
  // The safety notice is at the top, before the question and the buttons.
  const notice = await moment.getByText(SAFETY_LINE).first().boundingBox();
  const question = await moment.getByText("Is anyone in danger?").boundingBox();
  expect(notice && question && notice.y < question.y).toBeTruthy();
  await expect(moment.getByText("Urgent", { exact: true })).toHaveCount(0);
  await moment.getByRole("button", { name: "No", exact: true }).click();

  await moment
    .getByRole("button", { name: "Distress during hygiene", exact: true })
    .click();
  await expect(
    moment.getByText("Saved as to finish.", { exact: false }),
  ).toBeVisible();

  // Their body: tired. Their surroundings: too noisy.
  await moment.getByRole("checkbox", { name: "Tired" }).check();
  await moment.getByRole("checkbox", { name: "Too noisy or busy" }).check();
  await moment
    .getByRole("textbox", { name: /^Before/ })
    .fill("Bath time, TV on.");
  await moment.getByRole("button", { name: "Save details" }).click();
  await expect(moment.getByText("Details saved.")).toBeVisible();

  // An approved tip with its source, tried, and "calmer".
  await expect(moment.getByText(/^Source:/).first()).toBeVisible();
  await moment.getByRole("button", { name: "I tried this" }).first().click();
  await moment.getByRole("radio", { name: "Calmer" }).check();
  await expect(moment.getByRole("radio", { name: "Calmer" })).toBeChecked();
  await moment
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();

  // At shift end the handoff lists the moment for the next caregiver.
  await page.goto("/shift/handoff");
  await expect(page.getByText(/Distress during hygiene/).first()).toBeVisible();
});

test("Task 3.3: a red flag in the words turns the notice to Urgent", async ({
  page,
}) => {
  await signIn(page, onShiftNow());
  await page.goto("/today");
  await page.getByRole("button", { name: "Log a moment", exact: true }).click();
  const moment = page.getByRole("dialog");
  await moment
    .getByRole("textbox", { name: /A few words/ })
    .fill("He fell in the hallway.");
  await moment.getByRole("button", { name: "Save these words" }).click();
  await expect(moment.getByText("Urgent", { exact: true })).toBeVisible();
  await expect(moment.getByText(SAFETY_LINE).first()).toBeVisible();
});
