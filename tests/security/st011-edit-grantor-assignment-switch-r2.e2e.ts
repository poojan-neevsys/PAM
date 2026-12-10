// ST-011: Hide Edit Grantor Assignment behind switch (FR-ASG-00, D-011) - who may do what (round 2).
//
// Replaces st011-edit-grantor-assignment-switch.e2e.ts (round 1). That file is left unchanged because the repo rule
// forbids changing existing lines. Delete it by hand once this file is accepted.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application.
// - ST011_ASSIGNMENT_PATH is the path of a page that offers assignment actions. The story names no page, so the
//   operator must confirm it. The tests do not guess a path. Required when BASE_URL is set.
// - ST011_OWN_ASSIGNMENT is the exact name of an assignment that the operator created for this run and that these
//   tests may change. Required when BASE_URL is set. The tests change only this assignment and create or delete nothing.
// - ST011_FLAG_ON=1 declares that pam.feature.assignmentEdit is ON in this environment. Unset means OFF (the
//   Production default). The story names no way to set the switch, so this file cannot set it. The operator must set
//   it before the run. The AC-2 tests then check the switch really is on: if the action is missing, they fail.
// - ST011_RUN_TAG is an optional fixed tag for this run (default "r2"). It is used in the values typed into the
//   assignment, so that a value from an earlier run is not matched. No time or random value is used.
// - The story gives only the ALL_USERS role, no refusal status and no refusal message. So this file writes no
//   missing-login, wrong-role or other-user test, and checks no 401 or 403. Asserting one would invent a rule.
// - Assignments are listed as table rows on the page. The action is a button, link or menu item inside that row.
// - The edit opens a dialog. It has a labelled text box (the first one is used) and a Save button.
//   The story names none of these, so they are matched by role.
// - Open decision D-011 (contact and assignment edits, and upstream writeback, are off in production) is not decided
//   here. If the switch is on in an environment where D-011 is open, that is a question for the BA.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ACTION = "Edit Grantor Assignment";
const ASSIGNMENT_PATH = process.env.ST011_ASSIGNMENT_PATH ?? "";
const OWN_ASSIGNMENT = process.env.ST011_OWN_ASSIGNMENT ?? "";
const FLAG_ON = process.env.ST011_FLAG_ON === "1";
const RUN = process.env.ST011_RUN_TAG || "r2";
const PREFIX = `ST011-QA-${RUN}-`;
const SAVE = /^(save|confirm|submit)$/i;

test.beforeAll(async () => {
  if (!process.env.BASE_URL) return;
  const missing: string[] = [];
  if (!ASSIGNMENT_PATH) missing.push("ST011_ASSIGNMENT_PATH");
  if (!OWN_ASSIGNMENT) missing.push("ST011_OWN_ASSIGNMENT");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} before this run.`);
  }
});

// The action as a button, link or menu item inside the given scope.
function actionIn(scope: Locator): Locator {
  return scope
    .getByRole("button", { name: ACTION, exact: true })
    .or(scope.getByRole("link", { name: ACTION, exact: true }))
    .or(scope.getByRole("menuitem", { name: ACTION, exact: true }))
    .first();
}

// The row of the assignment the operator set up for these tests.
function ownRow(page: Page): Locator {
  return page.getByRole("row").filter({ hasText: OWN_ASSIGNMENT }).first();
}

async function openAssignmentPage(page: Page): Promise<void> {
  const response = await page.goto(ASSIGNMENT_PATH);
  expect(response?.status(), "the assignment page must load").toBeLessThan(400);
  await expect(ownRow(page), `the assignment "${OWN_ASSIGNMENT}" must be listed on the page`).toBeVisible();
}

// Makes one edit to the operator's assignment. The page must already be open.
async function editOwnAssignment(page: Page, value: string): Promise<void> {
  await actionIn(ownRow(page)).click();
  const dialog = page.getByRole("dialog").first();
  await expect(dialog, `"${ACTION}" must open the edit dialog`).toBeVisible();
  await dialog.getByRole("textbox").first().fill(value);
  await dialog.getByRole("button", { name: SAVE }).first().click();
  await expect(dialog, "the dialog must close when the save succeeds").toBeHidden();
}

test.describe("ST-011 hide Edit Grantor Assignment behind switch - who may do what (round 2)", () => {
  // ---------- AC-1: switch off (default, matching Production) ----------

  test("AC-1: with the switch off, the assignment page lists the assignment and does not display the Edit Grantor Assignment action", async ({ page }) => {
    test.skip(FLAG_ON, "ST011_FLAG_ON=1: the switch is on here, so this off-state test does not apply");
    await openAssignmentPage(page);

    // The action must be absent from the whole page: as a control, and as plain text.
    await expect(actionIn(page.locator("body")), `"${ACTION}" must not be displayed as a button, link or menu item`).toHaveCount(0);
    await expect(page.getByText(ACTION, { exact: true }), `"${ACTION}" must not be displayed as text`).toHaveCount(0);
  });

  // ---------- AC-2: switch on ----------

  test("AC-2: with the switch on, the assignment row displays the Edit Grantor Assignment action", async ({ page }) => {
    test.skip(!FLAG_ON, "ST011_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");
    await openAssignmentPage(page);

    await expect(actionIn(ownRow(page)), `"${ACTION}" must be displayed when the switch is on`).toBeVisible();
  });

  test("AC-2: a valid assignment edit is saved and the changed value is still visible after reloading the page", async ({ page }) => {
    test.skip(!FLAG_ON, "ST011_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");
    // Assumption: the changed value is shown as plain text on the page once saved.
    const value = `${PREFIX}valid-edit`;
    await openAssignmentPage(page);
    await expect(page.getByText(value, { exact: true }), "the new value must not be shown before the edit").toHaveCount(0);

    await editOwnAssignment(page, value);
    await page.reload();

    await expect(page.getByText(value, { exact: true }).first(), "the changed value must still be visible after reloading").toBeVisible();
  });

  test("AC-2: an injection-shaped value in an assignment edit is stored as plain text and no script runs", async ({ page }) => {
    test.skip(!FLAG_ON, "ST011_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");
    // Negative case: the value must be stored and shown as text, not run as SQL or HTML.
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    const value = `${PREFIX}inject ' OR 1=1 -- <script>alert(1)</script>`;
    await openAssignmentPage(page);

    await editOwnAssignment(page, value);
    await page.reload();

    expect(dialogs, "no script may run from the stored value").toEqual([]);
    await expect(page.getByText(value, { exact: true }).first(), "the injection-shaped value must be shown as plain text").toBeVisible();
  });
});
