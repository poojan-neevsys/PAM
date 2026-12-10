import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// ST-016 (postman-pam-04), criterion AC-1 (unclear, assumed):
//   "When the Upstream writeback is switched on and the call fails, PAM retries up to 3 times,
//    logs the failure to the writeback error log and does not report success."
//
// Assumptions (the story does not name these, so they come from the environment):
//  - Assumption: the initial call counts as one of the maximum three attempts, so a writeback
//    that keeps failing produces exactly 3 upstream calls in total (1 initial + 2 retries).
//  - Assumption: the environment provides a DISPOSABLE MGM fixture grant (ST016_FIXTURE_GRANT_ID)
//    whose upstream writeback is switched on and whose stub always fails. Nothing in this file
//    creates grants; the fixture is reserved for this test and is restored by the cleanup below.
//  - Assumption: ST016_UPSTREAM_CALL_COUNT_PATH is a same-origin path returning JSON {"attempts": n},
//    the number of upstream calls the controlled failing stub has received so far.
//  - Assumption: ST016_WRITEBACK_ERROR_LOG_PATH is a same-origin path showing the writeback error log.
//  - Assumption: ST016_GRANT_DETAIL_PATH is a same-origin path to the fixture grant's detail page.
//  - Assumption: ST016_ASSIGNEE_NAME is an existing grantor contact (referenced, never modified).
//  - Assumption: UI labels are "Edit Grantor Assignment", row radios "Change"/"Remove" in the GMS row,
//    the assignee field is labelled "GMS assignee", and the buttons are "Next" and "Save".
//
// Cleanup: the change ends the fixture's previous GMS assignment and adds a PAM-sourced one. The
// cleanup removes the GMS assignment this test created (Remove sets the end date to today) in a
// finally block, so the fixture is left without the change this test made.

const VARS = {
  grantDetailPath: 'ST016_GRANT_DETAIL_PATH',
  fixtureGrantId: 'ST016_FIXTURE_GRANT_ID',
  assigneeName: 'ST016_ASSIGNEE_NAME',
  upstreamCountPath: 'ST016_UPSTREAM_CALL_COUNT_PATH',
  errorLogPath: 'ST016_WRITEBACK_ERROR_LOG_PATH',
  switchOn: 'ST016_WRITEBACK_SWITCH_ON',
} as const;

/** Returns the names of required configuration that is missing or not in the required state. */
function missingConfig(): string[] {
  const missing: string[] = [];
  for (const name of Object.values(VARS)) {
    if (name === VARS.switchOn) continue;
    if (!process.env[name]) missing.push(name);
  }
  if (process.env[VARS.switchOn] !== 'true') {
    missing.push(`${VARS.switchOn}=true (AC-1 applies only when the writeback is switched on; D-011)`);
  }
  return missing;
}

/**
 * Resolves a configured path or URL against BASE_URL and refuses anything whose origin differs.
 * Throws before any navigation or request is made, so a bad value fails the test safely.
 */
function sameOrigin(raw: string, name: string): string {
  const base = new URL(process.env.BASE_URL as string);
  let target: URL;
  try {
    target = new URL(raw, base);
  } catch {
    throw new Error(`${name} is not a valid path or URL; refusing to navigate`);
  }
  if (target.origin !== base.origin) {
    throw new Error(`${name} resolves outside the BASE_URL origin (${base.origin}); refusing to navigate`);
  }
  return target.toString();
}

/** Reads the upstream call counter of the controlled failing stub. */
async function upstreamAttempts(request: APIRequestContext, url: string): Promise<number> {
  const res = await request.get(url);
  expect(res.status(), 'upstream call counter endpoint must respond 200').toBe(200);
  const body = (await res.json()) as { attempts?: unknown };
  expect(typeof body.attempts, 'counter body must contain a numeric "attempts"').toBe('number');
  return body.attempts as number;
}

/** Reads the writeback error log as text. */
async function errorLogText(request: APIRequestContext, url: string): Promise<string> {
  const res = await request.get(url);
  expect(res.status(), 'writeback error log must respond 200').toBe(200);
  return res.text();
}

function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/** Opens the fixture grant, sets GMS to Change for the assignee and saves through the confirmation page. */
async function changeGmsAndSave(page: Page, grantUrl: string, assignee: string): Promise<void> {
  await page.goto(grantUrl);
  await page
    .getByRole('button', { name: 'Edit Grantor Assignment' })
    .or(page.getByRole('link', { name: 'Edit Grantor Assignment' }))
    .click();
  const gmsRow = page.getByRole('row', { name: /GMS/ });
  await gmsRow.getByRole('radio', { name: 'Change' }).check();
  await page.getByLabel('GMS assignee').fill(assignee);
  await page.getByRole('option', { name: assignee }).first().click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForLoadState('networkidle');
}

/** Cleanup: removes the GMS assignment this test created on the disposable fixture. */
async function removeGmsAssignment(page: Page, grantUrl: string): Promise<void> {
  await page.goto(grantUrl);
  await page
    .getByRole('button', { name: 'Edit Grantor Assignment' })
    .or(page.getByRole('link', { name: 'Edit Grantor Assignment' }))
    .click();
  await page.getByRole('row', { name: /GMS/ }).getByRole('radio', { name: 'Remove' }).check();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForLoadState('networkidle');
}

test.describe('ST-016 upstream writeback failure (AC-1)', () => {
  test('AC-1: retries a failing upstream writeback exactly three times in total (initial call + 2 retries)', async ({
    page,
    request,
  }) => {
    const missing = missingConfig();
    test.skip(missing.length > 0, `ST-016 fixture not configured: ${missing.join(', ')}`);

    // Validate every configured URL before any navigation or request.
    const grantUrl = sameOrigin(process.env[VARS.grantDetailPath] as string, VARS.grantDetailPath);
    const countUrl = sameOrigin(process.env[VARS.upstreamCountPath] as string, VARS.upstreamCountPath);
    const assignee = process.env[VARS.assigneeName] as string;

    const before = await upstreamAttempts(request, countUrl);
    let after = -1;
    try {
      await changeGmsAndSave(page, grantUrl, assignee);
      after = await upstreamAttempts(request, countUrl);
    } finally {
      await removeGmsAssignment(page, grantUrl);
    }

    // Negative case: 1 or 2 calls, or more than 3, are all wrong.
    expect(after - before, 'a failing writeback must make exactly 3 upstream calls (max 3 attempts)').toBe(3);
  });

  test('AC-1: logs the failed writeback to the writeback error log for the grant', async ({ page, request }) => {
    const missing = missingConfig();
    test.skip(missing.length > 0, `ST-016 fixture not configured: ${missing.join(', ')}`);

    const grantUrl = sameOrigin(process.env[VARS.grantDetailPath] as string, VARS.grantDetailPath);
    const logUrl = sameOrigin(process.env[VARS.errorLogPath] as string, VARS.errorLogPath);
    const grantId = process.env[VARS.fixtureGrantId] as string;
    const assignee = process.env[VARS.assigneeName] as string;

    const logBefore = occurrences(await errorLogText(request, logUrl), grantId);
    let logAfter = -1;
    try {
      await changeGmsAndSave(page, grantUrl, assignee);
      logAfter = occurrences(await errorLogText(request, logUrl), grantId);
    } finally {
      await removeGmsAssignment(page, grantUrl);
    }

    // Negative case: no new error-log entry for this grant means the failure was not logged.
    expect(logAfter, `writeback error log must gain an entry for grant ${grantId}`).toBeGreaterThan(logBefore);
  });

  test('AC-1: does not report success when the upstream writeback keeps failing', async ({ page, request }) => {
    const missing = missingConfig();
    test.skip(missing.length > 0, `ST-016 fixture not configured: ${missing.join(', ')}`);

    const grantUrl = sameOrigin(process.env[VARS.grantDetailPath] as string, VARS.grantDetailPath);
    const countUrl = sameOrigin(process.env[VARS.upstreamCountPath] as string, VARS.upstreamCountPath);
    const assignee = process.env[VARS.assigneeName] as string;

    const before = await upstreamAttempts(request, countUrl);
    try {
      await changeGmsAndSave(page, grantUrl, assignee);
      // Only check the page once the failing writeback has actually been attempted, so the
      // assertion is not satisfied by a page that has not yet received the save response.
      const attempted = await upstreamAttempts(request, countUrl);
      expect(attempted - before, 'writeback must have been attempted before checking the outcome').toBeGreaterThan(0);

      // Assumption: a success report would contain the word "success" (for example "saved successfully").
      await expect(page.getByText(/success/i), 'page must not report success for a failed writeback').toHaveCount(0);
    } finally {
      await removeGmsAssignment(page, grantUrl);
    }
  });
});
