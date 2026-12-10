import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-019: Allow Send Email for all users (postman-pam-04), PERM-13.
// Pages: Grant Detail and Recipient Detail. The story names no URLs, form fields or
// seeded data, so the tests reach the pages the same way the other UI tests in this
// folder do, and read seeded names from environment variables. They create no data
// and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link on the home page. The story does not say where
// grants are listed.
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption (fixture): the environment already contains one recipient contact. Its name is
// read from RECIPIENT_CONTACT_NAME and it is reached as in ST-004/ST-006 (Contacts, By Contact).
function recipientName(): string {
  const name = process.env.RECIPIENT_CONTACT_NAME ?? '';
  if (!name) {
    throw new Error('RECIPIENT_CONTACT_NAME must name a seeded recipient contact');
  }
  return name;
}

// Assumption: the Send Email action is a button (or link) named exactly "Send Email".
function sendEmailButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }));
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
// Assumption: the recipient's detail page is titled "Recipient Detail" (the story name);
// the existing tests call the same page "Contact Detail", so either title is accepted.
async function openRecipientDetail(page: Page) {
  const name = recipientName();
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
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

// Clicks Send Email and returns the first non-GET response the click caused on the app's origin.
// Assumption: clicking Send Email sends the request straight away (no form has to be filled in
// first). The story names no form fields, so none are filled in here.
async function clickSendEmailAndGetResponse(page: Page) {
  const appOrigin = new URL(page.url()).origin;
  const button = sendEmailButton(page);
  await expect(button, '"Send Email" is not shown to an ALL_USERS member').toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() !== 'GET' && new URL(r.url()).origin === appOrigin,
    ),
    button.click(),
  ]);
  return response;
}

test('AC-1: an ALL_USERS member is allowed to use Send Email from Grant Detail', async ({ page }) => {
  await openGrantDetail(page);
  const response = await clickSendEmailAndGetResponse(page);
  // The server must not refuse the action for lack of permission. Other statuses (for
  // example a validation error for an empty form) are not an authorization failure.
  expect(
    response.status(),
    'the server refused Send Email from Grant Detail for an ALL_USERS member (401 Unauthorized)',
  ).not.toBe(401);
  expect(
    response.status(),
    'the server refused Send Email from Grant Detail for an ALL_USERS member (403 Forbidden)',
  ).not.toBe(403);
});

test('AC-1: an ALL_USERS member is allowed to use Send Email from Recipient Detail', async ({ page }) => {
  await openRecipientDetail(page);
  const response = await clickSendEmailAndGetResponse(page);
  expect(
    response.status(),
    'the server refused Send Email from Recipient Detail for an ALL_USERS member (401 Unauthorized)',
  ).not.toBe(401);
  expect(
    response.status(),
    'the server refused Send Email from Recipient Detail for an ALL_USERS member (403 Forbidden)',
  ).not.toBe(403);
});

// Assumption: the environment name is given by ENVIRONMENT_NAME. When it is unset the
// environment is treated as not Production, so the test checks test mode.
// Assumption: the Send Email response carries a test-mode indicator, which is the text
// "test mode" (any case) in the response body, as the story says the action exposes one.
test('AC-2: Send Email from Grant Detail reports test mode when the environment is not Production', async ({ page }) => {
  const environment = (process.env.ENVIRONMENT_NAME ?? '').trim().toLowerCase();
  test.skip(environment === 'production', 'environment is Production; test mode does not apply');

  await openGrantDetail(page);
  const response = await clickSendEmailAndGetResponse(page);
  const body = await response.text();
  expect(
    body.toLowerCase(),
    'the Send Email response from Grant Detail has no test-mode indicator outside Production',
  ).toContain('test mode');
});

// Assumption: same environment rule and response indicator as the Grant Detail test above.
test('AC-2: Send Email from Recipient Detail reports test mode when the environment is not Production', async ({ page }) => {
  const environment = (process.env.ENVIRONMENT_NAME ?? '').trim().toLowerCase();
  test.skip(environment === 'production', 'environment is Production; test mode does not apply');

  await openRecipientDetail(page);
  const response = await clickSendEmailAndGetResponse(page);
  const body = await response.text();
  expect(
    body.toLowerCase(),
    'the Send Email response from Recipient Detail has no test-mode indicator outside Production',
  ).toContain('test mode');
});
