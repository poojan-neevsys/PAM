import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-007: Add recipient contact (postman-pam-04). FR-CON-05, POP-11.
//
// Not tested: AC-8 (upstream writeback). The story marks it not_testable, because the
// call is not observable through the app UI or HTTP without external-call instrumentation.
// Open decision D-011 (contact/assignment edits and writeback disabled in production) is
// raised as a question and is not decided here.
//
// Data: the story gives no UI path to delete a contact, so tests create contacts with unique
// names and leave them in place. Tests never edit or delete data they did not create.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const POP_MESSAGE =
  'Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems.';

// Fixture assumptions. The story names no seeded data, so these come from the environment.
// Each test reads them when it runs, so the file still skips cleanly without BASE_URL.
//   GRANT_NAMES                    comma-separated grant names; the first is the grant the flow starts from
//   EXISTING_PAM_CONTACT_NAME      a contact created in PAM (type-ahead can associate it)
//   EXISTING_PAM_CONTACT_EMAIL     the email of that same PAM contact (type-ahead by email)
//   EXISTING_NON_PAM_CONTACT_NAME  an existing contact not created in PAM
//   RECIPIENT_UEI                  a valid recipient UEI for the Organization field
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-007 tests`);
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
// TEST_RUN_TAG is optional and only keeps names apart between separate runs.
let created = 0;
function uniqueContact(workerIndex: number): { name: string; email: string } {
  created += 1;
  const tag = (process.env.TEST_RUN_TAG ?? 'local').replace(/[^A-Za-z0-9]/g, '');
  return {
    name: `PAM ST-007 ${tag} w${workerIndex} n${created}`,
    email: `pam.st007.${tag}.w${workerIndex}.n${created}@example.test`,
  };
}

// ---- Navigation helpers -------------------------------------------------------------------

// Assumption: the start page has links named "Contacts" and grant names (as in ST-006).
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
}

// Assumption: "Add Recipient Contact" is a button or link in the Contacts page header and on
// Grant Detail. The story names it but not the control type.
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Opens Add Recipient Contact from the Contacts page header and waits for step 1.
async function openAddFromContactsHeader(page: Page) {
  await openContactsPage(page);
  await addRecipientControl(page).click();
  await expect(
    searchBox(page),
    'Add Recipient Contact did not open step 1 (search existing contacts) from the Contacts page header',
  ).toBeVisible();
}

// Assumption: opening a grant from the start page uses a link with the grant name.
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
  await expect(
    addRecipientControl(page),
    `Grant Detail for "${grant}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: Grant Detail and Contacts page have tabs named "Contacts" and "History".
function tab(page: Page, name: string): Locator {
  return page
    .getByRole('tab', { name, exact: true })
    .or(page.getByRole('button', { name, exact: true }))
    .or(page.getByRole('link', { name, exact: true }))
    .first();
}

// ---- Form helpers -----------------------------------------------------------------------

// Step 1 search. Assumption: the search box is labelled with the story's words "name or email".
function searchBox(page: Page): Locator {
  return page
    .getByRole('textbox', { name: /name or email/i })
    .or(page.getByRole('combobox', { name: /name or email/i }))
    .first();
}

// Assumption: the control that moves from step 1 to the new-contact form is a button or link
// named "New Contact" (or "Create New Contact"). The story names no such control.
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

// Assumption: "Continue" or "Next" moves between steps. AC-5 names "continue or save".
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: "Save" is the button on the confirmation screen (step 4).
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: a grant is chosen on step 3 by a checkbox named after the grant.
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Fills step 2 (new contact). Organization takes the recipient UEI.
// Assumption: typing the UEI in the Organization field is enough to select the recipient.
async function fillNewContact(page: Page, name: string, email: string) {
  await field(page, 'Full Name').fill(name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(email);
}

// Creates a contact through the full flow, starting from Grant Detail for grants[0], and saves
// it on every grant in the list. Only the test's own contact is created.
async function createPamContact(page: Page, name: string, email: string, grants: string[]) {
  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'Full Name'), 'step 2 (new contact) did not open').toBeVisible();
  await fillNewContact(page, name, email);
  await nextButton(page).click();

  // Step 3: the grant we started from is pre-selected; add the others.
  await expect(grantCheckbox(page, grants[0]), `grant "${grants[0]}" is not pre-selected in step 3`).toBeChecked();
  for (const grant of grants.slice(1)) {
    await grantCheckbox(page, grant).check();
  }
  await nextButton(page).click();

  // Step 4: confirmation, then save.
  await expect(page.getByText(/confirm/i).first(), 'the confirmation screen (step 4) is not shown').toBeVisible();
  await saveButton(page).click();
}

// ---- AC-1 ---------------------------------------------------------------------------------

test('AC-1: typing an existing PAM contact name in step 1 suggests it, and choosing it moves to grant selection', async ({ page }) => {
  const existing = requireEnv('EXISTING_PAM_CONTACT_NAME');
  const grants = grantNames();

  await openAddFromContactsHeader(page);
  await searchBox(page).fill(existing);

  const suggestion = page.getByRole('option', { name: existing, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest the existing contact "${existing}"`).toBeVisible();
  await suggestion.click();

  await nextButton(page).click();
  await expect(
    grantCheckbox(page, grants[0]),
    'after choosing the existing contact, step 3 (grant selection) is not shown',
  ).toBeVisible();
});

test('AC-1: typing an existing contact email in step 1 also suggests the contact', async ({ page }) => {
  const email = requireEnv('EXISTING_PAM_CONTACT_EMAIL');
  const existing = requireEnv('EXISTING_PAM_CONTACT_NAME');

  await openAddFromContactsHeader(page);
  await searchBox(page).fill(email);

  await expect(
    page.getByRole('option', { name: new RegExp(escapeRegex(existing)) }).first(),
    `type-ahead does not suggest "${existing}" when searching by email "${email}"`,
  ).toBeVisible();
});

// ---- AC-2 ---------------------------------------------------------------------------------

test('AC-2: choosing an existing contact not created in PAM shows the "Only contacts created in PAM" message', async ({ page }) => {
  // Assumption: the pop-up appears when the non-PAM contact is chosen to add to the grant.
  // It is opened from Grant Detail because the trigger is "Add Contact to grant".
  const nonPam = requireEnv('EXISTING_NON_PAM_CONTACT_NAME');
  const grants = grantNames();

  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await searchBox(page).fill(nonPam);

  const suggestion = page.getByRole('option', { name: nonPam, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest the non-PAM contact "${nonPam}"`).toBeVisible();
  await suggestion.click();

  await expect(
    page.getByText(POP_MESSAGE, { exact: true }),
    'the message for contacts not created in PAM is not shown with the exact wording from POP-11',
  ).toBeVisible();
});

// ---- AC-3 ---------------------------------------------------------------------------------

test('AC-3: the new-contact form shows every field the story names', async ({ page }) => {
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();

  const labels = [
    'Full Name',
    'Organization (recipient, by UEI)',
    'Job Title',
    'Department',
    'Email',
    'Phone',
    'Role(s)',
    'Recipient Portal access',
    'Comment',
  ];
  for (const label of labels) {
    await expect(field(page, label), `the new-contact form has no "${label}" field`).toBeVisible();
  }
  await expect(
    page.getByRole('checkbox', { name: /Recipient Portal access/ }).first(),
    '"Recipient Portal access" is not a checkbox',
  ).toBeVisible();
});

test('AC-3: Full Name, Organization and Email are required; Job Title is optional', async ({ page }) => {
  // Assumption: "required" is exposed to assistive tech (required or aria-required), so
  // Playwright's toBeRequired() can check the asterisk marked fields.
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();

  await expect(field(page, 'Full Name'), 'Full Name* is not required').toBeRequired();
  await expect(field(page, 'Organization (recipient, by UEI)'), 'Organization* is not required').toBeRequired();
  await expect(field(page, 'Email'), 'Email* is not required').toBeRequired();
  // Negative case: Job Title has no asterisk in the story, so it must not be required.
  await expect(field(page, 'Job Title'), 'Job Title is required, but the story marks it optional').not.toBeRequired();
});

// ---- AC-4 ---------------------------------------------------------------------------------

test('AC-4: step 3 pre-selects the grant the flow started from, lets other grants be chosen, then shows confirmation', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await fillNewContact(page, contact.name, contact.email);
  await nextButton(page).click();

  await expect(
    grantCheckbox(page, grants[0]),
    `step 3 does not pre-select the grant "${grants[0]}" the flow started from`,
  ).toBeChecked();

  // Negative case: a grant the flow did not start from is not pre-selected.
  if (grants.length > 1) {
    await expect(
      grantCheckbox(page, grants[1]),
      `step 3 pre-selects "${grants[1]}", which the flow did not start from`,
    ).not.toBeChecked();
    await grantCheckbox(page, grants[1]).check();
    await expect(grantCheckbox(page, grants[1]), `"${grants[1]}" could not be chosen in step 3`).toBeChecked();
  }

  await nextButton(page).click();
  await expect(
    page.getByText(/confirm/i).first(),
    'after step 3 the confirmation screen (step 4) is not shown',
  ).toBeVisible();
});

// ---- AC-5 ---------------------------------------------------------------------------------

test('AC-5: continuing with required fields empty shows validation messages and stays on the form', async ({ page }) => {
  // Assumption: the exact wording is in 08_Validations, which the story does not reproduce.
  // The test checks for a "required" message and that the form did not advance.
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();
  await expect(field(page, 'Full Name')).toBeVisible();

  await nextButton(page).click();

  await expect(
    page.getByText(/required/i).first(),
    'no validation message is shown for empty required fields',
  ).toBeVisible();
  await expect(field(page, 'Full Name'), 'the form advanced although required fields are empty').toBeVisible();
});

test('AC-5: an invalid email format shows a validation message and does not advance to grant selection', async ({ page }) => {
  // Assumption: the email format message contains the word "email" (wording per 08_Validations).
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await openAddFromContactsHeader(page);
  await newContactControl(page).click();
  await field(page, 'Full Name').fill(contact.name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill('not-an-email');
  await nextButton(page).click();

  await expect(
    page.getByText(/email/i).filter({ hasText: /valid|invalid|format/i }).first(),
    'no email format validation message is shown for "not-an-email"',
  ).toBeVisible();
  // Negative case: the form must not reach grant selection while the email is invalid.
  await expect(
    grantCheckbox(page, grants[0]),
    'the form advanced to grant selection although the email format is invalid',
  ).toHaveCount(0);
});

// ---- AC-6 ---------------------------------------------------------------------------------

test('AC-6: a saved contact has Source PAM and appears on the grant Contacts tab and on the Contacts page', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await createPamContact(page, contact.name, contact.email, grants);

  // Grant Contacts tab of the grant the flow started from.
  await openGrantDetail(page, grants[0]);
  await tab(page, 'Contacts').click();
  await expect(
    page.getByText(contact.name, { exact: true }).first(),
    `the saved contact "${contact.name}" is not on the Contacts tab of "${grants[0]}"`,
  ).toBeVisible();

  // Contacts page: the row shows Source PAM.
  await openContactsPage(page);
  const row = page.getByRole('row').filter({ hasText: contact.name }).first();
  await expect(row, `the saved contact "${contact.name}" is not on the Contacts page`).toBeVisible();
  await expect(
    row.getByText('PAM', { exact: true }),
    `the Contacts page row for "${contact.name}" does not show Source PAM`,
  ).toBeVisible();
});

// ---- AC-7 ---------------------------------------------------------------------------------

test('AC-7: saving writes a history event on each selected grant', async ({ page }) => {
  // Assumption: each grant's history is shown on a "History" tab of Grant Detail, and a history
  // event names the contact. The story does not give the wording, so only the name is checked.
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await createPamContact(page, contact.name, contact.email, grants);

  for (const grant of grants) {
    await openGrantDetail(page, grant);
    await tab(page, 'History').click();
    await expect(
      page.getByText(new RegExp(escapeRegex(contact.name))).first(),
      `no history event for the new contact "${contact.name}" on grant "${grant}"`,
    ).toBeVisible();
  }
});

// ---- Round 2 additions --------------------------------------------------------------------

// Run-unique tag guard (round 2). Contacts created here must not share a name with another run
// against the same environment, so the default 'local' is not allowed. A run must set TEST_RUN_TAG
// to a run-unique value (for example the CI build number) before any test in this file starts.
// The guard returns without checking when BASE_URL is not set, so the file still skips cleanly.
test.beforeAll(() => {
  if (!process.env.BASE_URL) {
    return;
  }
  const tag = (process.env.TEST_RUN_TAG ?? '').trim();
  if (!tag || tag === 'local') {
    throw new Error('TEST_RUN_TAG must be set to a run-unique value (for example the CI build number); it must not be "local"');
  }
});
