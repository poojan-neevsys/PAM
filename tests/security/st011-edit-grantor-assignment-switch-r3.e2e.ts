// ST-011: Hide Edit Grantor Assignment behind switch (FR-ASG-00, D-011) - who may do what (round 3).
//
// Replaces st011-edit-grantor-assignment-switch.e2e.ts (round 1) and st011-edit-grantor-assignment-switch-r2.e2e.ts
// (round 2). Those files are left unchanged because the repo rule forbids changing existing lines. Delete them by hand
// once this file is accepted. Round 2's injection test and round 1's anonymous-access assertions are not carried over.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application.
// - ST011_ASSIGNMENT_PATH is the path of a page that offers assignment actions. The story names no page, so the
//   operator must confirm it. The tests do not guess a path. Required when BASE_URL is set.
// - ST011_OWN_ASSIGNMENT is the exact name of the test-owned assignment fixture for this run. The story names no way
//   to create an assignment, so these tests cannot create one; the operator creates it before the run. Its name must
//   start with "ST011-QA-<run tag>-" so that it is clearly a test fixture. Required when BASE_URL is set.
// - The edit test changes only the row whose cell matches ST011_OWN_ASSIGNMENT exactly. It refuses to edit any other
//   row. The fixture is test data, so changing its value is allowed. The tests delete nothing.
// - The edit changes a field other than the assignment name, so the fixture stays findable after the edit. If the
//   name is edited, the operator resets the fixture before a re-run.
// - ST011_FLAG_ON=1 declares that pam.feature.assignmentEdit is ON in this environment. Unset means OFF (the
//   Production default). The story names no way to set the switch, so this file cannot set it. The AC-2 tests check
//   the action really is on: if it is missing, they fail. The AC-1 test runs only when the switch is off.
// - ST011_RUN_TAG is an optional fixed tag for this run (default "r3"). It must be unique per run, so that a value
//   written by an earlier run is not matched. No time or random value is used.
// - The story gives only the ALL_USERS role, no refusal status and no refusal message. So this file writes no
//   missing-login, wrong-role or other-user test, and checks no 401 or 403. Asserting one would invent a rule.
// - The story accepts no named input on this screen. So no injection-shaped value test is written.
// - Assignments are listed as table rows on the page. The action is a button, link or menu item inside that row.
// - The edit opens a dialog. It has a labelled text box (the first one is used) and a Save, Confirm or Submit button.
//   The story names none of these, so they are matched by role.
// - The changed value is shown as plain text on the page once saved.
// - Open decision D-011 (contact and assignment edits, and upstream writeback, are off in production) is not decided
//   here. If the switch is on in an environment where D-011 is open, that is a question for the BA.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ACTION = "Edit Grantor Assignment";
const ASSIGNMENT_PATH = process.env.ST011_ASSIGNMENT_PATH ?? "";
const OWN_ASSIGNMENT = process.env.ST011_OWN_ASSIGNMENT ?? "";
const FLAG_ON = process.env.ST011_FLAG_ON === "1";
const RUN = process.env.ST011_RUN_TAG || "r3";
const PREFIX = `ST011-QA-${RUN}-`;
const SAVE = /^(save|confirm|submit)$/i;

test.beforeAll(() => {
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

// The row whose cell is exactly the operator's test fixture. No other row is matched.
function ownRow(page: Page): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("cell", { name: OWN_ASSIGNMENT, exact: true }) })
    .first();
}

async function openAssignmentPage(page: Page): Promise<void> {
  const response = await page.goto(ASSIGNMENT_PATH);
  expect(response?.status(), "the assignment page must load").toBeLessThan(400);
  await expect(ownRow(page), `the assignment "${OWN_ASSIGNMENT}" must be listed on the page`).toBeVisible();
}

// Makes one edit to the test-owned fixture only. The page must already be open.
async function editOwnAssignment(page: Page, value: string): Promise<void> {
  await actionIn(ownRow(page)).click();
  const dialog = page.getByRole("dialog").first();
  await expect(dialog, `"${ACTION}" must open the edit dialog`).toBeVisible();
  await dialog.getByRole("textbox").first().fill(value);
  await dialog.getByRole("button", { name: SAVE }).first().click();
  await expect(dialog, "the dialog must close when the save succeeds").toBeHidden();
}

test.describe("ST-011 hide Edit Grantor Assignment behind switch - who may do what (round 3)", () => {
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

  test("AC-2: a valid assignment edit to the test-owned fixture is saved and the changed value is still visible after reloading the page", async ({ page }) => {
    test.skip(!FLAG_ON, "ST011_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");
    // Guard: the test edits only an assignment whose name carries this run's test prefix. Anything else is refused
    // before any change is made.
    expect(
      OWN_ASSIGNMENT.startsWith(PREFIX),
      `ST011_OWN_ASSIGNMENT must start with "${PREFIX}" so that only the test-owned fixture is edited`,
    ).toBe(true);

    const value = `${PREFIX}valid-edit`;
    await openAssignmentPage(page);
    await expect(page.getByText(value, { exact: true }), "the new value must not be shown before the edit").toHaveCount(0);

    await editOwnAssignment(page, value);
    await page.reload();

    await expect(page.getByText(value, { exact: true }).first(), "the changed value must still be visible after reloading").toBeVisible();
  });
});
