import { test, expect, type Page, type Locator, type TestInfo } from '@playwright/test';

// Story: Re-design the contacts page (round 2 of contacts-table-redesign.e2e.ts).
// This file replaces the AC-1 to AC-4 tests of the earlier file. Those tests used page-wide locators,
// so unrelated content could pass them. The earlier file is not edited here (existing files may only gain lines).
//
// Data: the story names no seed data and no delete control. Each test that needs contacts creates its own
// uniquely named PAM contact through the ST-007 flow (Grant Detail > Add Recipient Contact > New Contact >
// Continue > Continue > Save). Contacts are left in place. Tests never edit or delete data they did not create.
//
// Environment (the same fixtures ST-007 uses, plus one run tag):
//   GRANT_NAMES    comma-separated grant names; the first is the grant the creation flow starts from
//   RECIPIENT_UEI  a valid recipient UEI for the Organization field
//   TEST_RUN_TAG   a run-unique value (for example the CI build number); must not be "local"

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const NO_MATCH = 'zz-no-such-contact-7f3a';

// Assumption: the story names the "contacts page" but no path, so the page is reached from the home
// page through a link named "Contacts". No login is required.
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
}

// Assumption: the contacts list is a table (or grid). Every table assertion below is scoped to it.
function contactsTable(page: Page): Locator {
  return page.getByRole('table').or(page.getByRole('grid')).first();
}

// Data rows of the contacts table: rows that do not contain a column header.
function dataRows(page: Page): Locator {
  return contactsTable(page)
    .getByRole('row')
    .filter({ hasNot: page.getByRole('columnheader') });
}

// The data row of the contacts table whose Name cell holds the given contact name.
function contactRow(page: Page, name: string): Locator {
  return contactsTable(page)
    .getByRole('row')
    .filter({
      has: page
        .getByRole('cell', { name, exact: true })
        .or(page.getByRole('gridcell', { name, exact: true })),
    })
    .first();
}

// The contact name as visible text (a table cell or a phone card).
function contactNameText(page: Page, name: string): Locator {
  return page.getByText(name, { exact: true }).first();
}

// Assumption: the story says "sort and filter" but names no field. The search or filter box is labelled
// "Search" or "Filter".
function searchBox(page: Page): Locator {
  return page
    .getByRole('searchbox', { name: /search|filter/i })
    .or(page.getByRole('textbox', { name: /search|filter/i }))
    .first();
}

// Assumption (AC-4): any visible, non-empty message that says there are no (matching) contacts counts.
function emptyStateMessage(page: Page): Locator {
  return page.getByText(/\bno\b[^.]*\b(contacts?|results?|matches?|matching)\b/i).first();
}

// ---- Data creation (same flow as ST-007) ------------------------------------------------------

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set to a seeded value for the contacts page tests`);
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

// The run tag keeps names apart between runs. It is required, so a default value cannot make two runs collide.
function runTag(): string {
  return (process.env.TEST_RUN_TAG ?? '').trim().replace(/[^A-Za-z0-9]/g, '');
}

// Unique per contact: fixed prefix, required run tag, worker index, retry index and a counter.
// Two workers never share a worker index at the same time, and the counter keeps one worker's contacts apart.
let createdCount = 0;
function uniqueContact(testInfo: TestInfo): { name: string; email: string } {
  createdCount += 1;
  const tag = runTag();
  const slot = `w${testInfo.workerIndex}r${testInfo.retry}n${createdCount}`;
  return {
    name: `PAM REDESIGN ${tag} ${slot}`,
    email: `pam.redesign.${tag}.${slot}@example.test`.toLowerCase(),
  };
}

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail (as in ST-007).
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: the control that opens the new-contact form is named "New Contact" (or "Create New Contact"), as in ST-007.
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Field by its label as ST-007 spells it. A trailing "*" (required) is optional.
// Assumption: "Full Name", "Organization (recipient, by UEI)" and "Email" are the labels ST-007 uses; they are
// not restated in the contacts story, so they are taken from ST-007 and must match the running app.
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRegex(label)}\\s*\\*?$`)).first();
}

// Assumption: "Continue" or "Next" moves between steps (as in ST-007).
function nextButton(page: Page): Locator {
  return page.getByRole('button', { name: /^(Continue|Next)$/ }).first();
}

// Assumption: "Save" is the button on the confirmation screen (step 4), as in ST-007.
function saveButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Save', exact: true }).first();
}

// Assumption: a grant is chosen on step 3 by a checkbox named after the grant (as in ST-007).
function grantCheckbox(page: Page, grant: string): Locator {
  return page.getByRole('checkbox', { name: grant, exact: true }).first();
}

// Creates one uniquely named PAM contact and returns it. Only this contact is created.
// Assumption: after Save the confirmation screen closes, so waiting for it to hide means the save has finished.
async function createContact(page: Page, testInfo: TestInfo): Promise<{ name: string; email: string }> {
  const grants = grantNames();
  const contact = uniqueContact(testInfo);

  await page.goto('/');
  await page.getByRole('link', { name: grants[0], exact: true }).first().click();
  await expect(addRecipientControl(page), `Grant Detail for "${grants[0]}" does not show Add Recipient Contact`).toBeVisible();
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'Full Name'), 'the new-contact form did not open').toBeVisible();
  await field(page, 'Full Name').fill(contact.name);
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(contact.email);
  await nextButton(page).click();

  // Step 3: the grant the flow started from is pre-selected.
  await expect(grantCheckbox(page, grants[0]), `grant "${grants[0]}" is not pre-selected in step 3`).toBeChecked();
  await nextButton(page).click();

  // Step 4: confirmation, then save.
  await expect(page.getByText(/confirm/i).first(), 'the confirmation screen (step 4) is not shown').toBeVisible();
  await saveButton(page).click();
  await expect(
    page.getByText(/confirm/i).first(),
    'the contact was not saved; the confirmation screen is still shown',
  ).toBeHidden();
  return contact;
}

// The run tag must be run-unique. "local" and an empty value are rejected before any test creates data.
test.beforeAll(() => {
  if (!process.env.BASE_URL) {
    return;
  }
  const tag = runTag();
  if (!tag || tag.toLowerCase() === 'local') {
    throw new Error('TEST_RUN_TAG must be set to a run-unique value (for example the CI build number); it must not be "local"');
  }
});

// ---- AC-1 ------------------------------------------------------------------------------------

// Assumption: Name, Email and Phone are the core columns of the real data model, so they are required here.
test('AC-1: the contacts table has Name, Email and Phone column headers', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await createContact(page, testInfo);
  await openContactsPage(page);

  const table = contactsTable(page);
  await expect(table, 'the contacts table is not shown on the contacts page').toBeVisible();
  for (const column of ['Name', 'Email', 'Phone']) {
    await expect(
      table.getByRole('columnheader', { name: column, exact: true }),
      `column header "${column}" is missing from the contacts table`,
    ).toBeVisible();
  }
});

// Assumption: the story gives Company, Status and Date Added as examples of columns. They are asserted
// as real columns of the contacts table. If the data model differs, adjust this test.
test('AC-1: the contacts table also has Company, Status and Date Added column headers', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  await createContact(page, testInfo);
  await openContactsPage(page);

  const table = contactsTable(page);
  await expect(table, 'the contacts table is not shown on the contacts page').toBeVisible();
  for (const column of ['Company', 'Status', 'Date Added']) {
    await expect(
      table.getByRole('columnheader', { name: column, exact: true }),
      `column header "${column}" is missing from the contacts table`,
    ).toBeVisible();
  }
});

// Negative case: headers alone, or an empty-state message, do not count. The created contact must be a
// data row inside the contacts table.
test('AC-1: the new contact is a data row inside the contacts table', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const contact = await createContact(page, testInfo);
  await openContactsPage(page);

  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
  await expect(
    contactRow(page, contact.name),
    `the new contact "${contact.name}" is not a data row inside the contacts table`,
  ).toBeVisible();
  await expect(emptyStateMessage(page), 'an empty-state message is shown although a contact exists').toBeHidden();
});

// ---- AC-2 ------------------------------------------------------------------------------------

// Assumption: the check reads the computed background colour of the contacts table's data rows.
// Pass if the first three contact rows alternate (A, B, A with A != B), or if hovering a contact row
// changes its background (hover highlight). Three contacts are created so the table has three contact rows.
test('AC-2: contact rows alternate shading or change background on hover', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  const contacts: { name: string; email: string }[] = [];
  for (let i = 0; i < 3; i += 1) {
    contacts.push(await createContact(page, testInfo));
  }
  await openContactsPage(page);

  const table = contactsTable(page);
  await expect(table, 'the contacts table is not shown on the contacts page').toBeVisible();
  for (const contact of contacts) {
    await expect(
      contactRow(page, contact.name),
      `the new contact "${contact.name}" is not a data row inside the contacts table`,
    ).toBeVisible();
  }

  const rows = dataRows(page);
  await expect(rows.nth(2), 'at least three contact rows are needed to check row shading').toBeVisible();

  const bg = (row: Locator) => row.evaluate((el) => getComputedStyle(el).backgroundColor);
  const shade = [await bg(rows.nth(0)), await bg(rows.nth(1)), await bg(rows.nth(2))];
  if (shade[0] !== shade[1] && shade[0] === shade[2]) {
    // Alternating shading across adjacent contact rows.
    return;
  }

  // No alternating shading: hovering a contact row must change its background.
  await page.mouse.move(0, 0);
  const before = await bg(rows.nth(1));
  await rows.nth(1).hover();
  await expect
    .poll(() => bg(rows.nth(1)), {
      message: `contact rows have neither alternating shading (${shade.join(' | ')}) nor a hover highlight`,
    })
    .not.toBe(before);
});

// ---- AC-3 ------------------------------------------------------------------------------------

// Assumption: on a phone-sized screen (375 x 667) the contacts page either (a) shows each contact as a
// card or list entry that includes its name and email, or (b) keeps the table inside a horizontally
// scrollable container. In case (b) the table must really overflow its container (container scrollWidth
// greater than clientWidth), the container must scroll, and the contact row must stay in the table.
// The whole page must not overflow horizontally in either case.
test('AC-3: on a phone-sized screen the contacts become cards or the table scrolls inside its container', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const contact = await createContact(page, testInfo);

  await page.setViewportSize({ width: 375, height: 667 });
  await openContactsPage(page);

  const table = contactsTable(page);
  await expect(
    table.or(contactNameText(page, contact.name)),
    'the phone layout shows neither the contacts table nor the contact',
  ).toBeVisible();

  if (await table.isVisible()) {
    // Table layout: the table must sit in a horizontally scrollable container that overflows and scrolls.
    const scroll = await table.evaluate((t) => {
      let el: HTMLElement | null = t.parentElement;
      while (el && el !== document.body) {
        const overflowX = getComputedStyle(el).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') {
          const scrollable = el.scrollWidth > el.clientWidth;
          const before = el.scrollLeft;
          el.scrollLeft = el.scrollWidth;
          const moved = el.scrollLeft > before;
          return { found: true, scrollable, moved, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
        }
        el = el.parentElement;
      }
      return { found: false, scrollable: false, moved: false, scrollWidth: 0, clientWidth: 0 };
    });
    expect(
      scroll.found,
      'the phone table is neither a card/list layout nor inside a horizontally scrollable container',
    ).toBe(true);
    expect(
      scroll.scrollable,
      `the table container does not overflow (scrollWidth ${scroll.scrollWidth}, clientWidth ${scroll.clientWidth}), so horizontal scrolling is not exercised`,
    ).toBe(true);
    expect(scroll.moved, 'the table container did not scroll horizontally').toBe(true);
    await expect(
      contactRow(page, contact.name),
      `the contact "${contact.name}" is not in the phone table`,
    ).toBeVisible();
  } else {
    // Card or list layout: the contact's name and email must be shown.
    await expect(contactNameText(page, contact.name), 'the phone card layout does not show the contact name').toBeVisible();
    await expect(
      page.getByText(contact.email, { exact: true }).first(),
      'the phone card layout does not show the contact email',
    ).toBeVisible();
  }

  // Negative case: the whole page must not be wider than the phone screen.
  await expect
    .poll(
      () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: 'the page is wider than the phone screen, so the layout is broken' },
    )
    .toBeLessThanOrEqual(1);
});

// ---- AC-4 ------------------------------------------------------------------------------------

// Assumption: a search that matches no contact empties the table and shows a visible, non-empty message
// saying no contacts match. One contact is created first, so the search visibly removes a row.
// Deleting all contacts is not possible through the story's UI, so "no contacts at all" is not tested here.
test('AC-4: a search that matches no contacts shows a friendly empty-state message', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const contact = await createContact(page, testInfo);
  await openContactsPage(page);

  await expect(contactRow(page, contact.name), 'the new contact is not shown before searching').toBeVisible();

  const search = searchBox(page);
  await expect(search, 'no search or filter box is shown on the contacts page').toBeVisible();
  await search.fill(NO_MATCH);

  await expect(emptyStateMessage(page), 'no empty-state message is shown when no contacts match').toBeVisible();
  // Negative case: the table must not still show the contact or any contact row for a search that matches nothing.
  await expect(
    page.getByText(contact.name, { exact: true }),
    `the contact "${contact.name}" is still shown for a search that matches nothing`,
  ).toHaveCount(0);
  await expect(dataRows(page), 'contact rows are still shown for a search that matches nothing').toHaveCount(0);
});

// Assumption: clearing the search box restores the full list, so the created contact comes back and the
// empty-state message goes away.
test('AC-4: clearing the search brings the contacts back and hides the empty-state message', async ({ page }, testInfo) => {
  test.setTimeout(300_000);
  const contact = await createContact(page, testInfo);
  await openContactsPage(page);

  await expect(contactRow(page, contact.name), 'the new contact is not shown before searching').toBeVisible();

  const search = searchBox(page);
  await expect(search, 'no search or filter box is shown on the contacts page').toBeVisible();
  await search.fill(NO_MATCH);
  await expect(emptyStateMessage(page), 'no empty-state message is shown when no contacts match').toBeVisible();

  // Negative case: the empty state must not stick once the search is cleared.
  await search.fill('');
  await expect(emptyStateMessage(page), 'the empty-state message is still shown after the search was cleared').toBeHidden();
  await expect(
    contactRow(page, contact.name),
    `the contact "${contact.name}" did not come back after the search was cleared`,
  ).toBeVisible();
});
