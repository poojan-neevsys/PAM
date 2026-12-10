import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-021: Permit Edit Recipient Contact by switch (postman-pam-04). Source requirement PERM-15.
//
// These tests check the criteria by what the server answers. A hidden or disabled button is not a pass.
// Each criterion test sends a Save from the Edit Recipient Contact form and checks the HTTP status the server returns.
// The story names no UI path, no request path, no submit control and no refusal status. The assumptions are comments
// above each use. The story names no other paths, so no request is sent to any path the story does not name.
//
// Data and environment:
//   CONTACT_EDIT_SWITCH   "on" or "off": the state of pam.feature.contactEdit in the target environment.
//                         The UI cannot set the switch. The operator sets this to match the environment.
//   GRANT_NAMES           comma-separated seeded grant names; the first is the grant the test creates contacts on.
//   RECIPIENT_UEI         a valid recipient UEI for the Organization field of a new contact.
//   NON_PAM_CONTACT_NAME  a seeded contact pulled from another source. Tests never save a change to it that they expect to keep.
// PAM-created contacts are created by each test through the add flow, with a unique name. Tests change only their own contacts.
//
// Login: none (testLogin is "none"). The ALL_USERS role is assumed to be the signed-in user of the environment.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

// Assumption: a refused action returns HTTP 403. The story gives no status; 403 is assumed.
const REFUSED_STATUS = 403;

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-021 tests`);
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
    name: `PAM ST-021 ${tag} w${workerIndex} n${created}`,
    email: `pam.st021.${tag}.w${workerIndex}.n${created}@example.test`,
  };
}

// ---- Navigation and controls ------------------------------------------------------------------

// Assumption: the start page has a link named "Contacts" (as in ST-008).
// Assumption: each contact on the Contacts page is a link with the contact's name that opens Contact Detail.
async function openContactDetail(page: Page, contactName: string) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  await page.getByRole('link', { name: contactName, exact: true }).first().click();
  await expect(
    page.getByText('Contact Detail', { exact: true }).first(),
    `the Contact Detail page for "${contactName}" did not open`,
  ).toBeVisible();
}

// Assumption: "Edit Recipient Contact" is a button or link on Contact Detail.
function editRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Edit Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Edit Recipient Contact', exact: true }))
    .first();
}

// Assumption: opening the action shows a form titled "Edit Recipient Contact" (a heading or a dialog).
function editRecipientForm(page: Page): Locator {
  return page
    .getByRole('heading', { name: 'Edit Recipient Contact', exact: true })
    .or(page.getByRole('dialog', { name: 'Edit Recipient Contact', exact: true }))
    .first();
}

// Field by its label. A trailing "*" (required marker) is optional.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

function commentField(page: Page): Locator {
  return field(page, 'Comment');
}

// Assumption: Save submits the Edit Recipient Contact form (as in ST-008). The story names no submit control.
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: the first text field of the form that is not Comment. The story names no label for it.
function otherTextField(page: Page): Locator {
  return page.getByRole('textbox', { name: /^(?!Comment\b)/ }).first();
}

// ---- Add flow (used to create PAM-created contacts for each test) ------------------------------

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail (as in ST-007 and ST-008).
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: opening a grant from the start page uses a link with the grant name (as in ST-007 and ST-008).
async function openGrantDetail(page: Page, grant: string) {
  await page.goto('/');
  await page.getByRole('link', { name: grant, exact: true }).first().click();
  await expect(
    addRecipientControl(page),
    `Grant Detail for "${grant}" does not show Add Recipient Contact`,
  ).toBeVisible();
}

// Assumption: "New Contact" moves to the new-contact form (as in ST-007 and ST-008).
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Assumption: "Continue" or "Next" moves between steps of the add flow (as in ST-007 and ST-008).
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: a grant is chosen on step 3 by a checkbox named after the grant (as in ST-007 and ST-008).
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Creates a PAM-created contact through the add flow on grants[0]. Only the test's own contact is created.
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

// ---- Server-facing save helpers ----------------------------------------------------------------

// Clicks Save and returns the status of the first write request the server answered.
// The response wait is created before the click, so the answer cannot be missed.
async function saveAndGetStatus(page: Page): Promise<number> {
  const origin = new URL(process.env.BASE_URL as string).origin;
  const responsePromise = page.waitForResponse(
    (response) => WRITE_METHODS.includes(response.request().method()) && response.url().startsWith(origin),
  );
  await saveButton(page).click();
  const response = await responsePromise;
  return response.status();
}

// Clicks Save with the target field's value changed in the request body, so the server receives a change the UI
// would not send. Returns the original value, whether the change was in a request, and the status the server returned.
// Assumption: the field's current value appears in the request body as plain text (for example in a JSON body).
// If it does not, applied is false and the test fails, because no tampered change was sent.
async function saveTampered(page: Page, target: Locator): Promise<{ original: string; applied: boolean; status: number }> {
  const original = await target.inputValue();
  if (original === '') {
    throw new Error('the field to tamper has no value, so a tampered submit cannot be built');
  }
  const tampered = `${original}TAMPER`;

  let applied = false;
  await page.route('**/*', async (route) => {
    const request = route.request();
    const body = request.postData();
    if (WRITE_METHODS.includes(request.method()) && body !== null && body.includes(original)) {
      applied = true;
      await route.continue({ postData: body.split(original).join(tampered) });
      return;
    }
    await route.continue();
  });

  let status: number;
  try {
    status = await saveAndGetStatus(page);
  } finally {
    await page.unroute('**/*');
  }
  return { original, applied, status };
}

// ---- AC-1 -------------------------------------------------------------------------------------

// Assumption: with the switch on, the server accepts a Save of a Comment change on a contact created in PAM (2xx).
// The test creates its own PAM contact, so no seeded data is changed.
test('AC-1: with the switch on, the server accepts a Save that changes the Comment of a PAM-created contact (2xx) and stores the new Comment', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'on',
    'CONTACT_EDIT_SWITCH must be "on" for this test (pam.feature.contactEdit is on)',
  );
  const contact = uniqueContact(test.info().workerIndex);
  const newComment = `${contact.name} edited comment`;
  await createPamContact(page, contact, `${contact.name} initial comment`);

  await openContactDetail(page, contact.name);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await commentField(page).fill(newComment);

  const status = await saveAndGetStatus(page);
  expect(status, `the server answered the Save of a PAM-created contact with the switch on with ${status}; expected 2xx (accepted)`).toBeGreaterThanOrEqual(200);
  expect(status, `the server answered the Save of a PAM-created contact with the switch on with ${status}; expected 2xx (accepted)`).toBeLessThan(300);

  // Stored data: reopen the contact and check the new Comment is kept.
  await openContactDetail(page, contact.name);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open on reopen').toBeVisible();
  await expect(commentField(page), 'the Comment change was not stored after the accepted Save').toHaveValue(newComment);
});

// ---- AC-2 -------------------------------------------------------------------------------------

// Assumption: NON_PAM_CONTACT_NAME is a seeded contact from another source, and the switch is on.
// Assumption: the server refuses a change to any field other than Comment with 403 (see REFUSED_STATUS).
// The tamper changes the first non-Comment text field in the request body. The stored value is checked after the refusal.
test('AC-2: with the switch on, the server refuses (403) a submit that changes a non-PAM contact field other than Comment, and the stored value is unchanged', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'on',
    'CONTACT_EDIT_SWITCH must be "on" for this test (pam.feature.contactEdit is on)',
  );
  const nonPam = requireEnv('NON_PAM_CONTACT_NAME');
  await openContactDetail(page, nonPam);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await expect(otherTextField(page), 'no field other than Comment is shown in the form').toBeVisible();

  const { original, applied, status } = await saveTampered(page, otherTextField(page));
  expect(applied, 'the submitted request did not carry the field value, so no tampered change was sent').toBe(true);
  expect(status, `the server answered a change to a non-PAM contact field other than Comment with ${status}; expected ${REFUSED_STATUS} (refused)`).toBe(REFUSED_STATUS);

  // Stored data: reopen the contact and check the field still holds its original value.
  await openContactDetail(page, nonPam);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open on reopen').toBeVisible();
  await expect(otherTextField(page), 'the non-Comment field changed on the server after the refused submit').toHaveValue(original);
});

// ---- AC-3 -------------------------------------------------------------------------------------

// Assumption: with the switch off, the server refuses a Save of Edit Recipient Contact with 403 (see REFUSED_STATUS).
// The test creates its own PAM contact, then sends a Save with the Comment changed in the request body.
// The story names no other request path. If the UI hides or disables the action, no Save can be sent and the test
// skips with that reason. That is a gap in coverage, not a pass, and it is reported in the summary.
test('AC-3: with the switch off, the server refuses (403) a Save of Edit Recipient Contact on a PAM-created contact, with the Comment change in the request', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'off',
    'CONTACT_EDIT_SWITCH must be "off" for this test (pam.feature.contactEdit is off)',
  );
  const contact = uniqueContact(test.info().workerIndex);
  await createPamContact(page, contact, `${contact.name} comment`);

  await openContactDetail(page, contact.name);
  const control = editRecipientControl(page);
  const reachable = (await control.count()) > 0 && (await control.isEnabled());
  test.skip(
    !reachable,
    'Edit Recipient Contact is hidden or disabled with the switch off, so no Save can be sent from the UI; the story names no other request path',
  );

  await control.click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await expect(commentField(page), 'Comment is not shown in the form').toBeVisible();

  const { applied, status } = await saveTampered(page, commentField(page));
  expect(applied, 'the submitted request did not carry the Comment value, so no tampered change was sent').toBe(true);
  expect(status, `the server answered a Save with the switch off with ${status}; expected ${REFUSED_STATUS} (refused)`).toBe(REFUSED_STATUS);
});
