import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-035: Custom Email template (postman-pam-04), requirement TPL-06.
// Template list and placeholders: BR-EML-01, BR-EML-02. The story names no URLs and no seeded
// data, so the tests reach Send Email the same way ST-019 and ST-033 do (from Grant Detail of a
// seeded grant) and read the seeded grant name from GRANT_NAME. They create no data and delete nothing.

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
    page.getByLabel('Body', { exact: true }),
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

// The fixed closing sentence of every template (TPL-06). The story says the template ends with it,
// followed by the sender's signature line.
const CLOSING_SENTENCE = 'If you have any questions, please contact your Grants Management Team. Thank you,';

// Assumption for the ending: the closing sentence and the signature line are fixed template text
// shown on the email form next to the Body, not text the user must type into the Body. The story
// says the Body is empty for the user to write, so the Body field itself must be empty.
// Assumption: the signature line is any non-empty line after "Thank you," (the story gives no
// signature text, so its content is not checked).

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

  const body = bodyField(page);
  // Web-first assertion: waits until the Body shows its value after the template was chosen.
  await expect(
    body,
    'the Body is not empty after choosing Custom Email; it must be empty for the user to write',
  ).toHaveValue('');
});

// AC-1 (testable): the empty Body can be written in by the user. Negative: the Body is not
// read-only and does not take the closing text as its content.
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

// AC-1 (testable): the template ends with the closing sentence followed by the sender's signature line.
// Negative: the closing sentence is present and a non-empty signature line follows it.
test('AC-1: the Custom Email template ends with the closing sentence followed by a signature line', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'Custom Email' });

  // Waits until the closing sentence is shown on the form.
  await expect(
    page.getByText(CLOSING_SENTENCE, { exact: false }).first(),
    'the Custom Email template does not show the closing sentence "If you have any questions, please contact your Grants Management Team. Thank you,"',
  ).toBeVisible();

  const text = await page.locator('body').innerText();
  const at = text.indexOf(CLOSING_SENTENCE);
  expect(
    at,
    'the closing sentence is not the exact wording required by TPL-06',
  ).toBeGreaterThanOrEqual(0);

  const afterClosing = text.slice(at + CLOSING_SENTENCE.length);
  const signatureLines = afterClosing
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  expect(
    signatureLines.length,
    'no non-empty sender signature line follows "Thank you," in the Custom Email template',
  ).toBeGreaterThan(0);
});
