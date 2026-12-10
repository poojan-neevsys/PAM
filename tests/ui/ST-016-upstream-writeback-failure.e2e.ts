import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-016: Handle upstream writeback failure (postman-pam-04). FR-ASG-01, PF-06, AC5 of FR-ASG-01.
//
// Open decision D-011 (High, disabled production functions): contact/assignment edits are Off in
// production and Upstream writeback stays off. This is raised as a question and is NOT decided here.
// These tests only run in an environment where the Upstream writeback switch is on and the upstream
// call fails. The story names no UI control to switch writeback on or to make the upstream call fail,
// so the environment must provide that precondition (ST016_WRITEBACK_FAILING).
//
// Not covered by UI tests: the number of upstream attempts (3) and the entry in the writeback error log.
// The story gives no page or label for the error log and no way to count attempts from the browser.
// These need a non-UI or log-level check and are left out here.
//
// Data safety: this file never changes an assignment that already exists. The grant in
// ST016_ISOLATED_GRANT must have NO active GMS assignment before the run (fixture contract). The test
// creates one GMS assignment on that grant (Change), and at the end removes only that assignment
// (Remove sets its end date to today). No other grant, role or contact is changed.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Fixture values. The story names no seeded data, so these come from the environment.
//   ST016_WRITEBACK_FAILING   must be "true" to confirm the writeback switch is on and the upstream call fails
//   ST016_ISOLATED_GRANT      one MGM grant reserved for this test only, with no active GMS assignment before the run
//   ST016_ASSIGNEE            a grantor contact to pick as the new GMS assignee in the Assignee type-ahead
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-016 tests`);
  }
  return value;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Field by its label as the story spells it. A trailing "*" (required) is optional.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

// Assumption: opening a grant from the start page uses a link with the grant name (as in ST-008).
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
}

// Assumption: Grant Detail offers an "Edit Grantor Assignment" button or link (FR-ASG-01 names the process).
function editGrantorAssignmentControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Edit Grantor Assignment', exact: true })
    .or(page.getByRole('link', { name: 'Edit Grantor Assignment', exact: true }))
    .first();
}

// Assumption: "Continue" or "Next" moves from step 2 to the Confirmation page (as in ST-007 and ST-008).
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: each role (GMS, GMO, PO, PAO) is a row in step 2 with Change, Keep and Remove options.
// The story names the options but not the control type, so a radio or a button with that name is accepted.
function roleAction(page: Page, role: string, action: 'Change' | 'Keep' | 'Remove'): Locator {
  const row = page.getByRole('row').filter({ hasText: new RegExp(`^${escapeRegex(role)}\\b`) }).first();
  return row
    .getByRole('radio', { name: action, exact: true })
    .or(row.getByRole('button', { name: action, exact: true }))
    .first();
}

// Success wording is not named in the story. The check looks for common success words in any visible text.
const SUCCESS_TEXT = /success|saved successfully|updated successfully|changes saved/i;

// Opens the grant from one grant (Step 1 is skipped, FR-ASG-01) and enters step 2.
async function startEditFromGrant(page: Page, grant: string) {
  await openGrantDetail(page, grant);
  await editGrantorAssignmentControl(page).click();
  await expect(roleAction(page, 'GMS', 'Change'), 'the GMS Change option is not shown').toBeVisible();
}

// Walks the flow to the Confirmation page with a GMS change. Start Date is locked to today and is not entered here.
async function prepareGmsChange(page: Page, grant: string, assignee: string) {
  await startEditFromGrant(page, grant);
  await roleAction(page, 'GMS', 'Change').click();
  await field(page, 'Assignee').fill(assignee);
  await page.getByRole('option', { name: assignee, exact: true }).first().click();
  await nextButton(page).click();

  await expect(page.getByText(/confirm/i).first(), 'the Confirmation page is not shown').toBeVisible();
  await expect(saveButton(page), 'the Save button is not shown on the Confirmation page').toBeVisible();
}

// Removes only the GMS assignment that this test created on the isolated grant.
async function prepareGmsRemove(page: Page, grant: string) {
  await startEditFromGrant(page, grant);
  await roleAction(page, 'GMS', 'Remove').click();
  await nextButton(page).click();

  await expect(page.getByText(/confirm/i).first(), 'the Confirmation page is not shown').toBeVisible();
  await expect(saveButton(page), 'the Save button is not shown on the Confirmation page').toBeVisible();
}

// ---- AC-1 ---------------------------------------------------------------------------------

// Assumption: "Retry up to 3 times" is read as three attempts in total, with the initial call counted
// as one of them (AC-1 clarification). The UI cannot count attempts, so this test checks the user-visible
// outcome only: a failed writeback must not be reported as success.
// Assumption: the flow starts from a single MGM grant, so Step 1 is skipped (FR-ASG-01).
// Assumption: ST016_ISOLATED_GRANT has no active GMS assignment before the run. The test creates one
// GMS assignment on it and, in a finally block, removes only that assignment. Remove is the story's own
// action and sets the end date to today, so no seeded assignment is changed.
test('AC-1: a failed Upstream writeback on save does not report success', async ({ page }) => {
  // Precondition: the switch is on and the upstream call fails. Without it the story's scenario does not occur.
  expect(
    requireEnv('ST016_WRITEBACK_FAILING').toLowerCase(),
    'ST016_WRITEBACK_FAILING must be "true" to run the failing-writeback scenario',
  ).toBe('true');

  // Read every fixture value before changing any data, so a missing value changes nothing.
  const grant = requireEnv('ST016_ISOLATED_GRANT');
  const assignee = requireEnv('ST016_ASSIGNEE');

  let saveStarted = false;
  try {
    await prepareGmsChange(page, grant, assignee);

    // Save is the action that calls the upstream writeback. Mark it before clicking, because a
    // partial save must also be cleaned up.
    saveStarted = true;
    await saveButton(page).click();

    // Let the save request finish before checking the text. Playwright's text assertion does not wait for it.
    await page.waitForLoadState('networkidle');

    // Negative case: a failed writeback must not be reported as success.
    await expect(
      page.getByText(SUCCESS_TEXT).first(),
      'the save reports success although the Upstream writeback failed',
    ).toHaveCount(0);
  } finally {
    // Clean up only the GMS assignment this test created on the isolated grant.
    if (saveStarted) {
      await prepareGmsRemove(page, grant);
      await saveButton(page).click();
      await page.waitForLoadState('networkidle');
    }
  }
});
