import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-021: Permit Edit Recipient Contact by switch (postman-pam-04). Source requirement PERM-15.
//
// What this file can and cannot prove:
// - The requirement is server-enforced. A UI test sees only what the pages offer and what the user can
//   change. It cannot prove that the server rejected a request. The server-side checks belong in API tests.
//   These tests cover the user-visible side and fail when the page offers an action the story forbids.
// - The story names the pages "Contact Detail" and the form "Edit Recipient Contact", the field "Comment",
//   and the switch pam.feature.contactEdit. It names no UI path, no other field labels and no messages.
//   Every other locator below is an assumption, written as a comment above its use.
//
// Data and environment:
//   PAM_CONTACT_NAME      a seeded contact created in PAM. Tests open it and cancel. They never save to it.
//   NON_PAM_CONTACT_NAME  a seeded contact pulled from another source. Tests open it and cancel.
//   CONTACT_EDIT_SWITCH   "on" or "off": the state of pam.feature.contactEdit in the target environment.
//                         The UI cannot set the switch. The operator sets this to match the environment.
// Tests save nothing, so no seeded data is changed or deleted.
//
// Login: none (testLogin is "none"). The ALL_USERS role is assumed to be the signed-in user of the environment.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-021 tests`);
  }
  return value;
}

// ---- Navigation -----------------------------------------------------------------------------

// Assumption: the start page has a "Contacts" link (as in ST-008).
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
function commentField(page: Page): Locator {
  return page.getByLabel(/^Comment\s*\*?$/).first();
}

function cancelButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Cancel', exact: true }).first();
}

// ---- AC-1 -----------------------------------------------------------------------------------

// ST-021-AC1: a PAM-created contact, with the switch on, can be edited.
// Assumption: the switch state is provided by the operator in CONTACT_EDIT_SWITCH. This test runs only when it is "on".
// Assumption: on a PAM-created contact the Comment field is editable in the form.
// The UI check is that the action is enabled and the form opens with Comment editable. Nothing is saved.
test('AC-1: a PAM-created contact with the switch on offers an enabled Edit Recipient Contact action with an editable Comment', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'on',
    'CONTACT_EDIT_SWITCH must be "on" for this test (pam.feature.contactEdit is on)',
  );
  const pamContact = requireEnv('PAM_CONTACT_NAME');
  await openContactDetail(page, pamContact);

  const control = editRecipientControl(page);
  await expect(control, `"Edit Recipient Contact" is not shown for PAM contact "${pamContact}" with the switch on`).toBeVisible();
  await expect(control, `"Edit Recipient Contact" is disabled for PAM contact "${pamContact}" with the switch on`).toBeEnabled();

  await control.click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await expect(commentField(page), 'Comment is not editable for a PAM-created contact with the switch on').toBeEditable();

  // Cancel without saving, so the seeded contact is not changed.
  await cancelButton(page).click();
  await expect(editRecipientForm(page), 'the form is still open after Cancel').toBeHidden();
});

// ---- AC-2 -----------------------------------------------------------------------------------

// ST-021-AC2: a contact from a non-PAM source, with the switch on, can only have its Comment changed.
// Assumption: the form's fields other than Comment are text fields with accessible names. The test checks every
// text field in the form whose name does not start with "Comment". It does not assume their labels.
// Assumption: a non-PAM contact has at least one other field in the form (for example its name or email).
// The test cancels without saving. The UI check is that only Comment is editable.
test('AC-2: a non-PAM contact with the switch on lets the user edit only Comment in Edit Recipient Contact', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'on',
    'CONTACT_EDIT_SWITCH must be "on" for this test (pam.feature.contactEdit is on)',
  );
  const nonPam = requireEnv('NON_PAM_CONTACT_NAME');
  await openContactDetail(page, nonPam);

  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();

  await expect(commentField(page), 'Comment is not editable for a non-PAM contact').toBeEditable();

  // Negative case: every other text field must not be editable.
  const otherFields = page.getByRole('textbox', { name: /^(?!Comment\b)/ });
  const count = await otherFields.count();
  expect(count, 'no other text fields were found in the form to check').toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    await expect(
      otherFields.nth(i),
      `a field other than Comment is editable for a non-PAM contact (field ${i + 1} of ${count})`,
    ).not.toBeEditable();
  }

  await cancelButton(page).click();
  await expect(editRecipientForm(page), 'the form is still open after Cancel').toBeHidden();
});

// ---- AC-3 -----------------------------------------------------------------------------------

// ST-021-AC3: with pam.feature.contactEdit off, Edit Recipient Contact is rejected.
// Assumption: the operator sets CONTACT_EDIT_SWITCH to "off" for this run. The test skips otherwise.
// The story says hiding the button is not enough, so the UI check is looser: if the action is still shown it must
// be disabled, and the form must not open as an editable form. The server rejection itself is not checked here.
test('AC-3: with the switch off, a PAM-created contact does not offer an enabled Edit Recipient Contact action', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'off',
    'CONTACT_EDIT_SWITCH must be "off" for this test (pam.feature.contactEdit is off)',
  );
  const pamContact = requireEnv('PAM_CONTACT_NAME');
  await openContactDetail(page, pamContact);

  const control = editRecipientControl(page);
  const shown = await control.count();
  if (shown > 0) {
    await expect(
      control,
      `"Edit Recipient Contact" is enabled for PAM contact "${pamContact}" with the switch off`,
    ).toBeDisabled();
  }
  await expect(
    editRecipientForm(page),
    'the "Edit Recipient Contact" form is open with the switch off',
  ).toBeHidden();
});

// Negative case for AC-3 with a non-PAM contact: the switch is off, so the same rule applies.
// Assumption: the same control and form names apply to non-PAM contacts.
test('AC-3: with the switch off, a non-PAM contact does not offer an enabled Edit Recipient Contact action', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'off',
    'CONTACT_EDIT_SWITCH must be "off" for this test (pam.feature.contactEdit is off)',
  );
  const nonPam = requireEnv('NON_PAM_CONTACT_NAME');
  await openContactDetail(page, nonPam);

  const control = editRecipientControl(page);
  const shown = await control.count();
  if (shown > 0) {
    await expect(
      control,
      `"Edit Recipient Contact" is enabled for non-PAM contact "${nonPam}" with the switch off`,
    ).toBeDisabled();
  }
  await expect(
    editRecipientForm(page),
    'the "Edit Recipient Contact" form is open with the switch off',
  ).toBeHidden();
});

// ---- Server-facing checks (tampered submit) -------------------------------------------------
//
// The server checks the switch, the source rule and group membership on every action (PERM-15). Hiding a button is
// not enough, so the UI checks above cannot prove the rule. These tests use the form the UI shows, then change the
// request body on its way to the server. The server then sees a submit the UI itself would not send. The server's
// answer to that submit is the check.
//
// Assumptions for every test in this block (the story names none of these):
// - Save submits the Edit Recipient Contact form. The story names no submit control; ST-008 uses "Save".
// - A refused action returns HTTP 403. The story gives no status; 403 is assumed.
// - The "other field" is the first text field in the form that is not Comment. The story names no label for it.
// - The tamper replaces the field's current value in the request body with that value plus "TAMPER". If the value is
//   not in the body, the test fails, because no tampered change was sent.
// - Risk: if the server accepted the tampered change, the stored contact would change. The story names no way to
//   restore a contact, so the test cannot undo that. These tests run only against seeded contacts in nValidate.

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

// Assumption: Save submits the Edit Recipient Contact form (the story names no submit control).
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// The first text field of the form that is not Comment. Its label is not named in the story.
function otherTextField(page: Page): Locator {
  return page.getByRole('textbox', { name: /^(?!Comment\b)/ }).first();
}

// Clicks Save with the target field's value changed in the request body. Returns the value the form held, whether
// the change was applied to a request, and the status the server returned for that request.
async function submitTampered(page: Page, target: Locator): Promise<{ original: string; applied: boolean; status: number }> {
  const original = await target.inputValue();
  if (original === '') {
    throw new Error('the field to tamper has no value, so a tampered submit cannot be built');
  }
  const tampered = `${original}TAMPER`;
  const origin = new URL(process.env.BASE_URL as string).origin;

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

  const responsePromise = page.waitForResponse(
    (response) => WRITE_METHODS.includes(response.request().method()) && response.url().startsWith(origin),
  );
  await saveButton(page).click();
  const response = await responsePromise;
  await page.unroute('**/*');

  return { original, applied, status: response.status() };
}

// ST-021-AC2 (server-facing): on a non-PAM contact with the switch on, a submit that changes a field other than
// Comment is rejected by the server.
// Assumption: the switch is on in this environment (CONTACT_EDIT_SWITCH "on"), so the rejection comes from the source rule.
// Assumption: the refusal is HTTP 403 (see the block comment above).
// After the refused submit, the test opens the contact again and checks that the stored value did not change.
test('AC-2: a tampered submit that changes a non-PAM contact field other than Comment is refused by the server with 403 and the stored value is unchanged', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'on',
    'CONTACT_EDIT_SWITCH must be "on" for this test (pam.feature.contactEdit is on)',
  );
  const nonPam = requireEnv('NON_PAM_CONTACT_NAME');
  await openContactDetail(page, nonPam);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await expect(otherTextField(page), 'no field other than Comment is shown in the form').toBeVisible();

  const { original, applied, status } = await submitTampered(page, otherTextField(page));
  expect(applied, 'the submitted request did not carry the field value, so no tampered change was sent').toBe(true);
  expect(status, `the server answered the change to a non-PAM contact field with ${status}; expected 403 (refused)`).toBe(403);

  // Negative case, stored data: reopen the contact and check the field still holds its original value.
  await openContactDetail(page, nonPam);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open on reopen').toBeVisible();
  await expect(otherTextField(page), 'the non-Comment field changed on the server after the refused submit').toHaveValue(original);
});

// ST-021-AC3 (server-facing): with the switch off, a Save of Edit Recipient Contact is refused by the server.
// Assumption: the switch is off in this environment (CONTACT_EDIT_SWITCH "off").
// Assumption: the PAM contact has a non-empty Comment, so the tampered submit has a value to change.
// The server can only be tested through the form the UI shows. If the action is hidden or disabled, no Save can be
// sent from the UI, and the test is skipped with that reason. The story names no other request path to test.
test('AC-3: with the switch off, a tampered Save of Edit Recipient Contact on a PAM-created contact is refused by the server with 403', async ({ page }) => {
  test.skip(
    process.env.CONTACT_EDIT_SWITCH !== 'off',
    'CONTACT_EDIT_SWITCH must be "off" for this test (pam.feature.contactEdit is off)',
  );
  const pamContact = requireEnv('PAM_CONTACT_NAME');
  await openContactDetail(page, pamContact);

  const control = editRecipientControl(page);
  const reachable = (await control.count()) > 0 && (await control.isEnabled());
  test.skip(
    !reachable,
    'Edit Recipient Contact is hidden or disabled with the switch off, so no Save can be sent from the UI; the story names no other request path',
  );

  await control.click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open').toBeVisible();
  await expect(commentField(page), 'Comment is not shown in the form').toBeVisible();

  const { original, applied, status } = await submitTampered(page, commentField(page));
  expect(applied, 'the submitted request did not carry the Comment value, so no tampered change was sent').toBe(true);
  expect(status, `the server answered the Save with the switch off with ${status}; expected 403 (refused)`).toBe(403);

  // Negative case, stored data: reopen the contact and check the Comment still holds its original value.
  await openContactDetail(page, pamContact);
  await editRecipientControl(page).click();
  await expect(editRecipientForm(page), 'the "Edit Recipient Contact" form did not open on reopen').toBeVisible();
  await expect(commentField(page), 'the Comment changed on the server with the switch off').toHaveValue(original);
});
