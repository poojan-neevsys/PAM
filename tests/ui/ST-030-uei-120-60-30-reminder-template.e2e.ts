import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-030: UEI 120 / 60 / 30 Day Reminder template in Send Email (postman-pam-04), TPL-01.
// Pages: Send Email form (opened from Grant Detail, as in ST-019). The story names no URLs,
// no seeded data and no field names except "Body" and the template text, so the rest is
// stated as assumptions below. The tests only read the form; they never click Send and
// create, change or delete no data.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const TEMPLATE_NAME = 'UEI 120 / 60 / 30 Day Reminder';

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link on the home page (same as ST-019).
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption: the Send Email action is a button (or link) named exactly "Send Email".
function sendEmailButton(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Send Email', exact: true })
    .or(page.getByRole('link', { name: 'Send Email', exact: true }));
}

// Assumption: the template is chosen from a native select labelled "Template".
// Assumption: the message text is in a field labelled "Body" (the story names it "the Body").
function templateField(page: Page): Locator {
  return page.getByLabel('Template', { exact: true });
}

function bodyField(page: Page): Locator {
  return page.getByLabel('Body', { exact: true });
}

// Opens Grant Detail for the seeded grant, then opens the Send Email form and waits for it.
async function openSendEmailForm(page: Page) {
  const name = grantName();
  await page.goto('/');
  const grantControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(grantControl, `grant "${name}" is not displayed`).toBeVisible();
  await grantControl.click();
  const button = sendEmailButton(page);
  await expect(button, '"Send Email" is not shown on Grant Detail').toBeVisible();
  await button.click();
  await expect(
    templateField(page),
    'the Send Email form with a "Template" field did not open',
  ).toBeVisible();
}

// Escapes text so that it matches literally inside a RegExp.
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

// Literal story text as a regex fragment. Every space may be a line break or several spaces,
// so line wrapping in the text box does not cause a false failure. Words and punctuation
// must still match exactly.
function literal(text: string): string {
  return escapeRegex(text).replace(/ /g, '\\s+');
}

// A placeholder was replaced by a real value: any non-empty text without '#' or line breaks.
const REPLACED_VALUE = '[^#\\n]+?';

// Assumption: "[120 / 60 / 30]" in the story is the choice of one reminder period, so the
// body must say 120, 60 or 30 days.
const PERIOD = '(?:120|60|30)';

// The full expected Body, from the first word to the sign-off, with placeholders replaced.
// Assumption: the sender's signature line is any non-empty text after "Thank you,"; the story
// does not give the signature text.
const EXPECTED_BODY = new RegExp(
  '^' +
    literal('This is a courtesy message to inform you that the SAM.gov registration for ') +
    REPLACED_VALUE +
    literal(' with UEI ') +
    REPLACED_VALUE +
    literal(' is set to expire on ') +
    REPLACED_VALUE +
    literal('. This is your ') +
    PERIOD +
    literal(
      '-day reminder to renew your registration at SAM.gov to avoid any delays with accessing your grant. Be sure to verify that your organization\'s information is up to date and accurate.',
    ) +
    '\\s+' +
    literal('If you have any questions, please contact your Grants Management Team. Thank you,') +
    '\\s+\\S[\\s\\S]*$',
);

// AC-1: the template is offered in Send Email under the name from TPL-01.
test('AC-1: Send Email offers the template "UEI 120 / 60 / 30 Day Reminder"', async ({ page }) => {
  await openSendEmailForm(page);
  await expect(
    templateField(page).getByRole('option', { name: TEMPLATE_NAME, exact: true }),
    `the template "${TEMPLATE_NAME}" is not offered in Send Email`,
  ).toHaveCount(1);
});

// AC-1: choosing the template fills the Body with the story text, placeholders replaced,
// ending with "If you have any questions ... Thank you," and a signature line.
test('AC-1: choosing the template fills the Body with the reminder text, ending with the sign-off and signature line', async ({ page }) => {
  await openSendEmailForm(page);
  await templateField(page).selectOption({ label: TEMPLATE_NAME });
  await expect(
    bodyField(page),
    'the Body does not read the UEI 120 / 60 / 30 Day Reminder text after the template is chosen',
  ).toHaveValue(EXPECTED_BODY);
});

// AC-1 (negative): after the template is chosen, no ### placeholder is left in the Body.
test('AC-1: the Body has no unreplaced ### placeholder after the template is chosen', async ({ page }) => {
  await openSendEmailForm(page);
  await templateField(page).selectOption({ label: TEMPLATE_NAME });
  await expect(bodyField(page), 'the Body is still empty after the template is chosen').not.toHaveValue('');
  await expect(
    bodyField(page),
    'the Body still shows a ### placeholder instead of the replaced value',
  ).not.toHaveValue(/###/);
});

// AC-1 (negative): the Body must not be filled with the story text before a template is chosen.
test('AC-1: the reminder text is not in the Body before the template is chosen', async ({ page }) => {
  await openSendEmailForm(page);
  await expect(
    bodyField(page),
    'the reminder text is already in the Body before the template is chosen',
  ).not.toHaveValue(EXPECTED_BODY);
});
