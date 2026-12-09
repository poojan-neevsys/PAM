import { test, expect, type Page, type Locator } from '@playwright/test';

// Story: Re-design the contacts page.
//
// Data: the story names no seed data and no delete control. Each test that needs contacts creates its own
// uniquely named PAM contact through the same flow ST-007 uses (Grant Detail > Add Recipient Contact >
// New Contact > Continue > Continue > Save). Contacts are left in place. Tests never edit or delete data
// they did not create.
//
// Environment (the same fixtures ST-007 uses):
//   GRANT_NAMES    comma-separated grant names; the first is the grant the creation flow starts from
//   RECIPIENT_UEI  a valid recipient UEI for the Organization field

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the story names the "contacts page" but no path, so the page is reached from the home
// page through a link named "Contacts". No login is required.
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
}

function contactsTable(page: Page): Locator {
  return page.getByRole('table').or(page.getByRole('grid')).first();
}

// Data rows: rows that do not contain a column header.
function dataRows(page: Page): Locator {
  return page.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
}

// The data row that holds a given contact name in its Name cell.
function contactRow(page: Page, name: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name, exact: true }) }).first();
}

// The contact name as text, in a table cell or in a phone card.
function contactNameText(page: Page, name: string): Locator {
  return page.getByText(name, { exact: true }).first();
}

// Assumption: the sort/filter control is a search box labelled "Search" (the story says "filter" but
// names no field).
function searchBox(page: Page): Locator {
  return page
    .getByRole('searchbox', { name: 'Search', exact: false })
    .or(page.getByRole('textbox', { name: 'Search', exact: false }))
    .first();
}

// Assumption: the empty-state message names contacts, e.g. "No contacts" or "No matching contacts".
// Per the AC-4 assumption, any visible non-empty message explaining there are no (matching) contacts counts.
function emptyStateMessage(page: Page): Locator {
  return page.getByText(/no (matching )?contacts|no contacts|no results/i).first();
}

// ---- Data creation (same flow and assumptions as ST-007) -------------------------------------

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

// Unique data per test: fixed prefix, run tag, worker index and a counter.
// TEST_RUN_TAG is optional and only keeps names apart between separate runs.
let created = 0;
function uniqueContact(workerIndex: number): { name: string; email: string } {
  created += 1;
  const tag = (process.env.TEST_RUN_TAG ?? 'local').replace(/[^A-Za-z0-9]/g, '');
  return {
    name: `PAM REDESIGN ${tag} w${workerIndex} n${created}`,
    email: `pam.redesign.${tag}.w${workerIndex}.n${created}@example.test`,
  };
}

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail (as in ST-007).
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: the control that opens the new-contact form is a button or link named "New Contact"
// (or "Create New Contact"), as in ST-007.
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

// Creates one uniquely named PAM contact and returns it. Only the test's own contact is created.
// Assumption: after Save the app leaves the confirmation screen, so waiting for it to hide means the
// save has finished before the test navigates away.
async function createContact(page: Page, workerIndex: number): Promise<{ name: string; email: string }> {
  const grants = grantNames();
  const contact = uniqueContact(workerIndex);

  await page.goto('/');
  await page.getByRole('link', { name: grants[0], exact: true }).first().click();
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
  await expect(page.getByText(/confirm/i).first(), 'the contact was not saved; the confirmation screen is still shown').toBeHidden();
  return contact;
}

// ---- AC-1 ------------------------------------------------------------------------------------

// Assumption: Name, Email and Phone are the core columns of the real data model, so they are required here.
test('AC-1: contacts are shown in a table with Name, Email and Phone column headers', async ({ page }) => {
  test.setTimeout(120_000);
  // Data: one contact is created so the table is shown with rows.
  await createContact(page, test.info().workerIndex);
  await openContactsPage(page);

  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
  for (const column of ['Name', 'Email', 'Phone']) {
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
      `column header "${column}" is missing from the contacts table`,
    ).toBeVisible();
  }
});

// Assumption: the story gives Company, Status and Date Added as examples of columns. They are asserted
// here as real columns. If the data model differs, adjust this test.
test('AC-1: the table also has the Company, Status and Date Added column headers', async ({ page }) => {
  test.setTimeout(120_000);
  // Data: one contact is created so the table is shown with rows.
  await createContact(page, test.info().workerIndex);
  await openContactsPage(page);

  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
  for (const column of ['Company', 'Status', 'Date Added']) {
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
      `column header "${column}" is missing from the contacts table`,
    ).toBeVisible();
  }
});

// Negative case: headers alone, or an empty-state message, do not count. A created contact must be a
// visible data row under the headers.
test('AC-1: a created contact appears as a data row under the column headers', async ({ page }) => {
  test.setTimeout(120_000);
  const contact = await createContact(page, test.info().workerIndex);
  await openContactsPage(page);

  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
  await expect(dataRows(page).first(), 'the contacts table has no visible data row').toBeVisible();
  await expect(
    contactRow(page, contact.name),
    `the new contact "${contact.name}" is not a data row in the contacts table`,
  ).toBeVisible();
  await expect(emptyStateMessage(page), 'the empty-state message is shown although a contact exists').toBeHidden();
});

// ---- AC-2 ------------------------------------------------------------------------------------

// Assumption: the check compares the computed background colour of rows. Pass if adjacent rows differ
// (striping) or hovering a row changes its background (hover highlight). Two contacts are created so
// two data rows exist.
test('AC-2: rows have alternating shading or a hover highlight', async ({ page }) => {
  test.setTimeout(180_000);
  const workerIndex = test.info().workerIndex;
  await createContact(page, workerIndex);
  await createContact(page, workerIndex);
  await openContactsPage(page);

  const rows = dataRows(page);
  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
  await expect(rows.nth(1), 'at least two contact rows are needed to check row shading').toBeVisible();

  const bg = (row: Locator) => row.evaluate((el) => getComputedStyle(el).backgroundColor);

  const firstBg = await bg(rows.nth(0));
  const secondBg = await bg(rows.nth(1));
  if (firstBg !== secondBg) {
    // Alternating shading is present.
    return;
  }

  // No striping: the hover highlight must change the background of the hovered row.
  await rows.nth(1).hover();
  await expect
    .poll(() => bg(rows.nth(1)), {
      message: 'rows have neither alternating shading nor a hover highlight',
    })
    .not.toBe(secondBg);
});

// ---- AC-3 ------------------------------------------------------------------------------------

// Assumption: on a phone-sized screen (375 x 667) the table must be either (a) replaced by a card/list
// layout that still lists the contact, or (b) kept as a table inside a horizontally scrollable container.
// A table that only fits the screen, with no scrollable container, does not satisfy the criterion.
// The page itself must not overflow horizontally in either case.
test('AC-3: on a phone-sized screen the table becomes cards or scrolls horizontally inside its container', async ({ page }) => {
  test.setTimeout(120_000);
  // Data: one contact is created so the phone layout has something to show.
  const contact = await createContact(page, test.info().workerIndex);

  await page.setViewportSize({ width: 375, height: 667 });
  await openContactsPage(page);

  // The contact must be visible in either layout: as a table row or as a card/list entry.
  await expect(
    contactsTable(page).or(contactNameText(page, contact.name)).first(),
    'the phone layout shows neither the contacts table nor the contact',
  ).toBeVisible();

  const table = contactsTable(page);
  if (await table.isVisible()) {
    // Table layout: it must sit inside a horizontally scrollable container.
    const hasScrollContainer = await table.evaluate((t) => {
      let el: HTMLElement | null = t.parentElement;
      while (el && el !== document.body) {
        const overflowX = getComputedStyle(el).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') return true;
        el = el.parentElement;
      }
      return false;
    });
    expect(
      hasScrollContainer,
      'the phone table is neither a card/list layout nor inside a horizontally scrollable container',
    ).toBe(true);
  } else {
    // Card/list layout: the contact's name and email must be shown in it.
    await expect(contactNameText(page, contact.name), 'the phone card layout does not show the contact name').toBeVisible();
    await expect(
      page.getByText(contact.email, { exact: true }).first(),
      'the phone card layout does not show the contact email',
    ).toBeVisible();
  }

  // Negative case: the whole page must not be wider than the phone screen.
  await expect
    .poll(
      () =>
        page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      { message: 'the page is wider than the phone screen, so the layout is broken' },
    )
    .toBeLessThanOrEqual(1);
});

// ---- AC-4 ------------------------------------------------------------------------------------

// Assumption: the empty state is tested by searching with a fixed string that matches no contact.
// Data: one contact is created first, so the search visibly removes a row. Deleting all contacts is not
// possible through the story's UI, so "no contacts at all" is not tested here.
test('AC-4: a search that matches no contacts shows a friendly empty-state message', async ({ page }) => {
  test.setTimeout(120_000);
  const contact = await createContact(page, test.info().workerIndex);
  await openContactsPage(page);

  await expect(contactRow(page, contact.name), 'the new contact is not shown before searching').toBeVisible();

  const search = searchBox(page);
  await expect(search, 'no search or filter box is shown on the contacts page').toBeVisible();
  await search.fill('zz-no-such-contact-7f3a');

  const message = emptyStateMessage(page);
  await expect(message, 'no empty-state message is shown when no contacts match').toBeVisible();
  await expect(message).toHaveText(/\S/);
  // Negative case: the table must not still show contact rows for a search that matches nothing.
  await expect(dataRows(page), 'contact rows are still shown for a search that matches nothing').toHaveCount(0);
});

// Assumption: clearing the search box restores the full list, so the created contact is shown again.
test('AC-4: clearing the search brings back the contacts and hides the empty-state message', async ({ page }) => {
  test.setTimeout(120_000);
  // Data: one contact is created so there is a known row to bring back.
  const contact = await createContact(page, test.info().workerIndex);
  await openContactsPage(page);

  await expect(contactRow(page, contact.name), 'the new contact is not shown before searching').toBeVisible();

  const search = searchBox(page);
  await expect(search).toBeVisible();
  await search.fill('zz-no-such-contact-7f3a');
  await expect(emptyStateMessage(page)).toBeVisible();

  // Negative case: the empty state must not stick once the search is cleared.
  await search.fill('');
  await expect(emptyStateMessage(page), 'the empty-state message is still shown after the search was cleared').toBeHidden();
  await expect(
    contactRow(page, contact.name),
    `the contact "${contact.name}" did not come back after the search was cleared`,
  ).toBeVisible();
});
