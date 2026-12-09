import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-008: Edit recipient contact (postman-pam-04). FR-CON-06, POP-12, POP-13. Round 2.
//
// Round 2 changes (the round-1 file tests/ui/ST-008-edit-recipient-contact.e2e.ts is kept unchanged):
//   - AC-2 now asserts that Department and Phone are not editable too, so it establishes that only
//     Comment is editable (previously only Full Name, Job Title, Email and Organization were checked).
//   - Contact names and emails are built from TEST_RUN_TAG, a run-unique value that must be set by
//     the run (for example the CI build number). The default 'local' is rejected, so repeated runs
//     do not reuse names or emails.
//
// Open decision D-011 (High, disabled production functions): contact/assignment edits are Off in
// production and Upstream writeback stays off. This is raised as a question and is NOT decided here.
// The contact edit switch (UPV2_SBR_GRANTCONTACT, UPV2_SBR_GRANTASSIGNMENT) is Off in the current status.
// If the Edit control is not reachable in the target environment, these tests fail at the first step.
//
// Data: the story gives no UI path to delete a contact. Tests create their own PAM contacts with unique
// names and leave them in place. Tests never save changes to contacts they did not create. AC-2 opens
// the edit form for a non-PAM contact seeded in the environment and cancels without saving.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Exact messages from the story (FR-CON-06 AC2 / POP-12 and FR-CON-06 AC1 / POP-13).
const POP_NON_PAM_TEXT =
  'Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system.';
const POP_PAM_TEXT = 'Users are able to edit all fields for Recipient Contacts that were originally created in PAM.';

// Fixture assumptions. The story names no seeded data, so these come from the environment.
//   GRANT_NAMES                    comma-separated grant names; the first is the grant the flow starts from
//   RECIPIENT_UEI                  a valid recipient UEI for the Organization field
//   EXISTING_NON_PAM_CONTACT_NAME  a contact pulled from another source (not created in PAM)
//   TEST_RUN_TAG                   a run-unique value (for example the CI build number); not 'local'
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-008 tests`);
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

// Run-unique tag. Rejects a missing value and the shared default 'local', so names and emails
// from one run cannot collide with another run against the same environment.
function runTag(): string {
  const tag = (process.env.TEST_RUN_TAG ?? '').trim().replace(/[^A-Za-z0-9]/g, '');
  if (!tag || tag === 'local') {
    throw new Error('TEST_RUN_TAG must be set to a run-unique value (for example the CI build number); it must not be "local"');
  }
  return tag;
}

// Unique data per test: fixed prefix, run tag, worker index and a counter.
let created = 0;
function uniqueContact(workerIndex: number): { name: string; email: string } {
  created += 1;
  const tag = runTag();
  return {
    name: `PAM ST-008 ${tag} w${workerIndex} n${created}`,
    email: `pam.st008.${tag.toLowerCase()}.w${workerIndex}.n${created}@example.test`,
  };
}

// ---- Navigation helpers -------------------------------------------------------------------

// Assumption: the start page has a link named "Contacts" (as in ST-007).
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
}

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail (as in ST-007).
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: opening a grant from the start page uses a link with the grant name (as in ST-007).
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
  await expect(
    addRecipientControl(page),
    `Grant Detail for "${grant}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: Grant Detail has tabs named "History" (as in ST-007).
function tab(page: Page, name: string): Locator {
  return page
    .getByRole('tab', { name, exact: true })
    .or(page.getByRole('button', { name, exact: true }))
    .or(page.getByRole('link', { name, exact: true }))
    .first();
}

// Assumption: on the Contacts page each contact is a table row with an "Edit" button or link.
// The story names the form "Edit Recipient Contact" but not the entry control.
async function openEditRecipientContact(page: Page, contactName: string) {
  await openContactsPage(page);
  const row = page.getByRole('row').filter({ has: page.getByText(contactName, { exact: true }) }).first();
  await expect(row, `contact "${contactName}" is not on the Contacts page`).toBeVisible();
  const editControl = row
    .getByRole('button', { name: 'Edit', exact: true })
    .or(row.getByRole('link', { name: 'Edit', exact: true }))
    .first();
  await editControl.click();
  await expect(
    page.getByText('Edit Recipient Contact', { exact: true }).first(),
    `the "Edit Recipient Contact" form did not open for "${contactName}"`,
  ).toBeVisible();
}

// ---- Form helpers -----------------------------------------------------------------------

// Field by its label as the story spells it. A trailing "*" (required) is optional.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

// Assumption: "New Contact" moves from step 1 to the new-contact form (as in ST-007).
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Assumption: "Continue" moves between steps of the add flow (as in ST-007).
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: a grant is chosen on step 3 by a checkbox named after the grant (as in ST-007).
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Buttons named in POP-12 and POP-13.
function cancelButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Cancel', exact: true }).first();
}

function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: the info icon beside Email has an accessible name containing "info". The story
// says "info icon" but names no accessible label. Hovering it shows the explanation if it is a tooltip.
function emailInfoIcon(page: Page): Locator {
  return page
    .getByRole('img', { name: /info/i })
    .or(page.getByRole('button', { name: /info/i }))
    .or(page.getByLabel(/info/i))
    .first();
}

// Creates a PAM-created contact through the add flow, starting from Grant Detail for grants[0].
// Uses the ST-007 flow. Only the test's own contact is created.
async function createPamContact(page: Page, contact: { name: string; email: string }, comment: string) {
  const grants = grantNames();
  await openGrantDetail(page, grants[0]);
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'Full Name'), 'the new-contact form did not open').toBeVisible();
  await field(page, 'Full Name').fill(contact.name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(contact.email);
  await field(page, 'Comment').fill(comment);
  await nextButton(page).click();

  await expect(grantCheckbox(page, grants[0]), `grant "${grants[0]}" is not pre-selected in step 3`).toBeChecked();
  await nextButton(page).click();

  await expect(page.getByText(/confirm/i).first(), 'the confirmation screen is not shown').toBeVisible();
  await saveButton(page).click();
  await expect(field(page, 'Full Name'), 'the add flow did not close after saving the contact').toBeHidden();
}

// ---- AC-1 ---------------------------------------------------------------------------------

// Assumption: the PAM-created contact is created by this test through the add flow.
test('AC-1: a PAM-created contact opens with all fields editable except Email, which is read-only with an info icon', async ({ page }) => {
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, 'ST-008 AC-1 initial comment');
  await openEditRecipientContact(page, contact.name);

  await expect(
    page.getByText(POP_PAM_TEXT, { exact: true }).first(),
    'the text for PAM-created contacts is not shown in Edit Recipient Contact',
  ).toBeVisible();

  // Editable fields.
  await expect(field(page, 'Full Name'), 'Full Name is not editable for a PAM-created contact').toBeEditable();
  await expect(field(page, 'Job Title'), 'Job Title is not editable for a PAM-created contact').toBeEditable();
  await expect(field(page, 'Comment'), 'Comment is not editable for a PAM-created contact').toBeEditable();

  // Email is read-only. Negative case: it must not be editable.
  await expect(field(page, 'Email'), 'the Email field is not shown').toBeVisible();
  await expect(field(page, 'Email'), 'Email is editable, but the story makes it read-only').not.toBeEditable();

  // Info icon beside Email explains that email is the key and a new contact must be created.
  await expect(emailInfoIcon(page), 'no info icon is shown for Email').toBeVisible();
  await emailInfoIcon(page).hover();
  await expect(
    page.getByText(/email is the (Upstream )?key/i).first(),
    'the info icon does not explain that email is the key',
  ).toBeVisible();
  await expect(
    page.getByText(/create a new contact/i).first(),
    'the info icon does not say a new contact must be created',
  ).toBeVisible();

  await expect(cancelButton(page), 'the Cancel button is not shown').toBeVisible();
  await expect(saveButton(page), 'the Save button is not shown').toBeVisible();
});

test('AC-1: the non-PAM message is not shown for a PAM-created contact', async ({ page }) => {
  // Negative case: the source-system message must not appear for a PAM-created contact.
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, 'ST-008 AC-1 negative comment');
  await openEditRecipientContact(page, contact.name);

  await expect(
    page.getByText(POP_PAM_TEXT, { exact: true }).first(),
    'the PAM-created text is not shown, so this negative check is not meaningful',
  ).toBeVisible();
  await expect(
    page.getByText(POP_NON_PAM_TEXT, { exact: true }),
    'the message for contacts from other sources is shown for a PAM-created contact',
  ).toHaveCount(0);
});

// ---- AC-2 ---------------------------------------------------------------------------------

// Assumption: the non-PAM contact is seeded in the environment (EXISTING_NON_PAM_CONTACT_NAME).
// The test opens the form and cancels. It does not save, so the seeded data is not changed.
// Assumption: Department and Phone are the same fields named in the new-contact form (ST-007).
test('AC-2: a contact from another source opens with only Comment editable and shows the source-system message', async ({ page }) => {
  const nonPam = requireEnv('EXISTING_NON_PAM_CONTACT_NAME');
  await openEditRecipientContact(page, nonPam);

  await expect(
    page.getByText(POP_NON_PAM_TEXT, { exact: true }).first(),
    'the source-system message is not shown with the exact wording from POP-12',
  ).toBeVisible();

  // Only Comment is editable.
  await expect(field(page, 'Comment'), 'Comment is not editable for a contact from another source').toBeEditable();

  // Negative cases: every other field is read-only, including Department and Phone.
  await expect(field(page, 'Full Name'), 'Full Name is editable for a contact from another source').not.toBeEditable();
  await expect(field(page, 'Job Title'), 'Job Title is editable for a contact from another source').not.toBeEditable();
  await expect(field(page, 'Department'), 'Department is editable for a contact from another source').not.toBeEditable();
  await expect(field(page, 'Phone'), 'Phone is editable for a contact from another source').not.toBeEditable();
  await expect(field(page, 'Email'), 'Email is editable for a contact from another source').not.toBeEditable();
  await expect(
    field(page, 'Organization (recipient, by UEI)'),
    'Organization is editable for a contact from another source',
  ).not.toBeEditable();

  // Negative case: the PAM-created message must not be shown.
  await expect(
    page.getByText(POP_PAM_TEXT, { exact: true }),
    'the PAM-created message is shown for a contact from another source',
  ).toHaveCount(0);

  await expect(cancelButton(page), 'the Cancel button is not shown').toBeVisible();
  await expect(saveButton(page), 'the Save button is not shown').toBeVisible();
});

// ---- AC-3 ---------------------------------------------------------------------------------

// Assumption: a saved contact edit writes a history event that is shown on the History tab of a grant
// the contact is on (the same tab ST-007 uses). Each event row shows the old and new values. The story
// does not give the layout, so the test checks that one row contains both values.
test('AC-3: saving a changed Comment writes a history event with the old and new values', async ({ page }) => {
  const grants = grantNames();
  const contact = uniqueContact(test.info().workerIndex);
  const oldComment = `${contact.name} old comment`;
  const newComment = `${contact.name} new comment`;

  await createPamContact(page, contact, oldComment);
  await openEditRecipientContact(page, contact.name);

  await field(page, 'Comment').fill(newComment);
  await saveButton(page).click();
  await expect(
    page.getByText('Edit Recipient Contact', { exact: true }).first(),
    'the Edit Recipient Contact form did not close after Save',
  ).toBeHidden();

  await openGrantDetail(page, grants[0]);
  await tab(page, 'History').click();

  const event = page.getByRole('row').filter({ hasText: newComment }).first();
  await expect(event, `no history event shows the new comment "${newComment}"`).toBeVisible();
  await expect(
    event,
    `the history event for "${newComment}" does not show the old comment "${oldComment}"`,
  ).toContainText(oldComment);
});

// Run-unique tag guard. The guard returns without checking when BASE_URL is not set, so the file
// still skips cleanly.
test.beforeAll(() => {
  if (!process.env.BASE_URL) {
    return;
  }
  runTag();
});
