import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-033: No Drawdown template (postman-pam-04), requirement TPL-04. Round 2: replaces
// ST-033-no-drawdown-template.e2e.ts, whose closing-signature test used a weak assertion.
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

// What must follow the closing sentence, and nothing else (unanchored form, for building the
// end-of-Body pattern below):
//   - exactly one line break (optional spaces/tabs around it are allowed),
//   - then one non-empty signature line on a single line,
//   - then the end of the Body (only trailing whitespace may follow the signature line).
// Anything else after the signature, a blank line, or a second line fails this match.
const SIGNATURE_TAIL_SOURCE = String.raw`[ \t]*\r?\n[ \t]*\S[^\r\n]*\s*$`;

// Same pattern anchored at the start, for checking the text that follows the closing sentence.
const SIGNATURE_AFTER_CLOSING = new RegExp('^' + SIGNATURE_TAIL_SOURCE);

// AC-1 (unclear). Assumption made for this criterion: "a non-empty sender-signature line
// immediately after 'Thank you,'" is a single non-empty line that starts on the line directly
// after "Thank you," (one line break in between) and is the last content of the Body. The story
// gives no signature text, so the test checks the position and non-emptiness, not its content.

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
  // Web-first assertion: waits until the Body ends with the closing sentence, one line break,
  // one non-empty signature line, and nothing after that line (only trailing whitespace).
  const endsWithSignature = new RegExp(
    CLOSING_SENTENCE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + SIGNATURE_TAIL_SOURCE,
  );
  await expect(
    body,
    'the Body does not end with "Thank you," followed directly by one sender signature line',
  ).toHaveValue(endsWithSignature);

  const value = await body.inputValue();
  const closingAt = value.indexOf(CLOSING_SENTENCE);
  expect(
    closingAt,
    'the closing sentence is not the exact wording required by TPL-04',
  ).toBeGreaterThanOrEqual(0);

  // The signature must come directly after the closing sentence, with only the expected line break.
  const afterClosing = value.slice(closingAt + CLOSING_SENTENCE.length);
  expect(
    afterClosing,
    'the sender signature line does not follow "Thank you," directly (only one line break allowed, then one non-empty line, then the end of the Body)',
  ).toMatch(SIGNATURE_AFTER_CLOSING);

  // Nothing may follow the signature line: the signature line is the last non-blank content.
  const signatureLine = afterClosing.replace(/^[ \t]*\r?\n/, '').trimEnd();
  expect(
    signatureLine.length,
    'the sender signature line is empty',
  ).toBeGreaterThan(0);
  expect(
    signatureLine,
    'the sender signature line spans more than one line or has content after it',
  ).not.toMatch(/\r?\n/);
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
