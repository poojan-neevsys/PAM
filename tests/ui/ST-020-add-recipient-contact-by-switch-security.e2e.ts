import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-020 security tests (postman-pam-04, PERM-14): the server allows or rejects "Add Recipient Contact"
// according to the switch pam.feature.contactEdit. Hiding a button is not enough, so these tests do not
// rely on what the page shows. They drive the action and read the server's answer.
//
// How the server is reached (assumptions, the story names no API path):
// - The action sends a non-GET request to the BASE_URL origin. The first such response after the action
//   is the server's answer to the action.
// - When the control is hidden (switch off), the test still fires a click on it with dispatchEvent. This
//   simulates a user or client who sends the action although the page hides it. The server must refuse it.
//   If the control is not in the page at all, the test fails: the story gives no other path to the action.
// - Refusal is an authorization answer: HTTP 401 or 403.
// - Allow is a successful save: a 2xx answer to the save request, with no 401 or 403.
// - ALL_USERS identity: testLogin is "none" and the app has no login, so the default caller is assumed to be
//   an ALL_USERS member. No other identity is named in the story, so there is no wrong-role case here.
// - The story names no delete path. Contacts saved by the allow tests carry a run tag and are not removed.
//   Tests never change or delete existing data.
//
// Environment (same as the sibling ST-020 file):
//   BASE_URL                  the app under test (required, otherwise tests skip)
//   PAM_FEATURE_CONTACT_EDIT  "on" or "off": the state of pam.feature.contactEdit in this environment
//   GRANT_NAMES               comma-separated grant names; the first one is used on step 3
//   RECIPIENT_NAME            the name of a recipient, used for Recipient Detail
//   ST020_RUN_TAG             optional tag for the names of contacts saved by the allow tests

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const ACTION = 'Add Recipient Contact';
const SWITCH = 'pam.feature.contactEdit';
const PAGES = ['Contacts', 'Grant Detail', 'Recipient Detail'] as const;
type PageName = (typeof PAGES)[number];

const RUN = process.env.ST020_RUN_TAG || 'run';
let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `ST020-QA-${RUN}-${label}-${seq}`;
}

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) throw new Error(`${name} must be set to a seeded value for ST-020 tests`);
  return value;
}

function switchState(): 'on' | 'off' {
  const value = requireEnv('PAM_FEATURE_CONTACT_EDIT').toLowerCase();
  if (value !== 'on' && value !== 'off') throw new Error('PAM_FEATURE_CONTACT_EDIT must be "on" or "off"');
  return value;
}

function appOrigin(): string {
  return new URL(process.env.BASE_URL as string).origin;
}

function addControl(page: Page): Locator {
  return page
    .getByRole('button', { name: ACTION, exact: true })
    .or(page.getByRole('link', { name: ACTION, exact: true }))
    .first();
}

// Opens a page from the start page. Same links as the sibling ST-020 file.
async function openPage(page: Page, name: PageName): Promise<void> {
  await page.goto('/');
  if (name === 'Contacts') {
    await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  } else if (name === 'Grant Detail') {
    await page.getByRole('link', { name: requireEnv('GRANT_NAMES').split(',')[0].trim(), exact: true }).first().click();
  } else {
    await page.getByRole('link', { name: 'Recipients', exact: true }).click();
    await page.getByRole('link', { name: requireEnv('RECIPIENT_NAME'), exact: true }).first().click();
  }
}

// Step 2 field by label. Labels can carry a suffix such as "*".
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${label}`, 'i')).first();
}

// Step 3 grant row: a row with a checkbox that shows the grant's exact name.
function grantRow(page: Page, grantName: string): Locator {
  return page
    .getByRole('row')
    .filter({ has: page.getByRole('checkbox') })
    .filter({ has: page.getByText(grantName, { exact: true }) })
    .first();
}

// Waits for the first non-GET answer from the app's own origin. Set up before the action is sent.
function nextServerWrite(page: Page) {
  const origin = appOrigin();
  return page.waitForResponse((r) => r.url().startsWith(origin) && r.request().method() !== 'GET');
}

// Drives the add flow through the save step on the current page. Returns the save request's answer.
// Assumptions as in the sibling ST-020 file and ST-007: "Add Recipient Contact" opens step 1; "New Contact"
// starts step 2; Full Name, Organization and Email are the step 2 fields; "Next" moves on; "Save" saves.
async function addContactThroughSave(page: Page, name: string) {
  await expect(addControl(page), `${ACTION} must be shown while ${SWITCH} is on`).toBeVisible();
  await addControl(page).click();

  const newContact = page
    .getByRole('button', { name: /^(new|create new)( contact)?$/i })
    .or(page.getByRole('link', { name: /^(new|create new)( contact)?$/i }))
    .first();
  await newContact.click();

  await field(page, 'Full Name').fill(name);
  await field(page, 'Organization').click();
  const option = page.getByRole('option').first();
  await expect(option, 'Organization must offer a suggestion').toBeVisible();
  await option.click();
  await field(page, 'Email').fill(`${name.toLowerCase()}@example.com`);
  await page.getByRole('button', { name: /^next$/i }).click();

  const grant = requireEnv('GRANT_NAMES').split(',')[0].trim();
  await expect(grantRow(page, grant), `grant "${grant}" must be listed in step 3`).toBeVisible();
  await grantRow(page, grant).getByRole('checkbox').check();
  await page.getByRole('button', { name: /^next$/i }).click();

  const save = page.getByRole('button', { name: /^(save|confirm|submit)$/i }).first();
  await expect(save, 'step 4 must show the save action').toBeVisible();
  const answer = nextServerWrite(page);
  await save.click();
  return answer;
}

// ---- AC-1 ---------------------------------------------------------------------------------

// AC-1 server check: the switch is on and the caller is ALL_USERS. The server must allow the add.
for (const name of PAGES) {
  test(`AC-1: with ${SWITCH} on, the server allows ${ACTION} on ${name} and saves the contact`, async ({ page }) => {
    test.skip(switchState() !== 'on', `${SWITCH} is not on in this environment`);

    await openPage(page, name);
    const answer = await addContactThroughSave(page, uniqueName(`allow-${name.replace(/\s+/g, '').toLowerCase()}`));
    const status = answer.status();

    expect([401, 403], `the server refused ${ACTION} on ${name} while ${SWITCH} is on`).not.toContain(status);
    expect([200, 201, 202, 204], `${ACTION} on ${name} must succeed on the server (got ${status})`).toContain(status);
    await expect(
      page.getByRole('button', { name: /^(save|confirm|submit)$/i }).first(),
      'the dialog must close when the save succeeds',
    ).toBeHidden();
  });
}

// ---- AC-2 ---------------------------------------------------------------------------------

// AC-2 server check: the switch is off. Even when the page hides the control, the server must reject the
// action sent to it. The test sends the action with a click event on the control and reads the answer.
for (const name of PAGES) {
  test(`AC-2: with ${SWITCH} off, the server rejects ${ACTION} on ${name} with 401 or 403`, async ({ page }) => {
    test.skip(switchState() !== 'off', `${SWITCH} is not off in this environment`);

    await openPage(page, name);
    const control = addControl(page);
    await expect(control, `${ACTION} control must be in the page to exercise the server action on ${name}`).toBeAttached();

    const answer = nextServerWrite(page);
    await control.dispatchEvent('click');
    const response = await answer;

    expect(
      [401, 403],
      `the server must reject ${ACTION} on ${name} while ${SWITCH} is off (got ${response.status()} ${response.url()})`,
    ).toContain(response.status());
  });
}
