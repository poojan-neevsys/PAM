import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-020: Permit Add Recipient Contact by switch (postman-pam-04). PERM-14.
//
// Role permission: "Add Recipient Contact" (Contacts, Grant Detail, Recipient Detail) is allowed
// for ALL_USERS and gated by the switch pam.feature.contactEdit (off in Production).
// The server checks group membership and the switch on every action. Hiding a button is not
// enough (PERM-14), so a UI test can only see what the user sees. It cannot call the server
// directly, because the story names no API path.
//
// Data: the story names no seeded data, so the tests read fixtures from the environment and
// never create, change or delete data.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const ACTION = 'Add Recipient Contact';
const SWITCH = 'pam.feature.contactEdit';
const PAGES = ['Contacts', 'Grant Detail', 'Recipient Detail'] as const;
type PageName = (typeof PAGES)[number];

// Environment fixtures (the story names none):
//   PAM_FEATURE_CONTACT_EDIT  the state of pam.feature.contactEdit in this environment: "on" or "off"
//   GRANT_NAMES               comma-separated grant names; the first one is used for Grant Detail
//   RECIPIENT_NAME            the name of a recipient, used for Recipient Detail
function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for ST-020 tests`);
  }
  return value;
}

// Assumption: the environment states the switch value so the test knows which criterion applies.
// Each test skips when the state does not match its criterion (AC-1 needs "on", AC-2 needs "off").
function switchState(): 'on' | 'off' {
  const value = requireEnv('PAM_FEATURE_CONTACT_EDIT').toLowerCase();
  if (value !== 'on' && value !== 'off') {
    throw new Error('PAM_FEATURE_CONTACT_EDIT must be "on" or "off"');
  }
  return value;
}

// Assumption: "Add Recipient Contact" is a button or a link on each of the three pages.
// The story names the action but not the control type.
function addControl(page: Page): Locator {
  return page
    .getByRole('button', { name: ACTION, exact: true })
    .or(page.getByRole('link', { name: ACTION, exact: true }))
    .first();
}

// Assumption: the search step of the add flow has a text box labelled with "name or email"
// (as on the ST-007 flow). Used only to show whether the add flow opened.
function addFlowSearch(page: Page): Locator {
  return page.getByRole('textbox', { name: /name or email/i }).first();
}

// Assumption: the start page has links named "Contacts", "Recipients" and grant names.
async function openPage(page: Page, name: PageName) {
  await page.goto('/');
  if (name === 'Contacts') {
    await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  } else if (name === 'Grant Detail') {
    const grant = requireEnv('GRANT_NAMES').split(',').map((g) => g.trim()).filter(Boolean)[0];
    await page.getByRole('link', { name: grant, exact: true }).first().click();
  } else {
    await page.getByRole('link', { name: 'Recipients', exact: true }).click();
    await page.getByRole('link', { name: requireEnv('RECIPIENT_NAME'), exact: true }).first().click();
  }
}

// Denial wording. The story gives no message text, so this is a loose match on the usual denial
// words. It is used only to show that a denial was shown after a click.
const DENIED = /not (allowed|permitted|authori[sz]ed|available)|permission|denied|unauthori[sz]ed/i;

// ---- AC-1 ---------------------------------------------------------------------------------

// Assumption: AC-1 applies when the environment has pam.feature.contactEdit on and the test
// user is an ALL_USERS member (the app has no login, so the default user is assumed to be one).
for (const name of PAGES) {
  test(`AC-1: with ${SWITCH} on, ${ACTION} is shown and allowed on ${name}`, async ({ page }) => {
    test.skip(switchState() !== 'on', `${SWITCH} is not on in this environment`);

    await openPage(page, name);

    const control = addControl(page);
    await expect(control, `${ACTION} is not shown on ${name} while ${SWITCH} is on`).toBeVisible();
    await expect(control, `${ACTION} is shown on ${name} but is not enabled`).toBeEnabled();

    // The server allows the action: the add flow opens and no denial alert is shown.
    await control.click();
    await expect(addFlowSearch(page), `${ACTION} on ${name} did not open the add flow`).toBeVisible();
    await expect(
      page.getByRole('alert').filter({ hasText: DENIED }),
      `${ACTION} on ${name} shows a denial message although it should be allowed`,
    ).toHaveCount(0);
  });
}

// ---- AC-2 ---------------------------------------------------------------------------------

// Assumption: AC-2 applies when the environment has pam.feature.contactEdit off.
// A UI test cannot see the server reject a call directly. The UI check is that the add flow never
// opens on the three pages. When the control is still shown, a click must give a denial message.
// When the control is hidden, there is nothing to click, and the add flow must still not open.
for (const name of PAGES) {
  test(`AC-2: with ${SWITCH} off, ${ACTION} does not open on ${name}`, async ({ page }) => {
    test.skip(switchState() !== 'off', `${SWITCH} is not off in this environment`);

    await openPage(page, name);

    const control = addControl(page);
    if (await control.isVisible()) {
      await control.click();
      await expect(
        page.getByText(DENIED).first(),
        `${ACTION} on ${name} gave no denial message while ${SWITCH} is off`,
      ).toBeVisible();
    }

    // Negative case: whether shown or hidden, the add flow must not open.
    await expect(
      addFlowSearch(page),
      `${ACTION} opened the add flow on ${name} while ${SWITCH} is off`,
    ).toHaveCount(0);
  });
}
