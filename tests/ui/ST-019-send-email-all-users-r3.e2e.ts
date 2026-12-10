import { test, expect, type Page, type Locator, type Response } from '@playwright/test';

// ST-019: Allow Send Email for all users (postman-pam-04), PERM-13.
// This r3 file replaces ST-019-send-email-all-users.e2e.ts and ST-019-send-email-all-users-r2.e2e.ts,
// which are left unchanged (they may only gain lines). Pages: Grant Detail and Recipient Detail.
// The story names no URLs, form fields, endpoint paths or seeded data, so the tests reach the pages
// the same way the other UI tests in this folder do and read seeded values from environment variables.
// The tests create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Reads a required environment value. A missing value fails the test with a clear message.
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set for ST-019 tests`);
  }
  return value;
}

// ---- Safety gate -----------------------------------------------------------------------------
// Clicking Send Email delivers email. Every test that clicks it is gated BEFORE any navigation:
// - ENVIRONMENT_NAME must be explicitly one of the recognized non-Production names (unset or unknown
//   values do not count as non-Production);
// - EMAIL_TEST_MODE_CONFIRMED must be "true", the operator's confirmation that the email transport for
//   this environment is a test sink and cannot deliver real email;
// - ALL_USERS_TEST_USER must name the ALL_USERS test identity, and ALL_USERS_SESSION_VERIFIED must be
//   "true", the operator's confirmation that the browser session runs as that identity and the identity
//   is in ALL_USERS. The story says the app needs no login and names no way to read the session identity
//   from the UI, so the test cannot read it itself. The annotation records the identity for each run.
// If any check fails, the test is skipped with the reason and nothing is clicked.
const NON_PRODUCTION_ENVIRONMENTS = ['test', 'qa', 'dev'];

// Returns the reason the send is not allowed, or null when it is allowed.
function sendGateSkipReason(): string | null {
  const environment = (process.env.ENVIRONMENT_NAME ?? '').trim().toLowerCase();
  if (!NON_PRODUCTION_ENVIRONMENTS.includes(environment)) {
    return 'ENVIRONMENT_NAME must be test, qa or dev; Production, unset or unknown values do not run Send Email';
  }
  if ((process.env.EMAIL_TEST_MODE_CONFIRMED ?? '').trim().toLowerCase() !== 'true') {
    return 'EMAIL_TEST_MODE_CONFIRMED=true is required to confirm the email transport is a test sink';
  }
  if (!(process.env.ALL_USERS_TEST_USER ?? '').trim()) {
    return 'ALL_USERS_TEST_USER must name the ALL_USERS test identity';
  }
  if ((process.env.ALL_USERS_SESSION_VERIFIED ?? '').trim().toLowerCase() !== 'true') {
    return 'ALL_USERS_SESSION_VERIFIED=true is required: the browser session must be confirmed as ALL_USERS_TEST_USER in group ALL_USERS';
  }
  return null;
}

// Assumption (ALL_USERS identity): the test records the identity used for the run in the report.
function useAllUsersIdentity(): void {
  const identity = requireEnv('ALL_USERS_TEST_USER');
  test.info().annotations.push({ type: 'ALL_USERS test identity', description: identity });
}

// Assumption (fixture): the environment already contains one grant. Its name is read from GRANT_NAME
// and it is reachable as a link (or cell) on the home page.
function grantName(): string {
  return requireEnv('GRANT_NAME');
}

// Assumption (fixture): the environment already contains one recipient contact, reached as in
// ST-004/ST-006 (Contacts, By Contact).
function recipientName(): string {
  return requireEnv('RECIPIENT_CONTACT_NAME');
}

// Assumption: the Send Email action is a button (or link) named exactly "Send Email".
function sendEmailButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }))
    .first();
}

// Opens Grant Detail for the seeded grant and waits until the page is shown.
// Assumption: Grant Detail is titled "Grant Detail" on the page.
async function openGrantDetail(page: Page) {
  const name = grantName();
  await page.goto('/');
  const grantControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(grantControl, `grant "${name}" is not displayed`).toBeVisible();
  await grantControl.click();
  await expect(
    page.getByText('Grant Detail', { exact: true }).first(),
    `clicking grant "${name}" did not open Grant Detail`,
  ).toBeVisible();
}

// Opens Recipient Detail for the seeded recipient and waits until the page is shown.
// Assumption: the recipient's detail page is titled "Recipient Detail" (the story name); the existing
// tests call the same page "Contact Detail", so either title is accepted.
async function openRecipientDetail(page: Page) {
  const name = recipientName();
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
    .first()
    .click();
  const recipientControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(recipientControl, `recipient "${name}" is not displayed`).toBeVisible();
  await recipientControl.click();
  await expect(
    page
      .getByText('Recipient Detail', { exact: true })
      .or(page.getByText('Contact Detail', { exact: true }))
      .first(),
    `clicking recipient "${name}" did not open Recipient Detail`,
  ).toBeVisible();
}

// Clicks Send Email and returns the server response to that click.
// Assumption (action identity): the Send Email request is a non-GET request to the app's own origin
// whose URL path contains "email". The story names no endpoint path.
// Assumption: clicking Send Email sends the request straight away, with no form to fill in first.
async function clickSendEmail(page: Page, pageLabel: string): Promise<Response> {
  const appOrigin = new URL(page.url()).origin;
  const button = sendEmailButton(page);
  await expect(button, `"Send Email" is not shown on ${pageLabel} for the ALL_USERS member`).toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse((r) => {
      const url = new URL(r.url());
      return r.request().method() !== 'GET' && url.origin === appOrigin && /email/i.test(url.pathname);
    }),
    button.click(),
  ]);
  return response;
}

// Assumption (success statuses): the action succeeds with 200, 201, 202 or 204. Any other status,
// including 401, 403, 404, 3xx and 5xx, fails the test.
const SUCCESS_STATUSES = [200, 201, 202, 204];

// Asserts the response is a successful Send Email response from the Send Email action itself.
function expectSuccessfulSendEmail(response: Response, pageLabel: string) {
  const status = response.status();
  expect(
    SUCCESS_STATUSES,
    `Send Email on ${pageLabel} returned ${status} ${response.statusText()}; expected one of ${SUCCESS_STATUSES.join(', ')}`,
  ).toContain(status);
  expect(
    response.request().method(),
    `the response on ${pageLabel} is not from a Send Email request (method is GET)`,
  ).not.toBe('GET');
  expect(
    new URL(response.url()).pathname.toLowerCase(),
    `the response on ${pageLabel} is not from the Send Email action (path has no "email")`,
  ).toContain('email');
}

// ---- AC-1 ---------------------------------------------------------------------------------
// Assumption: AC-1 clicks Send Email, so it runs only under the safety gate above. Without the gate it
// is skipped and nothing is clicked. The story names no unauthorized identity and no logged-out state
// (the app needs no login), so no negative identity test is written here.

test('AC-1: an ALL_USERS member can use Send Email from Grant Detail and the server allows it', async ({ page }) => {
  const reason = sendGateSkipReason();
  test.skip(reason !== null, reason ?? '');
  useAllUsersIdentity();

  await openGrantDetail(page);
  const response = await clickSendEmail(page, 'Grant Detail');
  expectSuccessfulSendEmail(response, 'Grant Detail');
});

test('AC-1: an ALL_USERS member can use Send Email from Recipient Detail and the server allows it', async ({ page }) => {
  const reason = sendGateSkipReason();
  test.skip(reason !== null, reason ?? '');
  useAllUsersIdentity();

  await openRecipientDetail(page);
  const response = await clickSendEmail(page, 'Recipient Detail');
  expectSuccessfulSendEmail(response, 'Recipient Detail');
});

// ---- AC-2 ---------------------------------------------------------------------------------
// Assumption (test-mode indicator): the story says the Send Email action exposes a test-mode indicator
// in its response. This test assumes the indicator is the text "test mode" (any case) in the response body.
// The check runs only outside Production and only under the safety gate above.

test('AC-2: Send Email from Grant Detail reports test mode when the environment is not Production', async ({ page }) => {
  const reason = sendGateSkipReason();
  test.skip(reason !== null, reason ?? '');
  useAllUsersIdentity();

  await openGrantDetail(page);
  const response = await clickSendEmail(page, 'Grant Detail');
  expectSuccessfulSendEmail(response, 'Grant Detail');
  const body = await response.text();
  expect(
    body.toLowerCase(),
    'the Send Email response from Grant Detail has no test-mode indicator outside Production',
  ).toContain('test mode');
});

test('AC-2: Send Email from Recipient Detail reports test mode when the environment is not Production', async ({ page }) => {
  const reason = sendGateSkipReason();
  test.skip(reason !== null, reason ?? '');
  useAllUsersIdentity();

  await openRecipientDetail(page);
  const response = await clickSendEmail(page, 'Recipient Detail');
  expectSuccessfulSendEmail(response, 'Recipient Detail');
  const body = await response.text();
  expect(
    body.toLowerCase(),
    'the Send Email response from Recipient Detail has no test-mode indicator outside Production',
  ).toContain('test mode');
});
