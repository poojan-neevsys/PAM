import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-022: Permit Edit Grantor Assignment for MGM grants by switch (postman-pam-04). Source requirement PERM-16.
//
// What this file checks:
// - The user-visible side: the "Edit Grantor Assignment" action on Grant Detail is shown only for an MGM grant
//   with pam.feature.assignmentEdit on.
// - The server-side rule, reached through the browser: a request to the edit-assignment page for a grant
//   returns the status the server answers. The story says hiding a button is not enough, so the status is the check.
//
// Data and environment (all seeded by the operator; these tests create and change nothing):
//   ASSIGNMENT_SWITCH   "on" or "off": the state of pam.feature.assignmentEdit in the target environment.
//                       The UI cannot set the switch. The operator sets this to match the environment.
//   MGM_GRANT_NAME      the name of a seeded open grant whose module is MGM (gs_module = "MGM").
//   GMM_GRANT_NAME      the name of a seeded open grant whose module is GMM (gs_module = "GMM").
//
// Login: none (testLogin is "none"). The ALL_USERS role is assumed to be the signed-in user of the environment.
// The story sets no GMO / Portfolio Director limit in this build, so no wrong-role test is written.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: a refused action returns HTTP 403. The story gives no status; 403 is assumed (as in ST-021).
const REFUSED_STATUS = 403;

const ACTION = 'Edit Grantor Assignment';

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-022 tests`);
  }
  return value;
}

function switchValue(): string {
  return (process.env.ASSIGNMENT_SWITCH ?? '').trim();
}

// The action as a button, link or menu item with its exact name from the story.
function actionControl(page: Page): Locator {
  return page
    .getByRole('button', { name: ACTION, exact: true })
    .or(page.getByRole('link', { name: ACTION, exact: true }))
    .or(page.getByRole('menuitem', { name: ACTION, exact: true }))
    .first();
}

// Opens Grant Detail for a seeded grant from the start page, as the other UI tests in this folder do.
// Assumption: the start page has a link with the grant's name that opens Grant Detail (as in ST-007 and ST-021).
// Assumption: Grant Detail has its own URL under /grants/ (the story names /grants/:id/edit-assignment).
async function openGrantDetail(page: Page, grantName: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grantName, exact: true }).first().click();
  await expect(page, `Grant Detail for "${grantName}" did not open`).toHaveURL(/\/grants\/[^/?#]+/);
}

// Assumption: the edit-assignment page is the Grant Detail URL with "/edit-assignment" added, which is the
// path the story names: /grants/:id/edit-assignment. The grant id is taken from the URL the app opened.
function editAssignmentPath(page: Page): string {
  const url = new URL(page.url());
  return `${url.pathname.replace(/\/+$/, '')}/edit-assignment`;
}

// Sends a request to the edit-assignment page for the open grant and returns the status the server answered.
async function requestEditAssignment(page: Page): Promise<number> {
  const path = editAssignmentPath(page);
  const response = await page.goto(path);
  expect(response, `no response came back for ${path}`).not.toBeNull();
  return response!.status();
}

// ---- AC-1 -------------------------------------------------------------------------------------

// ST-022-AC1: with pam.feature.assignmentEdit on and an MGM grant, the server allows Edit Grantor Assignment.
// Assumption: the switch state is provided by the operator in ASSIGNMENT_SWITCH. This test runs only when it is "on".
// Assumption: "allows" means the edit-assignment page answers with a 2xx status (not a refusal or a redirect to sign-in).
test('AC-1: with the switch on, the server allows Edit Grantor Assignment on an MGM grant (2xx on /grants/:id/edit-assignment)', async ({ page }) => {
  test.skip(switchValue() !== 'on', 'ASSIGNMENT_SWITCH must be "on" for this test (pam.feature.assignmentEdit is on)');
  const mgm = requireEnv('MGM_GRANT_NAME');
  await openGrantDetail(page, mgm);

  const status = await requestEditAssignment(page);
  expect(
    status,
    `the server answered Edit Grantor Assignment on MGM grant "${mgm}" with the switch on with ${status}; expected 2xx (allowed)`,
  ).toBeGreaterThanOrEqual(200);
  expect(
    status,
    `the server answered Edit Grantor Assignment on MGM grant "${mgm}" with the switch on with ${status}; expected 2xx (allowed)`,
  ).toBeLessThan(300);
});

// ST-022-AC1 (page side): with the switch on, Grant Detail shows the "Edit Grantor Assignment" action for an MGM grant.
// Assumption: the action is a button, link or menu item named exactly "Edit Grantor Assignment" on Grant Detail.
test('AC-1: with the switch on, Grant Detail for an MGM grant shows the Edit Grantor Assignment action', async ({ page }) => {
  test.skip(switchValue() !== 'on', 'ASSIGNMENT_SWITCH must be "on" for this test (pam.feature.assignmentEdit is on)');
  const mgm = requireEnv('MGM_GRANT_NAME');
  await openGrantDetail(page, mgm);

  await expect(
    actionControl(page),
    `"${ACTION}" is not shown on MGM grant "${mgm}" with the switch on`,
  ).toBeVisible();
});

// ---- AC-2 -------------------------------------------------------------------------------------

// ST-022-AC2: with pam.feature.assignmentEdit off, the server rejects Edit Grantor Assignment, even on an MGM grant.
// Assumption: the operator sets ASSIGNMENT_SWITCH to "off" for this run. The test skips otherwise.
// Assumption: the rejection is HTTP 403 (see REFUSED_STATUS).
test('AC-2: with the switch off, the server rejects (403) Edit Grantor Assignment on an MGM grant', async ({ page }) => {
  test.skip(switchValue() !== 'off', 'ASSIGNMENT_SWITCH must be "off" for this test (pam.feature.assignmentEdit is off)');
  const mgm = requireEnv('MGM_GRANT_NAME');
  await openGrantDetail(page, mgm);

  const status = await requestEditAssignment(page);
  expect(
    status,
    `the server answered Edit Grantor Assignment on MGM grant "${mgm}" with the switch off with ${status}; expected ${REFUSED_STATUS} (refused)`,
  ).toBe(REFUSED_STATUS);
});

// ST-022-AC2 (page side): with the switch off, Grant Detail does not show the "Edit Grantor Assignment" action,
// even for an MGM grant. Negative case for AC-1's page check.
test('AC-2: with the switch off, Grant Detail for an MGM grant does not show the Edit Grantor Assignment action', async ({ page }) => {
  test.skip(switchValue() !== 'off', 'ASSIGNMENT_SWITCH must be "off" for this test (pam.feature.assignmentEdit is off)');
  const mgm = requireEnv('MGM_GRANT_NAME');
  await openGrantDetail(page, mgm);

  await expect(
    actionControl(page),
    `"${ACTION}" is shown on MGM grant "${mgm}" with the switch off`,
  ).toBeHidden();
});

// ---- AC-3 -------------------------------------------------------------------------------------

// ST-022-AC3: for a grant that is not an MGM grant (GMM), the server rejects Edit Grantor Assignment.
// This criterion has no switch condition, so the test runs in either switch state. In both states the answer must be a refusal.
// Assumption: the rejection is HTTP 403 (see REFUSED_STATUS). The message text is not named in the story, so it is not asserted.
test('AC-3: the server rejects (403) Edit Grantor Assignment on a GMM grant (not an MGM grant)', async ({ page }) => {
  const gmm = requireEnv('GMM_GRANT_NAME');
  await openGrantDetail(page, gmm);

  const status = await requestEditAssignment(page);
  expect(
    status,
    `the server answered Edit Grantor Assignment on GMM grant "${gmm}" with ${status}; expected ${REFUSED_STATUS} (refused, not an MGM grant)`,
  ).toBe(REFUSED_STATUS);
});

// ST-022-AC3 (page side): Grant Detail does not show the "Edit Grantor Assignment" action on a GMM grant.
// Assumption: the story says "hide the edit link on non-MGM grants", so the action must not be visible. It runs in either switch state.
test('AC-3: Grant Detail for a GMM grant does not show the Edit Grantor Assignment action', async ({ page }) => {
  const gmm = requireEnv('GMM_GRANT_NAME');
  await openGrantDetail(page, gmm);

  await expect(
    actionControl(page),
    `"${ACTION}" is shown on GMM grant "${gmm}"`,
  ).toBeHidden();
});
