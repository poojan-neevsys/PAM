import { test, expect, type Page } from '@playwright/test';

// ST-006: View grantor contact detail (postman-pam-04).
// Read-only UI tests. The story gives no UI or API path to create a grantor contact,
// so these tests create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the test environment already contains one grantor contact.
// Its exact name is read from GRANTOR_CONTACT_NAME. If it is missing, the test fails
// with a message instead of passing on an unknown page.
function grantorName(): string {
  const name = process.env.GRANTOR_CONTACT_NAME ?? '';
  if (!name) {
    throw new Error('GRANTOR_CONTACT_NAME must name a seeded grantor contact');
  }
  return name;
}

// Assumption: the grantor contact name is displayed in the By Contact grid of the
// Contacts page (reached as in ST-004). The story does not name where the name appears.
// Assumption: the name is clickable as a link or as a grid cell.
async function openGrantorContactDetail(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  // Assumption: the "By Contact" view is a tab, button or link with that name.
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
    .click();

  const nameControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(nameControl, `grantor contact "${name}" is not displayed`).toBeVisible();
  await nameControl.click();

  // Wait until Contact Detail has opened before checking what it contains.
  await expect(
    page.getByText('Contact Detail', { exact: true }).first(),
    'clicking the grantor contact name did not open Contact Detail',
  ).toBeVisible();
}

// Assumption: the Edit button is a button (or link) named "Edit".
function editButton(page: Page) {
  return page
    .getByRole('button', { name: 'Edit', exact: true })
    .or(page.getByRole('link', { name: 'Edit', exact: true }));
}

// Assumption: the Comment card is identified by the text "Comment" (as a heading or
// plain text) on the detail page.
function commentCard(page: Page) {
  return page
    .getByRole('heading', { name: 'Comment', exact: true })
    .or(page.getByText('Comment', { exact: true }));
}

test('AC-1: clicking a grantor contact name opens Contact Detail showing that contact', async ({ page }) => {
  const name = grantorName();
  await openGrantorContactDetail(page, name);
  await expect(
    page.getByText(name, { exact: true }).first(),
    `the grantor contact "${name}" is not shown on Contact Detail`,
  ).toBeVisible();
});

test('AC-1: the grantor Contact Detail has no Edit button', async ({ page }) => {
  // Negative case: the recipient detail (FR-CON-04) has an Edit button, the grantor one must not.
  const name = grantorName();
  await openGrantorContactDetail(page, name);
  await expect(
    editButton(page),
    'the grantor Contact Detail shows an Edit button, but the story says it must not',
  ).toHaveCount(0);
});

test('AC-1: the grantor Contact Detail has no Comment card', async ({ page }) => {
  // Negative case: the recipient detail (FR-CON-04) has a Comment card, the grantor one must not.
  const name = grantorName();
  await openGrantorContactDetail(page, name);
  await expect(
    commentCard(page),
    'the grantor Contact Detail shows a Comment card, but the story says it must not',
  ).toHaveCount(0);
});

// Assumption (layout): "same layout as the recipient contact detail" is checked as the
// visible headings (in order) and the visible button names (in order) of Contact Detail.
// The story names no individual layout fields, so this is the closest checkable definition.
// Edit, Comment and the contact's own name are left out on both screens, because the name
// differs per contact and the story allows only Edit and Comment to be missing.
// Assumption: a recipient contact named by RECIPIENT_CONTACT_NAME is seeded in the same
// environment as the grantor contact. The recipient detail is FR-CON-04, the baseline.
function recipientName(): string {
  const name = process.env.RECIPIENT_CONTACT_NAME ?? '';
  if (!name) {
    throw new Error('RECIPIENT_CONTACT_NAME must name a seeded recipient contact');
  }
  return name;
}

// Assumption: the By Contact grid is reached as in openGrantorContactDetail.
async function openByContactGrid(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
    .click();
}

// Opens Contact Detail for a named contact from the By Contact grid and waits for it.
async function openContactDetail(page: Page, name: string) {
  await openByContactGrid(page);
  const nameControl = page
    .getByRole('link', { name, exact: true })
    .or(page.getByRole('cell', { name, exact: true }))
    .first();
  await expect(nameControl, `contact "${name}" is not displayed in the By Contact grid`).toBeVisible();
  await nameControl.click();
  await expect(
    page.getByText('Contact Detail', { exact: true }).first(),
    `clicking "${name}" did not open Contact Detail`,
  ).toBeVisible();
  await expect(
    page.getByText(name, { exact: true }).first(),
    `"${name}" is not shown on Contact Detail`,
  ).toBeVisible();
}

// Layout signature of the open Contact Detail page: visible heading texts and visible
// button names, in page order, without Edit, Comment and the contact's own name.
async function layoutSignature(page: Page, contactName: string) {
  const excluded = new Set(['Edit', 'Comment', contactName]);
  const headings = (await page.getByRole('heading').allTextContents())
    .map((text) => text.trim())
    .filter((text) => text !== '' && !excluded.has(text));
  const buttons = (await page.getByRole('button').allTextContents())
    .map((text) => text.trim())
    .filter((text) => text !== '' && !excluded.has(text));
  return { headings, buttons };
}

// Fixture guard. The story gives no UI or API path to create contacts, so the environment
// must already hold both contacts. Check once, before any test runs, and fail with a clear
// message naming the missing contact. Nothing is created or changed here.
test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ baseURL: process.env.BASE_URL });
  const page = await context.newPage();
  try {
    await openByContactGrid(page);
    for (const name of [grantorName(), recipientName()]) {
      await expect(
        page
          .getByRole('link', { name, exact: true })
          .or(page.getByRole('cell', { name, exact: true }))
          .first(),
        `fixture missing: contact "${name}" is not in the By Contact grid`,
      ).toBeVisible();
    }
  } finally {
    await context.close();
  }
});

test('AC-1: the grantor Contact Detail has the same layout as the recipient Contact Detail, without Edit and Comment', async ({ page }) => {
  const grantor = grantorName();
  const recipient = recipientName();

  // Baseline: the recipient detail (FR-CON-04) has the Edit button and the Comment card.
  await openContactDetail(page, recipient);
  await expect(
    editButton(page),
    'the recipient Contact Detail has no Edit button, so it cannot serve as the layout baseline',
  ).toBeVisible();
  await expect(
    commentCard(page).first(),
    'the recipient Contact Detail has no Comment card, so it cannot serve as the layout baseline',
  ).toBeVisible();
  const recipientLayout = await layoutSignature(page, recipient);
  expect(recipientLayout.headings.length, 'the recipient Contact Detail shows no headings to compare').toBeGreaterThan(0);

  // Grantor detail (FR-CON-04b): same layout, without Edit and Comment.
  await openContactDetail(page, grantor);
  await expect(editButton(page), 'the grantor Contact Detail shows an Edit button, but the story says it must not').toHaveCount(0);
  await expect(commentCard(page), 'the grantor Contact Detail shows a Comment card, but the story says it must not').toHaveCount(0);
  const grantorLayout = await layoutSignature(page, grantor);

  expect(
    grantorLayout.headings,
    'the grantor Contact Detail headings differ from the recipient Contact Detail headings',
  ).toEqual(recipientLayout.headings);
  expect(
    grantorLayout.buttons,
    'the grantor Contact Detail buttons differ from the recipient Contact Detail buttons',
  ).toEqual(recipientLayout.buttons);
});
