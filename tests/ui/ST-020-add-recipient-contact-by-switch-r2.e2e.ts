import { test, expect, type Page, type Locator, type Response } from '@playwright/test';

// ST-020 (round 2): Permit Add Recipient Contact by switch (postman-pam-04). PERM-14.
//
// Role permission: "Add Recipient Contact" (Contacts, Grant Detail, Recipient Detail) is allowed for
// ALL_USERS and gated by the switch pam.feature.contactEdit (off in Production). The server checks the
// group membership and the switch on every action. Hiding a button is not enough (PERM-14), so each
// test sends a real add through the save step and reads the server's answer. It does not trust what
// the page shows.
//
// Assumptions (the story names no API path, no field labels and no message text):
// - The action is the add flow's save request: a non-GET request to the BASE_URL origin. The first such
//   answer after "Save" is the server's answer to the add.
// - The add flow uses the ST-007 labels and buttons (same app): "Add Recipient Contact" opens step 1,
//   "New Contact" starts step 2 (Full Name, Organization (recipient, by UEI), Email), "Next" moves on,
//   step 3 lists grants by checkbox, step 4 shows "confirm" and a "Save" button.
// - AC-2 (switch off): the add flow may be hidden from the page. The test then opens it with a click event
//   on the control (what a client that sends the action would do). The server must still refuse the add.
//   If the control is not in the page at all, the test fails: the story names no other path to the action.
// - AC-1 caller: the app has no login, so the default caller is assumed to be an ALL_USERS member.
//   The story names no other identity, so no wrong-role case exists here. The environment owner confirms
//   this through ST020_CALLER_IS_ALL_USERS (see beforeAll).
// - Refusal is an authorization answer: HTTP 401 or 403. Allow is a 2xx answer to the save request.
// - The story names no delete path. Contacts saved by the AC-1 tests keep a run-unique name and are not
//   removed. Tests never change or delete data they did not create.
//
// Environment:
//   BASE_URL                    the app under test (required; otherwise every test skips)
//   PAM_FEATURE_CONTACT_EDIT    "on" or "off": the state of pam.feature.contactEdit in this environment
//   GRANT_NAMES                 comma-separated grant names; the first one is used on step 3
//   RECIPIENT_NAME              the name of a recipient, used for Recipient Detail
//   RECIPIENT_UEI               a valid recipient UEI for the Organization field (ST-007 fixture)
//   ST020_RUN_TAG               run-unique tag for contact names (for example the CI build number)
//   ST020_CALLER_IS_ALL_USERS   must be "yes": the environment owner confirms the default caller is ALL_USERS

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const ACTION = 'Add Recipient Contact';
const SWITCH = 'pam.feature.contactEdit';
const PAGES = ['Contacts', 'Grant Detail', 'Recipient Detail'] as const;
type PageName = (typeof PAGES)[number];

const ALLOWED_STATUSES = [200, 201, 202, 204];
const REFUSED_STATUSES = [401, 403];

// Guards for the run. They apply only when BASE_URL is set, so the file still skips cleanly without it.
// - A run-unique tag keeps contact names apart between runs (no shared names, no leftovers reused).
// - The ALL_USERS confirmation is the only verification available: the story names no login or group
//   lookup, so the UI cannot check membership itself.
test.beforeAll(() => {
  if (!process.env.BASE_URL) {
    return;
  }
  const tag = (process.env.ST020_RUN_TAG ?? '').trim();
  if (!tag || tag === 'run' || tag === 'local') {
    throw new Error('ST020_RUN_TAG must be set to a run-unique value (for example the CI build number); it must not be "run" or "local"');
  }
  if ((process.env.ST020_CALLER_IS_ALL_USERS ?? '').trim().toLowerCase() !== 'yes') {
    throw new Error(
      'ST020_CALLER_IS_ALL_USERS must be "yes": the environment owner confirms that the default caller (no login) is an ALL_USERS member',
    );
  }
});

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-020 tests`);
  }
  return value;
}

function firstGrant(): string {
  const grant = requireEnv('GRANT_NAMES')
    .split(',')
    .map((g) => g.trim())
    .filter((g) => g !== '')[0];
  if (!grant) {
    throw new Error('GRANT_NAMES must list at least one grant name');
  }
  return grant;
}

function switchState(): 'on' | 'off' {
  const value = requireEnv('PAM_FEATURE_CONTACT_EDIT').toLowerCase();
  if (value !== 'on' && value !== 'off') {
    throw new Error('PAM_FEATURE_CONTACT_EDIT must be "on" or "off"');
  }
  return value;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Unique per test: fixed prefix, run tag, worker index, page slug and a counter. No randomness.
let seq = 0;
function uniqueContact(workerIndex: number, label: string): { name: string; email: string } {
  seq += 1;
  const tag = (process.env.ST020_RUN_TAG ?? '').replace(/[^A-Za-z0-9]/g, '');
  const slug = label.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
  return {
    name: `ST020 QA ${tag} w${workerIndex} ${slug} n${seq}`,
    email: `st020.${tag}.w${workerIndex}.${slug}.n${seq}@example.test`.toLowerCase(),
  };
}

// ---- Navigation and locators ----------------------------------------------------------------------

// Assumption: the start page has links named "Contacts", "Recipients" and the grant and recipient names.
async function openPage(page: Page, name: PageName) {
  await page.goto('/');
  if (name === 'Contacts') {
    await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  } else if (name === 'Grant Detail') {
    await page.getByRole('link', { name: firstGrant(), exact: true }).first().click();
  } else {
    await page.getByRole('link', { name: 'Recipients', exact: true }).click();
    await page.getByRole('link', { name: requireEnv('RECIPIENT_NAME'), exact: true }).first().click();
  }
}

// The story names the action but not the control type, so a button or a link is accepted.
function addControl(page: Page): Locator {
  return page
    .getByRole('button', { name: ACTION, exact: true })
    .or(page.getByRole('link', { name: ACTION, exact: true }))
    .first();
}

// Step 1 of the add flow (ST-007 label).
function addFlowSearch(page: Page): Locator {
  return page.getByRole('textbox', { name: /name or email/i }).first();
}

function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Field by its label. A trailing "*" (required marker) is allowed.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Resolves with the first non-GET answer from the app's own origin. Register it right before "Save".
function nextServerWrite(page: Page): Promise<Response> {
  const origin = new URL(process.env.BASE_URL as string).origin;
  return page.waitForResponse((r) => r.url().startsWith(origin) && r.request().method() !== 'GET');
}

// Opens the add flow from the current page and waits for step 1.
async function openAddFlowByClick(page: Page, name: PageName) {
  await addControl(page).click();
  await expect(addFlowSearch(page), `${ACTION} on ${name} did not open the add flow`).toBeVisible();
}

// Drives a valid new contact through the add flow to the save step and sends the save.
// Returns the server's answer to that save request.
async function sendValidAddThroughSave(page: Page, contact: { name: string; email: string }, grant: string): Promise<Response> {
  await newContactControl(page).click();
  await field(page, 'Full Name').fill(contact.name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(contact.email);
  await nextButton(page).click();

  // Step 3: the grant is checked (check() is a no-op when it is already pre-selected).
  await grantCheckbox(page, grant).check();
  await nextButton(page).click();

  await expect(page.getByText(/confirm/i).first(), 'the confirmation step (step 4) is not shown').toBeVisible();
  const answer = nextServerWrite(page);
  await saveButton(page).click();
  return answer;
}

// ---- AC-1 ---------------------------------------------------------------------------------------

// Assumption: AC-1 applies when pam.feature.contactEdit is on in this environment and the caller is ALL_USERS.
// The test shows the control to the user, sends a valid add through save, and asserts the server allows it.
for (const name of PAGES) {
  test(`AC-1: with ${SWITCH} on, the server allows ${ACTION} on ${name} and saves the contact`, async ({ page }) => {
    test.skip(switchState() !== 'on', `${SWITCH} is not on in this environment`);

    await openPage(page, name);
    const control = addControl(page);
    await expect(control, `${ACTION} is not shown on ${name} while ${SWITCH} is on`).toBeVisible();
    await expect(control, `${ACTION} on ${name} is shown but not enabled while ${SWITCH} is on`).toBeEnabled();
    await openAddFlowByClick(page, name);

    const contact = uniqueContact(test.info().workerIndex, `allow ${name}`);
    const answer = await sendValidAddThroughSave(page, contact, firstGrant());
    const status = answer.status();

    expect(
      ALLOWED_STATUSES,
      `the server did not allow ${ACTION} on ${name} while ${SWITCH} is on (answered ${status} to ${answer.request().method()} ${answer.url()})`,
    ).toContain(status);
  });
}

// ---- AC-2 ---------------------------------------------------------------------------------------

// Assumption: AC-2 applies when pam.feature.contactEdit is off in this environment and the caller is ALL_USERS,
// so any refusal comes from the switch and not from the caller's group. The control is opened with a click
// event even when it is hidden. The valid add is then sent through save, and the test asserts the server
// refuses it with 401 or 403.
for (const name of PAGES) {
  test(`AC-2: with ${SWITCH} off, the server rejects ${ACTION} on ${name} with 401 or 403`, async ({ page }) => {
    test.skip(switchState() !== 'off', `${SWITCH} is not off in this environment`);

    await openPage(page, name);
    const control = addControl(page);
    await expect(control, `${ACTION} control is not in the page on ${name}, so no add can be sent to the server`).toBeAttached();
    await control.dispatchEvent('click');
    await expect(addFlowSearch(page), `${ACTION} on ${name} did not open the add flow to send the add`).toBeVisible();

    const contact = uniqueContact(test.info().workerIndex, `refused ${name}`);
    const answer = await sendValidAddThroughSave(page, contact, firstGrant());
    const status = answer.status();

    expect(
      REFUSED_STATUSES,
      `the server must reject ${ACTION} on ${name} while ${SWITCH} is off (answered ${status} to ${answer.request().method()} ${answer.url()})`,
    ).toContain(status);
  });
}
