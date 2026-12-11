import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-035: Custom Email template (postman-pam-04), requirement TPL-06.
// Template list and placeholders: BR-EML-01, BR-EML-02. The story names no URLs and no seeded
// data, so the tests reach Send Email the same way ST-019 and ST-033 do (from Grant Detail of a
// seeded grant) and read the seeded grant name from GRANT_NAME. They create no data and delete nothing.
// This revision (r2) replaces the AC-1 ending test of ST-035-custom-email-template.e2e.ts, whose
// signature check looked at the whole page. The other AC-1 tests are repeated here unchanged in intent.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link on the home page, as in ST-019 and ST-033.
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption: Send Email is a button (or link) named exactly "Send Email" on Grant Detail.
// Assumption: clicking it opens the email form with a "Template" field and a "Body" field,
// as in ST-033. The story names the template and the body but not the labels.
async function openSendEmailForm(page: Page) {
  const name = grantName();
  await page.goto('/');
  const grantControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(grantControl, `grant "${name}" is not displayed`).toBeVisible();
  await grantControl.click();

  const sendEmail = page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }))
    .first();
  await expect(sendEmail, '"Send Email" is not shown on Grant Detail').toBeVisible();
  await sendEmail.click();

  await expect(
    bodyField(page),
    'the Send Email form with a "Body" field is not shown',
  ).toBeVisible();
}

// Assumption: the template is picked from a dropdown labelled "Template" whose option text is
// the template name exactly as the story gives it, "Custom Email".
function templatePicker(page: Page): Locator {
  return page.getByLabel('Template', { exact: true });
}

function bodyField(page: Page): Locator {
  return page.getByLabel('Body', { exact: true });
}

// The email form: the dialog or form element that holds the Body field. Scoping to it keeps the
// ending check away from unrelated page text.
// Assumption: the chosen template's text (closing sentence and signature line) is shown inside
// this email form, not elsewhere on the page.
function emailForm(page: Page): Locator {
  return page
    .locator('form')
    .or(page.getByRole('dialog'))
    .filter({ has: bodyField(page) })
    .first();
}

// The fixed closing sentence of every template (TPL-06).
const CLOSING_SENTENCE = 'If you have any questions, please contact your Grants Management Team. Thank you,';

// Returns the non-empty lines of the email form's visible text, in order.
async function formLines(form: Locator): Promise<string[]> {
  const text = await form.innerText();
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

// AC-1 (testable): the Custom Email template is offered in Send Email. Negative: it is not offered twice.
test('AC-1: Send Email offers the template named "Custom Email"', async ({ page }) => {
  await openSendEmailForm(page);
  const picker = templatePicker(page);
  await expect(picker, '"Template" field is not shown in Send Email').toBeVisible();
  await expect(
    picker.getByRole('option', { name: 'Custom Email', exact: true }),
    'the "Custom Email" template is not offered in Send Email',
  ).toHaveCount(1);
});

// AC-1 (testable): choosing Custom Email leaves the Body empty for the user to write.
// The selected-option check makes sure the template was really chosen, so the empty Body is not
// just the untouched default of the form.
test('AC-1: choosing Custom Email leaves the Body empty', async ({ page }) => {
  await openSendEmailForm(page);
  const picker = templatePicker(page);
  await picker.selectOption({ label: 'Custom Email' });
  await expect(
    picker.getByRole('option', { name: 'Custom Email', exact: true, selected: true }),
    'the "Custom Email" template is not the chosen template',
  ).toHaveCount(1);

  await expect(
    bodyField(page),
    'the Body is not empty after choosing Custom Email; it must be empty for the user to write',
  ).toHaveValue('');
});

// AC-1 (testable): the empty Body can be written in by the user. Negative: the Body is not
// read-only and does not keep text other than what the user wrote.
test('AC-1: the user can write their own text into the empty Custom Email Body', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'Custom Email' });

  const body = bodyField(page);
  await expect(body, 'the Body is not empty after choosing Custom Email').toHaveValue('');

  const typed = 'Custom Email test text for ST-035';
  await body.fill(typed);
  await expect(
    body,
    'the Body does not keep the text the user wrote into it',
  ).toHaveValue(typed);
});

// AC-1 (testable): the template ends with the closing sentence, followed by the sender's signature line.
// Assumption: the template text is shown in the email form (see emailForm). The closing sentence must
// be on its own line, exactly as TPL-06 gives it, and the signature line must be the line directly
// after it inside that form. The story gives no signature text, so only a non-empty line is required.
// Negative: a form without the closing sentence fails, and a closing sentence with nothing after it fails.
test('AC-1: the Custom Email template ends with the closing sentence followed by a signature line', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'Custom Email' });

  const form = emailForm(page);
  await expect(form, 'the Send Email form is not shown').toBeVisible();

  // Waits until the closing sentence is shown inside the email form.
  await expect
    .poll(
      async () => (await formLines(form)).some((line) => line.includes(CLOSING_SENTENCE)),
      { message: 'the Custom Email template does not show the closing sentence "If you have any questions, please contact your Grants Management Team. Thank you,"' },
    )
    .toBe(true);

  const lines = await formLines(form);
  const closingIndexes = lines
    .map((line, index) => (line.includes(CLOSING_SENTENCE) ? index : -1))
    .filter((index) => index >= 0);
  expect(
    closingIndexes.length,
    'the closing sentence must appear exactly once in the Custom Email template',
  ).toBe(1);

  const closing = closingIndexes[0];
  expect(
    lines[closing],
    'the closing sentence must be on its own line as the exact wording required by TPL-06',
  ).toBe(CLOSING_SENTENCE);

  // The signature line is the line immediately after the closing sentence, within the form.
  const signature = lines[closing + 1];
  expect(
    signature,
    'no sender signature line directly follows "Thank you," in the Custom Email template',
  ).toBeDefined();
  expect(
    signature.length,
    'the sender signature line after "Thank you," is empty',
  ).toBeGreaterThan(0);
  expect(
    signature,
    'the line after "Thank you," repeats the closing sentence instead of a signature',
  ).not.toContain(CLOSING_SENTENCE);
});
