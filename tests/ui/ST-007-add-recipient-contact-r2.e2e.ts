import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-007: Add recipient contact (postman-pam-04). FR-CON-05, POP-11. Round 2.
// These tests supersede the round-1 tests in ST-007-add-recipient-contact.e2e.ts. That file is
// left unchanged under the file rules, so its weaker tests still run until they are removed.
//
// Not tested: AC-8 (upstream writeback), marked not_testable: the call is not observable through
// the app UI or HTTP. Open decision D-011 (contact/assignment edits and writeback off in production)
// is raised as a question and is not decided here.
//
// Data: the story gives no UI path to delete a contact. Every contact these tests need is created
// with a run-unique name and left in place. Tests never edit or delete data they did not create.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const POP_MESSAGE =
  'Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems.';

// Fixture configuration. The story names no seeded data, so these come from the environment and are
// read when a test runs. Without them the file still skips cleanly when BASE_URL is not set.
//   GRANT_NAMES                    at least two seeded grant names, comma-separated. The first is the
//                                  grant the flow starts from; the second is an extra grant to associate.
//   EXISTING_PAM_CONTACT_NAME      a seeded contact created in PAM. Used only for type-ahead checks; never saved.
//   EXISTING_PAM_CONTACT_EMAIL     that same contact's email (type-ahead by email).
//   EXISTING_NON_PAM_CONTACT_NAME  a seeded contact not created in PAM.
//   RECIPIENT_UEI                  a valid recipient UEI for the Organization field.
//   RECIPIENT_CONTACT_NAME         a seeded recipient contact; its Recipient Detail is an entry point.
//   TEST_RUN_TAG                   a run-unique value, for example the CI build number. Names and emails
//                                  include it, so runs against a persistent environment do not collide.
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded or run-unique value for ST-007 tests`);
  }
  return value;
}

function grantNames(): string[] {
  const names = requireEnv('GRANT_NAMES')
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '');
  if (names.length < 2) {
    throw new Error(
      'GRANT_NAMES must list at least two seeded grant names: the first is the grant the flow starts from, the second is an extra grant to associate',
    );
  }
  return names;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Unique data per test: fixed prefix, run tag, worker index and a counter.
// The run tag is required, so names do not collide between runs against the same environment.
let created = 0;
function uniqueContact(workerIndex: number): { name: string; email: string } {
  created += 1;
  const tag = requireEnv('TEST_RUN_TAG').replace(/[^A-Za-z0-9]/g, '');
  if (!tag) {
    throw new Error('TEST_RUN_TAG must contain letters or digits');
  }
  return {
    name: `PAM ST-007 ${tag} w${workerIndex} n${created}`,
    email: `pam.st007.${tag}.w${workerIndex}.n${created}@example.test`,
  };
}

// ---- Navigation helpers -------------------------------------------------------------------

// Assumption: the start page has a link named "Contacts" (as in ST-004 and ST-006).
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
}

// Assumption: the Contacts page "By Contact" view is a tab, button or link with that name.
async function openByContactView(page: Page) {
  await openContactsPage(page);
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
    .click();
}

// Assumption: "Add Recipient Contact" is a button or link. The story names the control but not its type.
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

// Assumption: a grant is opened from the start page by a link with the grant name.
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
  await expect(
    addRecipientControl(page),
    `Grant Detail for "${grant}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: a recipient is opened from the By Contact grid of the Contacts page, as in ST-006.
// The Recipient Detail page is the entry point under test, so it must show Add Recipient Contact.
async function openRecipientDetail(page: Page, name: string) {
  await openByContactView(page);
  const nameControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(nameControl, `recipient "${name}" is not displayed in the By Contact grid`).toBeVisible();
  await nameControl.click();
  await expect(
    addRecipientControl(page),
    `Recipient Detail for "${name}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: Grant Detail and the Contacts page have tabs named "Contacts" and "History".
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

// Assumption: the control that moves from step 1 to the new-contact form is named "New Contact"
// (or "Create New Contact"). The story names no such control.
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Assumption: the trigger from POP-11 is a control named "Add Contact to grant".
function addContactToGrantControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Contact to grant', exact: true })
    .or(page.getByRole('link', { name: 'Add Contact to grant', exact: true }))
    .first();
}

// Field by its label as the story spells it. A trailing "*" (required) is optional.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

// Assumption: "Next" or "Continue" moves between steps. AC-5 names "continue or save".
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: "Save" is the button on the confirmation screen (step 4).
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: a grant is chosen in step 3 by a checkbox named after the grant.
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Fills step 2 (new contact). Organization takes the recipient UEI.
// Assumption: typing the UEI in the Organization field selects the recipient.
async function fillNewContact(page: Page, contact: { name: string; email: string }) {
  await field(page, 'Full Name').fill(contact.name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(contact.email);
}

// Step 3 and step 4: choose every grant in the list, go to confirmation, then save.
// Assumption: after Save the wizard closes, so the Save button is no longer visible.
async function chooseGrantsConfirmAndSave(page: Page, grants: string[]) {
  for (const grant of grants) {
    await grantCheckbox(page, grant).check();
    await expect(grantCheckbox(page, grant), `"${grant}" could not be chosen in step 3`).toBeChecked();
  }
  await nextButton(page).click();
  await expect(page.getByText(/confirm/i).first(), 'the confirmation screen (step 4) is not shown').toBeVisible();
  await saveButton(page).click();
  await expect(saveButton(page), 'the contact was not saved: the wizard did not close after Save').toBeHidden();
}

// Creates a new PAM contact from Grant Detail for grants[0], then associates it with every grant in
// the list. Only the test's own contact is created.
async function createPamContact(page: Page, contact: { name: string; email: string }, grants: string[]) {
  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'Full Name'), 'step 2 (new contact) did not open').toBeVisible();
  await fillNewContact(page, contact);
  await nextButton(page).click();

  // Step 3: the grant the flow started from is pre-selected.
  await expect(grantCheckbox(page, grants[0]), `grant "${grants[0]}" is not pre-selected in step 3`).toBeChecked();
  await chooseGrantsConfirmAndSave(page, grants);
}

// Assumption: the new contact is searchable by name in step 1 right after it is saved.
// Chooses an existing PAM contact in step 1 from the Contacts page header and associates it with grants.
async function associateExistingFromHeader(page: Page, contactName: string, grants: string[]) {
  await openAddFromContactsHeader(page);
  await searchBox(page).fill(contactName);
  const suggestion = page.getByRole('option', { name: contactName, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest "${contactName}"`).toBeVisible();
  await suggestion.click();
  await nextButton(page).click();
  await chooseGrantsConfirmAndSave(page, grants);
}

// Checks whether a form control allows more than one selection.
// A native select reports its multiple flag. Any other control must set aria-multiselectable="true".
async function allowsMultipleSelection(control: Locator): Promise<boolean> {
  return control.evaluate((el) => {
    if (el.tagName === 'SELECT') {
      return (el as unknown as { multiple: boolean }).multiple;
    }
    return el.getAttribute('aria-multiselectable') === 'true';
  });
}

// ---- AC-1 ---------------------------------------------------------------------------------

// Assumption: the type-ahead is a listbox of options named by the contact's name and email.
test('AC-1: typing an existing PAM contact name in step 1 suggests it', async ({ page }) => {
  const existing = requireEnv('EXISTING_PAM_CONTACT_NAME');
  await openAddFromContactsHeader(page);
  await searchBox(page).fill(existing);
  await expect(
    page.getByRole('option', { name: existing, exact: true }).first(),
    `type-ahead does not suggest the existing PAM contact "${existing}"`,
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

// Association flow from the Contacts page header. A contact created in this run is used so that
// the association is new and the check cannot pass on a link that was already there.
test('AC-1: choosing a suggested contact in the Contacts page header associates it with a grant', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, [grants[0]]);

  await associateExistingFromHeader(page, contact.name, [grants[1]]);

  await openGrantDetail(page, grants[1]);
  await tab(page, 'Contacts').click();
  await expect(
    page.getByText(contact.name, { exact: true }).first(),
    `after choosing the suggested contact, "${contact.name}" is not on the Contacts tab of "${grants[1]}"`,
  ).toBeVisible();
});

// Recipient Detail entry point: Add Recipient Contact opened from a recipient's detail page.
test('AC-1: Add Recipient Contact opened from Recipient Detail associates a suggested contact with a grant', async ({ page }) => {
  const grants = grantNames();
  const recipient = requireEnv('RECIPIENT_CONTACT_NAME');
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, [grants[0]]);

  await openRecipientDetail(page, recipient);
  await addRecipientControl(page).click();
  await expect(searchBox(page), 'Add Recipient Contact did not open step 1 from Recipient Detail').toBeVisible();
  await searchBox(page).fill(contact.name);
  const suggestion = page.getByRole('option', { name: contact.name, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest "${contact.name}" from Recipient Detail`).toBeVisible();
  await suggestion.click();
  await nextButton(page).click();
  await chooseGrantsConfirmAndSave(page, [grants[1]]);

  await openGrantDetail(page, grants[1]);
  await tab(page, 'Contacts').click();
  await expect(
    page.getByText(contact.name, { exact: true }).first(),
    `the contact chosen from Recipient Detail is not on the Contacts tab of "${grants[1]}"`,
  ).toBeVisible();
});

// ---- AC-2 ---------------------------------------------------------------------------------

// Assumption: the POP-11 message appears after "Add Contact to grant" is invoked for the chosen
// contact. It is not shown merely because a suggestion was selected.
test('AC-2: adding an existing contact not created in PAM to a grant shows the "Only contacts created in PAM" message', async ({ page }) => {
  const nonPam = requireEnv('EXISTING_NON_PAM_CONTACT_NAME');
  const grants = grantNames();

  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await searchBox(page).fill(nonPam);
  const suggestion = page.getByRole('option', { name: nonPam, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest the non-PAM contact "${nonPam}"`).toBeVisible();
  await suggestion.click();

  await addContactToGrantControl(page).click();
  await expect(
    page.getByText(POP_MESSAGE, { exact: true }),
    'the message for contacts not created in PAM is not shown with the exact POP-11 wording',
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

// Assumption: Role(s) is a multi-select. It may be a native select with the multiple attribute or a
// listbox/combobox with aria-multiselectable="true". Either form counts as multi-select.
test('AC-3: Role(s) lets more than one role be selected', async ({ page }) => {
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();
  const roles = field(page, 'Role(s)');
  await expect(roles, 'the new-contact form has no "Role(s)" field').toBeVisible();
  expect(
    await allowsMultipleSelection(roles),
    'Role(s) does not allow multiple selections, but the story says it is a multi-select',
  ).toBe(true);
});

// Assumption: "required" is exposed to assistive tech, so Playwright's toBeRequired() can check it.
test('AC-3: Full Name, Organization and Email are required; Job Title is optional', async ({ page }) => {
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();

  await expect(field(page, 'Full Name'), 'Full Name* is not required').toBeRequired();
  await expect(field(page, 'Organization (recipient, by UEI)'), 'Organization* is not required').toBeRequired();
  await expect(field(page, 'Email'), 'Email* is not required').toBeRequired();
  // Negative case: Job Title has no asterisk in the story, so it must not be required.
  await expect(field(page, 'Job Title'), 'Job Title is required, but the story marks it optional').not.toBeRequired();
});

// ---- AC-4 ---------------------------------------------------------------------------------

test('AC-4: step 3 pre-selects the grant the flow started from, lets another grant be chosen, then shows confirmation', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await fillNewContact(page, contact);
  await nextButton(page).click();

  await expect(
    grantCheckbox(page, grants[0]),
    `step 3 does not pre-select the grant "${grants[0]}" the flow started from`,
  ).toBeChecked();
  // Negative case: the other grant is not pre-selected; it has to be chosen.
  await expect(
    grantCheckbox(page, grants[1]),
    `step 3 pre-selects "${grants[1]}", which the flow did not start from`,
  ).not.toBeChecked();
  await grantCheckbox(page, grants[1]).check();
  await expect(grantCheckbox(page, grants[1]), `"${grants[1]}" could not be chosen in step 3`).toBeChecked();

  await nextButton(page).click();
  await expect(page.getByText(/confirm/i).first(), 'after step 3 the confirmation screen (step 4) is not shown').toBeVisible();
});

// ---- AC-5 ---------------------------------------------------------------------------------

// Assumption: exact wording is in 08_Validations, which the story does not reproduce.
// The test checks for a "required" message and that the form did not advance.
test('AC-5: continuing with required fields empty shows validation messages and stays on the form', async ({ page }) => {
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();
  await expect(field(page, 'Full Name')).toBeVisible();

  await nextButton(page).click();

  await expect(page.getByText(/required/i).first(), 'no validation message is shown for empty required fields').toBeVisible();
  await expect(field(page, 'Full Name'), 'the form advanced although required fields are empty').toBeVisible();
});

// Assumption: the email format message contains "valid", "invalid" or "format" (wording per 08_Validations).
test('AC-5: an invalid email format shows a validation message and does not advance to grant selection', async ({ page }) => {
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

test('AC-6: a saved contact has Source PAM, appears on each selected grant Contacts tab and on the Contacts page', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await createPamContact(page, contact, grants);

  // Every selected grant's Contacts tab shows the contact.
  for (const grant of grants) {
    await openGrantDetail(page, grant);
    await tab(page, 'Contacts').click();
    await expect(
      page.getByText(contact.name, { exact: true }).first(),
      `the saved contact "${contact.name}" is not on the Contacts tab of "${grant}"`,
    ).toBeVisible();
  }

  // Contacts page: the row for the contact shows Source PAM.
  await openContactsPage(page);
  const row = page.getByRole('row').filter({ hasText: contact.name }).first();
  await expect(row, `the saved contact "${contact.name}" is not on the Contacts page`).toBeVisible();
  await expect(
    row.getByText('PAM', { exact: true }),
    `the Contacts page row for "${contact.name}" does not show Source PAM`,
  ).toBeVisible();
});

// ---- AC-7 ---------------------------------------------------------------------------------

// Assumption: each grant's history is on a "History" tab of Grant Detail, and an event names the contact.
// The story gives no wording for the event, so only the contact's name is checked.
test('AC-7: saving writes a history event naming the contact on each selected grant', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);

  await createPamContact(page, contact, grants);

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

// AC-1, Grant Detail entry point (round 2 gap). Assumption: the contact is created in this test and
// associated with grants[0]. Add Recipient Contact is then opened from Grant Detail of grants[1]; the
// contact is searched by name in step 1 and chosen; step 3 is expected to pre-select grants[1], the
// grant the flow started from. The association is checked on grants[1]'s Contacts tab. Before the
// association, the contact must not yet appear there.
test('AC-1: Add Recipient Contact opened from Grant Detail searches for an existing PAM contact and associates it with that grant', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, [grants[0]]);

  // Precondition: the contact is not yet on the second grant's Contacts tab.
  await openGrantDetail(page, grants[1]);
  await tab(page, 'Contacts').click();
  await expect(
    page.getByText(contact.name, { exact: true }),
    `"${contact.name}" is already on the Contacts tab of "${grants[1]}" before the association`,
  ).toHaveCount(0);

  await openGrantDetail(page, grants[1]);
  await addRecipientControl(page).click();
  await expect(searchBox(page), 'Add Recipient Contact did not open step 1 from Grant Detail').toBeVisible();
  await searchBox(page).fill(contact.name);
  const suggestion = page.getByRole('option', { name: contact.name, exact: true }).first();
  await expect(suggestion, `type-ahead does not suggest "${contact.name}" from Grant Detail`).toBeVisible();
  await suggestion.click();
  await nextButton(page).click();

  await expect(
    grantCheckbox(page, grants[1]),
    `step 3 does not pre-select "${grants[1]}", the grant the flow started from`,
  ).toBeChecked();
  await chooseGrantsConfirmAndSave(page, [grants[1]]);

  await openGrantDetail(page, grants[1]);
  await tab(page, 'Contacts').click();
  await expect(
    page.getByText(contact.name, { exact: true }).first(),
    `the contact chosen from Grant Detail is not on the Contacts tab of "${grants[1]}"`,
  ).toBeVisible();
});

// AC-3, round 2 replacement check. Assumption: the story names no role values, so the first two
// options offered by Role(s) are used. A native select must hold both selections at once. A listbox
// must keep both options aria-selected after both are clicked.
test('AC-3: Role(s) keeps two distinct roles selected at the same time', async ({ page }) => {
  await openAddFromContactsHeader(page);
  await newContactControl(page).click();
  const roles = field(page, 'Role(s)');
  await expect(roles, 'the new-contact form has no "Role(s)" field').toBeVisible();

  const isNativeSelect = await roles.evaluate((el) => el.tagName === 'SELECT');
  if (isNativeSelect) {
    await roles.selectOption([{ index: 0 }, { index: 1 }]);
    const picked = await roles.evaluate((el) =>
      Array.from((el as unknown as { selectedOptions: { value: string }[] }).selectedOptions).map((o) => o.value),
    );
    expect(picked, 'Role(s) did not keep two roles selected at the same time').toHaveLength(2);
    expect(new Set(picked).size, 'the two selected roles are not distinct').toBe(2);
    return;
  }

  await roles.click();
  const first = page.getByRole('option').nth(0);
  const second = page.getByRole('option').nth(1);
  await expect(first, 'Role(s) offers no options to choose from').toBeVisible();
  await first.click();
  await second.click();
  await expect(first, 'the first role was not kept selected').toHaveAttribute('aria-selected', 'true');
  await expect(second, 'the second role was not selected alongside the first').toHaveAttribute('aria-selected', 'true');
});
