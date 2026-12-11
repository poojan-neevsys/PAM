import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-031: UEI Expired Reminder template (postman-pam-04), TPL-02, BR-EML-01, BR-EML-02.
// Page: Send Email (reached from Grant Detail, as in ST-019). The story names no URLs, no
// seeded data and no control types, so the tests read a seeded grant name from an environment
// variable and use the labels the story names ("Template", "Body"). They create no data and
// delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const TEMPLATE_NAME = 'UEI Expired Reminder';

// The fixed wording of TPL-02, as quoted in the story (placeholders not yet replaced).
const REQUIRED_SENTENCE =
  'the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### has expired on ###ExpirationDate###. Please start the renewal process for your UEI registration at SAM.gov to access your grant.';
const CLOSING_TEXT =
  'If you have any questions, please contact your Grants Management Team. Thank you,';

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link (or grid cell) on the home page, as in ST-019.
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption: the Send Email action is a button (or link) named exactly "Send Email".
function sendEmailControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }));
}

// Assumption: the template is chosen from a combobox labelled "Template" (the story says
// "I choose the template" and names the Template list in BR-EML-01). If the control is a
// different type, this helper is the only place that needs changing.
function templateChooser(page: Page): Locator {
  return page.getByRole('combobox', { name: 'Template', exact: true });
}

// The wording the Body field must contain once the template is chosen, with the placeholders
// replaced. The replaced values are not known in advance, so each must be non-empty text on one line.
const FILLED_SENTENCE = new RegExp(
  'the SAM\\.gov registration for [^\\n]+? with UEI [^\\n]+? has expired on [^\\n]+?\\. ' +
    'Please start the renewal process for your UEI registration at SAM\\.gov to access your grant\\.',
);

// Opens the Send Email form from the seeded grant and waits until the "Body" field is shown.
// Assumption: the Send Email form has a field labelled "Body" (named in the story).
async function openSendEmail(page: Page): Promise<Locator> {
  const name = grantName();
  await page.goto('/');
  const grantControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(grantControl, `grant "${name}" is not displayed`).toBeVisible();
  await grantControl.click();
  await expect(sendEmailControl(page), '"Send Email" is not shown on Grant Detail').toBeVisible();
  await sendEmailControl(page).click();
  const body = page.getByLabel('Body', { exact: true });
  await expect(body, 'the Send Email form has no "Body" field').toBeVisible();
  return body;
}

// AC-1: the Send Email form offers the 'UEI Expired Reminder' template in its Template list.
test('AC-1: Send Email offers the UEI Expired Reminder template', async ({ page }) => {
  await openSendEmail(page);
  const chooser = templateChooser(page);
  await expect(chooser, 'the Send Email form has no "Template" field').toBeVisible();
  await expect(
    chooser.getByRole('option', { name: TEMPLATE_NAME, exact: true }),
    `the Template list does not offer "${TEMPLATE_NAME}"`,
  ).toHaveCount(1);
});

// AC-1 (unclear, assumed): the Body must not already contain the template text before a template
// is chosen. This is the negative case for "When I choose the template".
test('AC-1: the Body does not show the UEI Expired Reminder text before the template is chosen', async ({ page }) => {
  const body = await openSendEmail(page);
  await expect(templateChooser(page)).toBeVisible();
  const text = await body.inputValue();
  expect(
    text,
    'the Body already contains the UEI Expired Reminder text before any template is chosen',
  ).not.toMatch(FILLED_SENTENCE);
});

// AC-1 (unclear, assumed): "placeholders replaced" means the Body keeps no ###...### placeholder
// and each replaced value is non-empty text on the same line. The exact values are not known, so
// the test checks their shape, not their content.
test('AC-1: choosing the template fills the Body with the TPL-02 sentence and placeholders replaced', async ({ page }) => {
  const body = await openSendEmail(page);
  await templateChooser(page).selectOption({ label: TEMPLATE_NAME });

  // Wait for the template to fill the Body, then read it.
  await expect(body, 'choosing the template did not fill the Body').toHaveValue(FILLED_SENTENCE);
  const text = await body.inputValue();

  expect(text, 'the Body still contains an unreplaced placeholder').not.toMatch(/###[^#\n]+###/);
  expect(
    text,
    `the Body does not contain the TPL-02 sentence "${REQUIRED_SENTENCE}" with placeholders replaced`,
  ).toMatch(FILLED_SENTENCE);
  expect(
    text,
    `the Body does not contain the closing text "${CLOSING_TEXT}"`,
  ).toContain(CLOSING_TEXT);
});

// AC-1 (unclear, assumed as the story says): the signature line passes if any non-empty line
// follows the closing text. Negative case: the Body must not end right after "Thank you,".
// Assumption: the closing text comes after the TPL-02 sentence, as the story's order states.
test('AC-1: the Body ends with the closing text followed by a non-empty signature line', async ({ page }) => {
  const body = await openSendEmail(page);
  await templateChooser(page).selectOption({ label: TEMPLATE_NAME });
  await expect(body, 'choosing the template did not fill the Body').toHaveValue(FILLED_SENTENCE);
  const text = await body.inputValue();

  const sentenceEnd = text.search(FILLED_SENTENCE);
  const closingAt = text.indexOf(CLOSING_TEXT);
  expect(closingAt, 'the closing text is missing from the Body').toBeGreaterThanOrEqual(0);
  expect(
    sentenceEnd < closingAt,
    'the TPL-02 sentence does not come before the closing text',
  ).toBe(true);

  const afterClosing = text.slice(closingAt + CLOSING_TEXT.length);
  const signatureLines = afterClosing
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  expect(
    signatureLines.length,
    'no non-empty signature line follows the closing text "Thank you,"',
  ).toBeGreaterThan(0);
});
