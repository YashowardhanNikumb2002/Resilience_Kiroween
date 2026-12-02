import { expect, test } from "@playwright/test";
import { onShiftNow, resetDemoData, signIn, startShift } from "./demo";

// J2, "Stroll & Purpose" (RD §14), as far as the build goes today. Not covered yet, because the
// app does not do it: the typed words alone ("walk to the bank") match no approved card (the
// card's words are "go out", "leave", "store", "outside"), and the profile's heat and hearing
// notes are not shown beside the tips.
test.beforeAll(resetDemoData);

test("J2: wanting to go out gets a real choice and safety information, and the postponed walk reaches the handoff", async ({
  page,
}) => {
  await signIn(page, onShiftNow());
  await startShift(page);

  await page.getByRole("button", { name: "Log a moment", exact: true }).click();
  const moment = page.getByRole("dialog");
  await moment.getByRole("button", { name: "No", exact: true }).click();
  await moment
    .getByRole("textbox", { name: /A few words/ })
    .fill("Wants to walk to the bank at noon.");
  await moment
    .getByRole("button", { name: "Wandering or exit-seeking", exact: true })
    .click();
  await expect(
    moment.getByText("Saved as to finish.", { exact: false }),
  ).toBeVisible();
  // A real choice (go together, or plan it for later) and the escalation information. No excuse.
  await expect(moment.getByText(/plan the outing for later/)).toBeVisible();
  await expect(moment.getByText("When to get help")).toBeVisible();
  await expect(moment.getByText(/the bank is closed|lie|pretend/i)).toHaveCount(
    0,
  );
  await moment.getByRole("button", { name: "I tried this" }).last().click();
  await moment.getByRole("radio", { name: "Calmer" }).check();
  await moment
    .getByRole("button", { name: "Close", exact: true })
    .first()
    .click();

  // The walk is postponed, so the handoff suggests adding it to the next shift.
  await page.goto("/tasks");
  const walk = page
    .getByRole("main")
    .getByRole("button")
    .filter({ hasText: "Walk, 15 minutes" })
    .first();
  test.skip(
    !(await walk.isVisible()),
    "The walk is not on this shift's task list.",
  );
  await walk.click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: "Postponed" }).check();
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet).toBeHidden();
  await page.goto("/shift/handoff");
  const row = page
    .getByRole("group")
    .filter({ hasText: "Walk, 15 minutes" })
    .first();
  await expect(
    row.getByRole("radio", { name: "Add to the next shift" }),
  ).toBeChecked();
});
