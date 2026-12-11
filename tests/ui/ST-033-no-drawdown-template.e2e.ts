import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-033: No Drawdown template (postman-pam-04), requirement TPL-04.
// Template list and placeholders: BR-EML-01, BR-EML-02. The story names no URLs and no seeded
// data, so the tests reach Send Email the same way ST-019 does (from Grant Detail of a seeded
// grant) and read the seeded grant name from GRANT_NAME. They create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link on the home page, as in ST-019.
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption: Send Email is a button (or link) named exactly "Send Email" on Grant Detail.
// Assumption: clicking it opens the email form with a "Template" field and a "Body" field.
// The story names those two labels only through the phrase "the template" and "the Body".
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
// the template name exactly as the story gives it, "No Drawdown".
function templatePicker(page: Page): Locator {
  return page.getByLabel('Template', { exact: true });
}

function bodyField(page: Page): Locator {
  return page.getByLabel('Body', { exact: true });
}

// The fixed wording of TPL-04's first sentence. The placeholder values are not given in the
// story, so each placeholder is matched as any text (".+?"). The unreplaced-placeholder check
// is a separate assertion in the tests below.
const DRAWDOWN_SENTENCE =
  /there has been no drawdown of funds for Grant .+? and Document Number .+? with Obligation Period from .+?\. All funds should be utilized within the obligation period\./;

const CLOSING_SENTENCE = 'If you have any questions, please contact your Grants Management Team. Thank you,';

// AC-1 (unclear). Assumption made for this criterion: "a non-empty sender-signature line
// immediately after 'Thank you,'" is any non-empty text on a line after "Thank you,". The
// story gives no signature text, so the test checks that such a line exists, not its content.

test('AC-1: Send Email offers the template named "No Drawdown"', async ({ page }) => {
  await openSendEmailForm(page);
  const picker = templatePicker(page);
  await expect(picker, '"Template" field is not shown in Send Email').toBeVisible();
  await expect(
    picker.getByRole('option', { name: 'No Drawdown', exact: true }),
    'the "No Drawdown" template is not offered in Send Email',
  ).toHaveCount(1);
});

test('AC-1: choosing No Drawdown fills the Body with the drawdown text and replaced placeholders', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'No Drawdown' });

  const body = bodyField(page);
  // Web-first assertion: waits until the template text appears in the Body.
  await expect(
    body,
    'the Body does not contain the No Drawdown text after choosing the template',
  ).toHaveValue(DRAWDOWN_SENTENCE);

  const value = await body.inputValue();
  expect(
    value,
    'the No Drawdown Body still contains unreplaced ### placeholders',
  ).not.toContain('###');
  expect(value).toMatch(DRAWDOWN_SENTENCE);
});

test('AC-1: the No Drawdown Body ends with the closing sentence and a sender signature line', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'No Drawdown' });

  const body = bodyField(page);
  await expect(
    body,
    'the Body does not contain the closing sentence after choosing No Drawdown',
  ).toHaveValue(new RegExp(CLOSING_SENTENCE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

  const value = await body.inputValue();
  expect(
    value,
    'the closing sentence is not the exact wording required by TPL-04',
  ).toContain(CLOSING_SENTENCE);

  // Assumption (see AC-1 note above): a non-empty line after "Thank you," is the signature.
  const afterThankYou = value.slice(value.indexOf('Thank you,') + 'Thank you,'.length);
  const signatureLines = afterThankYou
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  expect(
    signatureLines.length,
    'no non-empty sender signature line follows "Thank you," in the No Drawdown Body',
  ).toBeGreaterThan(0);
});

test('AC-1: the closing sentence comes after the drawdown sentence in the No Drawdown Body', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'No Drawdown' });

  const body = bodyField(page);
  await expect(body, 'the Body is not filled after choosing No Drawdown').toHaveValue(DRAWDOWN_SENTENCE);

  const value = await body.inputValue();
  const drawdownAt = value.search(DRAWDOWN_SENTENCE);
  const closingAt = value.indexOf(CLOSING_SENTENCE);
  expect(drawdownAt, 'the drawdown sentence is missing from the Body').toBeGreaterThanOrEqual(0);
  expect(
    closingAt,
    'the closing sentence "If you have any questions ... Thank you," is missing from the Body',
  ).toBeGreaterThan(drawdownAt);
});
