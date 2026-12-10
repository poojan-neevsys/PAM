import { test, expect, type Page, type Locator, type Response } from '@playwright/test';

// ST-019: Allow Send Email for all users (postman-pam-04), PERM-13.
// This r2 file replaces ST-019-send-email-all-users.e2e.ts, which is left unchanged.
// Pages: Grant Detail and Recipient Detail. The story names no URLs, form fields, endpoint paths or
// seeded data, so the tests reach the pages the same way the other UI tests in this folder do, and
// read seeded values from environment variables. The tests create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Reads a required environment value. A missing value fails the test with a clear message
// (it does not skip), because BASE_URL is set and the fixture is then expected to exist.
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set for ST-019 tests`);
  }
  return value;
}

// Assumption (ALL_USERS identity): the nValidate environment runs these tests with a session for the
// known ALL_USERS test identity named in ALL_USERS_TEST_USER. The story says the app needs no login,
// so the test does not log in, and it never reads or writes a password. The test cannot check group
// membership itself; membership of this identity is a fixture precondition. The identity is recorded
// in the test report so every run shows which identity was used for both detail pages.
function useAllUsersIdentity(): string {
  const identity = requireEnv('ALL_USERS_TEST_USER');
  test.info().annotations.push({ type: 'ALL_USERS test identity', description: identity });
  return identity;
}

// Assumption (fixture): the environment already contains one grant. Its name is read from GRANT_NAME
// and it is reachable as a link on the home page. The story does not say where grants are listed.
function grantName(): string {
  return requireEnv('GRANT_NAME');
}

// Assumption (fixture): the environment already contains one recipient contact. Its name is read from
// RECIPIENT_CONTACT_NAME and it is reached as in ST-004/ST-006 (Contacts, By Contact).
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
// Assumption: the recipient's detail page is titled "Recipient Detail" (the story name). The existing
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
// whose URL path contains "email". The story names no endpoint path, so this is the only way to tell
// the Send Email response apart from other requests.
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

// Asserts the response is a successful Send Email response, not a refusal or a server error.
function expectSuccessfulSendEmail(response: Response, pageLabel: string) {
  const status = response.status();
  expect(
    status,
    `Send Email on ${pageLabel} returned ${status} ${response.statusText()}; expected a 2xx success`,
  ).toBeGreaterThanOrEqual(200);
  expect(
    status,
    `Send Email on ${pageLabel} returned ${status} ${response.statusText()}; expected a 2xx success`,
  ).toBeLessThan(300);
  expect(
    new URL(response.url()).pathname.toLowerCase(),
    `the response on ${pageLabel} is not from the Send Email action`,
  ).toContain('email');
}

// ---- AC-1 ---------------------------------------------------------------------------------
// AC-1 negative cases: the story names no unauthorized identity and no logged-out state (the app needs
// no login), so no negative identity test is written. The 2xx check above fails on 401, 403, 404 and 5xx.

test('AC-1: an ALL_USERS member can use Send Email from Grant Detail and the server allows it', async ({ page }) => {
  useAllUsersIdentity();
  await openGrantDetail(page);
  const response = await clickSendEmail(page, 'Grant Detail');
  expectSuccessfulSendEmail(response, 'Grant Detail');
});

test('AC-1: an ALL_USERS member can use Send Email from Recipient Detail and the server allows it', async ({ page }) => {
  useAllUsersIdentity();
  await openRecipientDetail(page);
  const response = await clickSendEmail(page, 'Recipient Detail');
  expectSuccessfulSendEmail(response, 'Recipient Detail');
});

// ---- AC-2 ---------------------------------------------------------------------------------
// Assumption (environment): ENVIRONMENT_NAME must be explicitly set to one of the non-Production names
// below. Unset or unknown values skip the test; they are never treated as non-Production.
const NON_PRODUCTION_ENVIRONMENTS = ['test', 'qa', 'dev'];

// Assumption (no real email): EMAIL_TEST_MODE_CONFIRMED must be "true". Setting it confirms that the
// email transport for this environment is a test sink and cannot deliver real email. Without it the
// Send Email action is not triggered, so AC-2 cannot send real email.
// Assumption (test-mode indicator): the Send Email response body carries the text "test mode" (any
// case) when the environment is not Production, as the story says the action exposes an indicator.
function confirmedNonProductionEnvironment(): string | null {
  const environment = (process.env.ENVIRONMENT_NAME ?? '').trim().toLowerCase();
  if (!NON_PRODUCTION_ENVIRONMENTS.includes(environment)) {
    return null;
  }
  if ((process.env.EMAIL_TEST_MODE_CONFIRMED ?? '').trim().toLowerCase() !== 'true') {
    return null;
  }
  return environment;
}

const AC2_SKIP_MESSAGE =
  'AC-2 needs ENVIRONMENT_NAME set to test, qa or dev and EMAIL_TEST_MODE_CONFIRMED=true; it does not run otherwise';

test('AC-2: Send Email from Grant Detail reports test mode when the environment is not Production', async ({ page }) => {
  const environment = confirmedNonProductionEnvironment();
  test.skip(!environment, AC2_SKIP_MESSAGE);
  useAllUsersIdentity();

  await openGrantDetail(page);
  const response = await clickSendEmail(page, 'Grant Detail');
  expectSuccessfulSendEmail(response, 'Grant Detail');
  const body = await response.text();
  expect(
    body.toLowerCase(),
    `the Send Email response from Grant Detail in "${environment}" has no test-mode indicator`,
  ).toContain('test mode');
});

test('AC-2: Send Email from Recipient Detail reports test mode when the environment is not Production', async ({ page }) => {
  const environment = confirmedNonProductionEnvironment();
  test.skip(!environment, AC2_SKIP_MESSAGE);
  useAllUsersIdentity();

  await openRecipientDetail(page);
  const response = await clickSendEmail(page, 'Recipient Detail');
  expectSuccessfulSendEmail(response, 'Recipient Detail');
  const body = await response.text();
  expect(
    body.toLowerCase(),
    `the Send Email response from Recipient Detail in "${environment}" has no test-mode indicator`,
  ).toContain('test mode');
});
