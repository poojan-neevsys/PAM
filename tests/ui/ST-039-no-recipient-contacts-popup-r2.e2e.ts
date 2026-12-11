import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-039: Prompt when no recipient contacts exist (postman-pam-04), requirement POP-09 (pop-up rule)
// and PF-10 (Send Email from a grant or recipient). This file replaces the button checks in
// ST-039-no-recipient-contacts-popup.e2e.ts: the Close and Add Recipient Contact buttons are checked
// only inside the pop-up container, not anywhere on the page. The story names no URLs and no seeded
// data, so the tests reach Send Email from Grant Detail the same way ST-019 and ST-035 do. They
// create no data and delete nothing. Nothing is sent: the pop-up is checked before any email could be sent.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// The exact pop-up text from POP-09.
const POPUP_TEXT =
  'There are no recipient contacts on this grant. Add a recipient contact before sending an email.';

// Assumption (fixture): the environment already contains one grant with no recipient contacts.
// Its name is read from GRANT_NO_RECIPIENTS_NAME. The story does not say how such a grant is created,
// so the test does not create or change it.
function grantWithoutRecipientsName(): string {
  const name = process.env.GRANT_NO_RECIPIENTS_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NO_RECIPIENTS_NAME must name a seeded grant that has no recipient contacts');
  }
  return name;
}

// Assumption (fixture) for the negative control: GRANT_NAME names a seeded grant that does have
// recipient contacts (the same grant the other Send Email tests use).
function grantWithRecipientsName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant that has recipient contacts');
  }
  return name;
}

// Opens Grant Detail for the named grant from the home page and waits until it is shown.
// Assumption: the grant is reachable as a link (or table cell) on the home page, as in ST-019 and ST-035.
// Assumption: Grant Detail is titled "Grant Detail" on the page.
async function openGrantDetail(page: Page, name: string) {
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

// Assumption: Send Email is a button (or link) named exactly "Send Email" on Grant Detail.
// Clicks Send Email on Grant Detail. Nothing else is filled in or submitted.
async function startSendEmail(page: Page, grantName: string) {
  await openGrantDetail(page, grantName);
  const sendEmail = page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }))
    .first();
  await expect(sendEmail, '"Send Email" is not shown on Grant Detail').toBeVisible();
  await sendEmail.click();
}

// Returns the pop-up container: the dialog that holds the POP-09 text, or, if the pop-up is not
// built as a dialog, the nearest ancestor of the text that contains a button.
// Assumption: the story does not say how the pop-up is built, so both forms are accepted.
// All button checks are made on this container, so buttons elsewhere on the page do not count.
function popupContainer(page: Page): Locator {
  const text = page.getByText(POPUP_TEXT, { exact: true });
  return page
    .getByRole('dialog')
    .filter({ hasText: POPUP_TEXT })
    .or(text.locator('xpath=ancestor::*[.//button][1]'))
    .first();
}

// AC-1 (testable): Given the grant has no recipient contacts, when I start Send Email, a pop-up shows
// the POP-09 text with the Close and Add Recipient Contact buttons.
// Assumption: the "[Confirm] exact text" marker in POP-09 means the text must match exactly, as given.
test('AC-1: starting Send Email on a grant with no recipient contacts shows the exact pop-up text', async ({ page }) => {
  await startSendEmail(page, grantWithoutRecipientsName());

  await expect(
    page.getByText(POPUP_TEXT, { exact: true }),
    'the pop-up does not show the exact text "There are no recipient contacts on this grant. Add a recipient contact before sending an email."',
  ).toBeVisible();
});

// AC-1 (testable): the Close button is inside the pop-up container.
// Assumption: the pop-up is the dialog (or the nearest container of the text with buttons) described above.
test('AC-1: the no-recipient pop-up has a Close button inside the pop-up', async ({ page }) => {
  await startSendEmail(page, grantWithoutRecipientsName());

  const popup = popupContainer(page);
  await expect(
    popup,
    'no pop-up container holds the text "There are no recipient contacts on this grant. Add a recipient contact before sending an email."',
  ).toBeVisible();
  await expect(
    popup.getByText(POPUP_TEXT, { exact: true }),
    'the pop-up container does not hold the exact POP-09 text',
  ).toBeVisible();
  await expect(
    popup.getByRole('button', { name: 'Close', exact: true }),
    'the no-recipient pop-up has no "Close" button inside the pop-up',
  ).toBeVisible();
});

// AC-1 (testable): the Add Recipient Contact button is inside the pop-up container.
// Assumption: the pop-up is the dialog (or the nearest container of the text with buttons) described above.
test('AC-1: the no-recipient pop-up has an Add Recipient Contact button inside the pop-up', async ({ page }) => {
  await startSendEmail(page, grantWithoutRecipientsName());

  const popup = popupContainer(page);
  await expect(
    popup,
    'no pop-up container holds the text "There are no recipient contacts on this grant. Add a recipient contact before sending an email."',
  ).toBeVisible();
  await expect(
    popup.getByText(POPUP_TEXT, { exact: true }),
    'the pop-up container does not hold the exact POP-09 text',
  ).toBeVisible();
  await expect(
    popup.getByRole('button', { name: 'Add Recipient Contact', exact: true }),
    'the no-recipient pop-up has no "Add Recipient Contact" button inside the pop-up',
  ).toBeVisible();
});

// AC-1 (testable), negative control: a grant that does have recipient contacts does not show the
// pop-up. The test waits for the Send Email form to appear (PF-10 names the From, To and CC fields)
// before checking for the pop-up, so the absence is not checked too early.
// Assumption: the Send Email form has a field labelled "To" once it opens.
test('AC-1: starting Send Email on a grant with recipient contacts does not show the pop-up', async ({ page }) => {
  await startSendEmail(page, grantWithRecipientsName());

  await expect(
    page.getByLabel('To', { exact: true }),
    'the Send Email form did not open (no "To" field), so the pop-up absence cannot be checked',
  ).toBeVisible();
  await expect(
    page.getByText(POPUP_TEXT, { exact: true }),
    'the no-recipient pop-up is shown for a grant that has recipient contacts',
  ).toHaveCount(0);
});
