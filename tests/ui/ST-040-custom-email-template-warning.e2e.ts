import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-040: Warn when Custom Email template is chosen (postman-pam-04), requirement POP-10.
// Trigger: Send Email, Custom template. The pop-up text must be exactly the POP-10 wording,
// which has no doubled "and" (today's build shows one).
// The story names no URLs and no seeded data, so the tests reach Send Email the same way
// ST-035 does (from Grant Detail of a seeded grant) and read the seeded grant name from GRANT_NAME.
// They create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Text of the pop-up, exactly as POP-10 gives it.
const WARNING_TEXT =
  'You have selected the Custom Email template. Review and fill in the message body before sending.';

// Assumption (fixture): the environment already contains one grant. Its name is read from
// GRANT_NAME and it is reachable as a link on the home page, as in ST-035.
function grantName(): string {
  const name = process.env.GRANT_NAME ?? '';
  if (!name) {
    throw new Error('GRANT_NAME must name a seeded grant');
  }
  return name;
}

// Assumption: Send Email is a button (or link) named exactly "Send Email" on Grant Detail,
// and clicking it opens the email form with a "Template" field, as in ST-035.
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
    templatePicker(page),
    'the Send Email form with a "Template" field is not shown',
  ).toBeVisible();
}

// Assumption: the template is picked from a dropdown labelled "Template"; the option text is
// the template name "Custom Email" as the story gives it.
function templatePicker(page: Page): Locator {
  return page.getByLabel('Template', { exact: true });
}

// The pop-up message as a user sees it. An exact match means a doubled "and" would not match.
function warning(page: Page): Locator {
  return page.getByText(WARNING_TEXT, { exact: true });
}

// AC-1 (testable): Given Send Email is open, when I choose the Custom Email template,
// the POP-10 message is shown.
// Assumption: the message is shown as a pop-up or confirmation; the test checks only that the
// exact text is visible, not its container, because the story does not name the pop-up element.
test('AC-1: choosing the Custom Email template shows the warning "You have selected the Custom Email template. Review and fill in the message body before sending."', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'Custom Email' });

  await expect(
    warning(page),
    'the Custom Email warning with the exact POP-10 text is not shown after choosing Custom Email',
  ).toBeVisible();
});

// AC-1 (testable): negative case for the doubled "and". The shown text must not contain
// "and and" in any case; this guards the specific defect the story names.
test('AC-1: the Custom Email warning does not show a doubled "and"', async ({ page }) => {
  await openSendEmailForm(page);
  await templatePicker(page).selectOption({ label: 'Custom Email' });

  const shown = warning(page);
  await expect(
    shown,
    'the Custom Email warning is not shown, so its wording cannot be checked',
  ).toBeVisible();
  const text = (await shown.innerText()).trim();
  expect(
    text,
    'the Custom Email warning has a doubled "and" (for example "Review and and fill in")',
  ).not.toMatch(/\band\s+and\b/i);
  expect(
    text,
    'the Custom Email warning does not have the exact POP-10 wording',
  ).toBe(WARNING_TEXT);
});

// AC-1 (testable): negative case. The warning is triggered only by choosing Custom Email, so it
// must not be shown while Send Email is open and no template has been chosen.
// Assumption: no template is chosen by default when Send Email opens.
test('AC-1: the Custom Email warning is not shown before a template is chosen', async ({ page }) => {
  await openSendEmailForm(page);

  // Waits until the form is ready; the warning must not appear at that point.
  await expect(templatePicker(page)).toBeVisible();
  await expect(
    warning(page),
    'the Custom Email warning is shown before any template is chosen',
  ).toHaveCount(0);
});
