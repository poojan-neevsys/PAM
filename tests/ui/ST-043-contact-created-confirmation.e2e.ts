import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-043: Show contact created confirmation (postman-pam-04). MSG-02 (ui).
//
// The story gives no URL for the confirmation screen and no field names. The contact is created
// through the same UI flow that ST-007 uses (Grant Detail -> Add Recipient Contact -> New Contact
// -> grant selection -> Save), so the navigation assumptions below are the ones ST-007 already
// documents. The story's "[Confirm]" is read as: the confirmation screen contains the word "Confirm".
//
// Data: the story gives no UI path to delete a contact, so tests create contacts with unique names
// and leave them in place. Tests never edit or delete data they did not create.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Fixture assumptions. The story names no seeded data, so these come from the environment.
//   GRANT_NAMES     comma-separated grant names; the first is the grant the flow starts from
//   RECIPIENT_UEI   a valid recipient UEI for the Organization field
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-043 tests`);
  }
  return value;
}

function grantNames(): string[] {
  const names = requireEnv('GRANT_NAMES')
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '');
  if (names.length === 0) {
    throw new Error('GRANT_NAMES must list at least one seeded grant name');
  }
  return names;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Unique data per test: fixed prefix, run tag, worker index and a counter.
let created = 0;
function uniqueContact(workerIndex: number): { name: string; email: string } {
  created += 1;
  const tag = (process.env.TEST_RUN_TAG ?? 'local').replace(/[^A-Za-z0-9]/g, '');
  return {
    name: `PAM ST-043 ${tag} w${workerIndex} n${created}`,
    email: `pam.st043.${tag}.w${workerIndex}.n${created}@example.test`,
  };
}

// ---- Navigation and form helpers (same assumptions as ST-007) ------------------------------

// Assumption: opening a grant from the start page uses a link with the grant name.
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
  await expect(
    addRecipientControl(page),
    `Grant Detail for "${grant}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail.
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: the control that opens the new-contact form is named "New Contact".
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Field by its label as the story spells it. A trailing "*" (required) is optional.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

// Assumption: "Continue" or "Next" moves between steps.
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: "Save" is the button that saves the contact on the last step before confirmation.
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: grants are chosen on a step by checkboxes named after the grant.
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

async function fillNewContact(page: Page, name: string, email: string) {
  await field(page, 'Full Name').fill(name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(email);
}

// Creates a contact from Grant Detail for grants[0], adds the other grants in the list, and saves.
async function createContactOnGrants(page: Page, name: string, email: string, grants: string[]) {
  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'Full Name'), 'the new-contact form did not open').toBeVisible();
  await fillNewContact(page, name, email);
  await nextButton(page).click();

  await expect(
    grantCheckbox(page, grants[0]),
    `grant "${grants[0]}" is not pre-selected for the new contact`,
  ).toBeChecked();
  for (const grant of grants.slice(1)) {
    await grantCheckbox(page, grant).check();
  }
  await nextButton(page).click();

  await expect(saveButton(page), 'the Save step is not shown').toBeVisible();
  await saveButton(page).click();
}

// Checks the confirmation screen shown after the save completes.
async function expectConfirmationScreen(page: Page, contactName: string, grants: string[]) {
  await expect(
    page.getByText(/confirm/i).first(),
    'the confirmation screen is not shown after saving the contact',
  ).toBeVisible();
  await expect(
    page.getByText(contactName, { exact: true }).first(),
    `the confirmation screen does not show the contact name "${contactName}"`,
  ).toBeVisible();
  for (const grant of grants) {
    await expect(
      page.getByText(grant, { exact: true }).first(),
      `the confirmation screen does not show the grant "${grant}"`,
    ).toBeVisible();
  }
}

// ---- AC-1 ---------------------------------------------------------------------------------

test('AC-1: after saving a new contact, the confirmation screen shows the contact name and the grant', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await createContactOnGrants(page, contact.name, contact.email, [grants[0]]);

  await expectConfirmationScreen(page, contact.name, [grants[0]]);
});

test('AC-1: with two grants selected, the confirmation screen shows the contact name and both grants', async ({ page }) => {
  // Assumption: the story does not say how many grants a contact can be saved to. This test needs
  // at least two seeded grants and is skipped otherwise.
  const grants = grantNames();
  test.skip(grants.length < 2, 'GRANT_NAMES needs at least two seeded grants for this test');
  const contact = uniqueContact(test.info().workerIndex);
  const selected = [grants[0], grants[1]];

  await createContactOnGrants(page, contact.name, contact.email, selected);

  await expectConfirmationScreen(page, contact.name, selected);
});

test('AC-1: the confirmation screen does not list a grant the contact was not saved to', async ({ page }) => {
  // Negative case. Assumption: the confirmation screen lists only the grants the contact was saved
  // to. This test needs a second seeded grant that is not selected, and is skipped otherwise.
  const grants = grantNames();
  test.skip(grants.length < 2, 'GRANT_NAMES needs at least two seeded grants for this test');
  const contact = uniqueContact(test.info().workerIndex);

  await createContactOnGrants(page, contact.name, contact.email, [grants[0]]);

  await expectConfirmationScreen(page, contact.name, [grants[0]]);
  await expect(
    page.getByText(grants[1], { exact: true }),
    `the confirmation screen lists "${grants[1]}", a grant the contact was not saved to`,
  ).toHaveCount(0);
});
