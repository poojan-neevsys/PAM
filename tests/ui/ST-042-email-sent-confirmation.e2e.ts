import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-042: Show email sent confirmation (postman-pam-04), requirement MSG-01.
// Page: confirmation screen. Text: "email sent to [addresses]". Button: "Confirm".
// The story names no URLs, form fields or seeded data. The tests reach the app the same way
// ST-019 does and read seeded data from environment variables. They create no data and
// delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the environment contains one grant whose name is in GRANT_NAME, and
// it is reachable as a link on the home page (as in ST-019).
function grantName(): string {
  const name = (process.env.GRANT_NAME ?? '').trim();
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption (fixture): EMAIL_RECIPIENTS holds the test mailbox address(es) the email is sent
// to, separated by commas. The confirmation must name each of them.
function recipientAddresses(): string[] {
  const addresses = (process.env.EMAIL_RECIPIENTS ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter((a) => a.length > 0);
  if (addresses.length === 0) {
    throw new Error('EMAIL_RECIPIENTS must list at least one test address');
  }
  return addresses;
}

// The story does not name the action that sends an email. Assumption: it is the "Send Email"
// button (or link) on Grant Detail, as in ST-019.
function sendEmailButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }));
}

// The confirmation message, "email sent to [addresses]" (MSG-01). Matched case-insensitively.
function confirmationMessage(page: Page): Locator {
  return page.getByText(/email sent to/i);
}

// Opens Grant Detail for the seeded grant and waits until the page is shown.
// Assumption: Grant Detail is titled "Grant Detail" on the page (as in ST-019).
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

// Clicks Send Email and waits for the send request to complete on the app's origin.
// Returns the response so the test can check that the send succeeded.
async function sendEmailAndWait(page: Page) {
  const appOrigin = new URL(page.url()).origin;
  const button = sendEmailButton(page);
  await expect(button, '"Send Email" is not shown on Grant Detail').toBeVisible();
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() !== 'GET' && new URL(r.url()).origin === appOrigin,
    ),
    button.click(),
  ]);
  return response;
}

// Assumption: the test uses a fresh page, so no confirmation from an earlier test is shown.
// Before sending, the confirmation text must not be on the page at all.
test('AC-1: no email sent confirmation is shown before an email is sent', async ({ page }) => {
  await openGrantDetail(page);
  await expect(
    confirmationMessage(page),
    'an "email sent to" confirmation is shown before any email was sent',
  ).toHaveCount(0);
});

// Assumption: "When sending completes" means the send request returns a successful (2xx)
// response. The confirmation text is then expected to show on the confirmation screen.
test('AC-1: after sending completes, the confirmation screen says the email was sent to the addresses', async ({ page }) => {
  const addresses = recipientAddresses();
  await openGrantDetail(page);
  const response = await sendEmailAndWait(page);
  expect(
    response.ok(),
    `the send request failed with status ${response.status()}; no confirmation is expected`,
  ).toBeTruthy();

  const message = confirmationMessage(page).first();
  await expect(
    message,
    'the confirmation screen does not show "email sent to" after the send completed',
  ).toBeVisible();
  for (const address of addresses) {
    await expect(
      message,
      `the confirmation does not name the address "${address}"`,
    ).toContainText(address);
  }
});

// Assumption: the confirmation screen shows a button named exactly "Confirm" (MSG-01 [Confirm]).
// The story does not say what Confirm does, so only its presence is checked here.
test('AC-1: the email sent confirmation screen shows a Confirm button', async ({ page }) => {
  await openGrantDetail(page);
  const response = await sendEmailAndWait(page);
  expect(
    response.ok(),
    `the send request failed with status ${response.status()}; no confirmation is expected`,
  ).toBeTruthy();

  await expect(
    page.getByRole('button', { name: 'Confirm', exact: true }),
    'the confirmation screen has no "Confirm" button',
  ).toBeVisible();
  await expect(
    confirmationMessage(page).first(),
    'the confirmation screen does not show "email sent to"',
  ).toBeVisible();
});
