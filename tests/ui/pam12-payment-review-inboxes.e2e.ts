import { test, expect, type Page, type Locator } from '@playwright/test';

// P-12b (PAM-12): Payment Review Inboxes page, as a user sees it. Covers AC-1 to AC-4.
//
// Assumptions. The story gives no URL, no accessible names for the icons and no label for the
// owner email boxes, so these are the assumptions every test below relies on:
// - The page is reached from a link named "Payment Review Inboxes" on Home or in the navigation.
// - The title "Payment Review Inboxes" is a heading. The two dialogs are role "dialog" and are named
//   "Update Inbox Address" and "Add Inbox".
// - "Grant Program" in Add Inbox is a native select (role combobox). Its options read "CODE - NAME".
// - Each inbox is one row of the grid. Its first cell is "CODE - NAME" and its second cell lists the
//   owner emails, one per line. The edit icon is a button whose name contains "Edit".
// - Owner emails are text boxes in the Update Inbox Address dialog. "+ Add New Email" appends a new
//   box at the end. The red X is a button whose name starts with "Remove", and it removes the
//   first owner email listed (tested with the first email added).
// - The story names no delete for inboxes, so created inboxes stay in place. Each test creates an
//   inbox only for a grant program that has no inbox yet (taken from the Add Inbox list) and edits
//   only the inboxes it created. Tests never change an inbox they did not create.
// - Tests run serially, because each one takes the next grant program without an inbox.
// - AC-4: the story says the message must be "clear" and explain that the email domain is not
//   allowed. The test reads that as: a visible message containing "not allowed" and "domain".

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

test.describe.configure({ mode: 'serial' });

// Owner emails must be in PAM_ALLOWED_EMAIL_DOMAIN. Outside emails use a domain that is never allowed.
const OUTSIDE_DOMAIN = 'outside-domain.invalid';

function allowedDomain(): string {
  const domain = (process.env.PAM_ALLOWED_EMAIL_DOMAIN ?? '').trim();
  if (!domain) {
    throw new Error('PAM_ALLOWED_EMAIL_DOMAIN must be set to the allowed email domain for P-12b tests');
  }
  return domain;
}

// Unique data per test: fixed prefix, run tag, worker index and a counter.
let emailCounter = 0;
function newEmail(domain: string): string {
  emailCounter += 1;
  const tag = (process.env.TEST_RUN_TAG ?? 'local').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  return `pam.p12.${tag}.w${test.info().workerIndex}.n${emailCounter}@${domain}`;
}

// ---- Navigation and locators --------------------------------------------------------------

async function openInboxesPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Payment Review Inboxes', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Payment Review Inboxes', exact: true }),
    'the Payment Review Inboxes page did not open',
  ).toBeVisible();
}

function addRoutingButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Add Grant Program Routing', exact: true });
}

// Grid rows that hold data (the header row has columnheaders, not cells).
function dataRows(page: Page): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('cell') });
}

function inboxRow(page: Page, program: string): Locator {
  return dataRows(page).filter({ hasText: program }).first();
}

function saveIn(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Save', exact: true });
}

function cancelIn(dialog: Locator): Locator {
  return dialog.getByRole('button', { name: 'Cancel', exact: true });
}

function grantProgramSelect(dialog: Locator): Locator {
  return dialog.getByRole('combobox', { name: /^Grant Program\s*\*?$/ });
}

// ---- Flows ---------------------------------------------------------------------------------

async function openAddInbox(page: Page): Promise<Locator> {
  await addRoutingButton(page).click();
  const dialog = page.getByRole('dialog', { name: 'Add Inbox', exact: true });
  await expect(dialog, 'the Add Inbox dialog did not open').toBeVisible();
  return dialog;
}

// Creates an inbox for the first grant program in the Add Inbox list that has no inbox yet.
// Returns the program as "CODE - NAME".
async function createInbox(page: Page): Promise<string> {
  const dialog = await openAddInbox(page);
  const select = grantProgramSelect(dialog);
  await expect(select, 'the Grant Program dropdown is not shown in Add Inbox').toBeVisible();
  const option = select.getByRole('option', { name: /^.+ - .+$/ }).first();
  await expect(option, 'Add Inbox lists no grant program without an inbox').toBeAttached();
  const program = ((await option.textContent()) ?? '').trim();
  expect(program).not.toBe('');
  await select.selectOption({ label: program });
  await saveIn(dialog).click();
  await expect(dialog, 'the Add Inbox dialog did not close after Save').toBeHidden();
  await expect(inboxRow(page, program), `the grid does not show the new inbox for "${program}"`).toBeVisible();
  return program;
}

async function openEdit(page: Page, program: string): Promise<Locator> {
  await inboxRow(page, program).getByRole('button', { name: /edit/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Update Inbox Address', exact: true });
  await expect(dialog, 'the Update Inbox Address dialog did not open').toBeVisible();
  await expect(
    dialog.getByText(program, { exact: true }).first(),
    `Update Inbox Address does not show the program "${program}"`,
  ).toBeVisible();
  return dialog;
}

async function addOwnerEmail(dialog: Locator, email: string) {
  const boxes = dialog.getByRole('textbox');
  const before = await boxes.count();
  await dialog.getByRole('button', { name: '+ Add New Email', exact: true }).click();
  await expect(boxes, 'the "+ Add New Email" click did not add an email box').toHaveCount(before + 1);
  await boxes.last().fill(email);
}

// Owner emails of an inbox, one entry per line of the owner cell.
async function ownerLines(page: Page, program: string): Promise<string[]> {
  const cell = inboxRow(page, program).getByRole('cell').nth(1);
  const text = await cell.innerText();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

// ---- AC-1 ----------------------------------------------------------------------------------

test('AC-1: the grid has a Grant Program column, and every row shows "CODE - NAME" and an edit icon', async ({ page }) => {
  await openInboxesPage(page);
  // Create one inbox so the grid has a row to check, even on an empty environment.
  const program = await createInbox(page);

  await expect(
    page.getByRole('columnheader', { name: 'Grant Program', exact: true }),
    'the grid has no "Grant Program" column',
  ).toBeVisible();
  await expect(inboxRow(page, program)).toBeVisible();

  const rows = dataRows(page);
  const count = await rows.count();
  expect(count, 'the grid has no inbox rows').toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    await expect(row.getByRole('cell').first(), `row ${i + 1} does not show "CODE - NAME"`).toHaveText(/^.+ - .+$/);
    await expect(row.getByRole('button', { name: /edit/i }), `row ${i + 1} has no edit icon`).toBeVisible();
  }
});

// Assumption: owner emails in one row are shown in the owner cell, one email per line. The test
// checks each email as its own whole line of the cell's text, so two emails on one line would fail.
test('AC-1: an inbox with two owner emails shows each email on its own line in the row', async ({ page }) => {
  const domain = allowedDomain();
  await openInboxesPage(page);
  const program = await createInbox(page);
  const first = newEmail(domain);
  const second = newEmail(domain);

  const dialog = await openEdit(page, program);
  await addOwnerEmail(dialog, first);
  await addOwnerEmail(dialog, second);
  await saveIn(dialog).click();
  await expect(dialog, 'the Update Inbox Address dialog did not close after Save').toBeHidden();

  const lines = await ownerLines(page, program);
  expect(lines, `owner email "${first}" is not on its own line`).toContain(first);
  expect(lines, `owner email "${second}" is not on its own line`).toContain(second);
  expect(lines.length, 'the owner cell does not have one line per owner email').toBeGreaterThanOrEqual(2);
});

// ---- AC-2 ----------------------------------------------------------------------------------

test('AC-2: adds two owner emails, saves them, and the grid shows each email on its own line', async ({ page }) => {
  const domain = allowedDomain();
  await openInboxesPage(page);
  const program = await createInbox(page);
  const first = newEmail(domain);
  const second = newEmail(domain);

  const dialog = await openEdit(page, program);
  await addOwnerEmail(dialog, first);
  await addOwnerEmail(dialog, second);
  await saveIn(dialog).click();
  await expect(dialog, 'the Update Inbox Address dialog did not close after Save').toBeHidden();

  await expect(inboxRow(page, program), `the grid does not show "${first}"`).toContainText(first);
  await expect(inboxRow(page, program), `the grid does not show "${second}"`).toContainText(second);
  // Allowed-domain emails must be saved without a refusal message.
  await expect(page.getByText(/not allowed/i), 'an allowed-domain email was refused').toHaveCount(0);

  const lines = await ownerLines(page, program);
  expect(lines, 'owner emails are not one per line').toContain(first);
  expect(lines, 'owner emails are not one per line').toContain(second);
});

test('AC-2: removing an owner email with its red X and saving removes it from the grid and keeps the other', async ({ page }) => {
  // Assumption: the first remove button removes the first owner email listed, which is the first one added.
  const domain = allowedDomain();
  await openInboxesPage(page);
  const program = await createInbox(page);
  const removed = newEmail(domain);
  const kept = newEmail(domain);

  let dialog = await openEdit(page, program);
  await addOwnerEmail(dialog, removed);
  await addOwnerEmail(dialog, kept);
  await saveIn(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(inboxRow(page, program)).toContainText(removed);

  dialog = await openEdit(page, program);
  await dialog.getByRole('button', { name: /^remove/i }).first().click();
  await expect(dialog.getByDisplayValue(removed), 'the removed email is still in the dialog').toHaveCount(0);
  await expect(dialog.getByDisplayValue(kept), 'the email that should stay was removed').toBeVisible();
  await saveIn(dialog).click();
  await expect(dialog).toBeHidden();

  await expect(inboxRow(page, program), `the grid still shows "${removed}"`).not.toContainText(removed);
  await expect(inboxRow(page, program), `the grid lost "${kept}"`).toContainText(kept);
});

// ---- AC-3 ----------------------------------------------------------------------------------

test('AC-3: Add Inbox lists only grant programs without an inbox (a program with an inbox is not listed)', async ({ page }) => {
  await openInboxesPage(page);
  const program = await createInbox(page);

  // The program that now has an inbox must not be offered again.
  const dialog = await openAddInbox(page);
  const select = grantProgramSelect(dialog);
  await expect(select, 'the Grant Program dropdown is not shown in Add Inbox').toBeVisible();
  await expect(
    select.getByRole('option', { name: program, exact: true }),
    `Add Inbox still lists "${program}", which already has an inbox`,
  ).toHaveCount(0);
  // Positive control: programs without an inbox are still listed.
  await expect(select.getByRole('option', { name: /^.+ - .+$/ }), 'Add Inbox lists no grant program').not.toHaveCount(0);
  await cancelIn(dialog).click();
  await expect(dialog).toBeHidden();
});

test('AC-3: a program that already has an inbox in the grid is not listed in Add Inbox', async ({ page }) => {
  // Negative case, using an inbox that already exists. Nothing is created or changed.
  await openInboxesPage(page);
  const firstRow = dataRows(page).first();
  await expect(firstRow, 'the grid has no inbox to check').toBeVisible();
  const existing = ((await firstRow.getByRole('cell').first().textContent()) ?? '').trim();
  expect(existing).not.toBe('');

  const dialog = await openAddInbox(page);
  const select = grantProgramSelect(dialog);
  await expect(select, 'the Grant Program dropdown is not shown in Add Inbox').toBeVisible();
  await expect(
    select.getByRole('option', { name: existing, exact: true }),
    `Add Inbox lists "${existing}", which already has an inbox`,
  ).toHaveCount(0);
  await cancelIn(dialog).click();
  await expect(dialog).toBeHidden();
});

test('AC-3: Save creates the inbox and the new inbox appears in the grid', async ({ page }) => {
  // Assumption: a new inbox with no owner emails is shown in the grid as a row with its program name.
  await openInboxesPage(page);
  const before = await dataRows(page).count();

  const program = await createInbox(page);

  await expect(inboxRow(page, program), `the new inbox for "${program}" is not in the grid`).toBeVisible();
  await expect(dataRows(page), 'Save did not add exactly one inbox row').toHaveCount(before + 1);
});

// ---- AC-4 ----------------------------------------------------------------------------------

test('AC-4: an owner email outside the allowed domains is refused with a clear message and is not saved', async ({ page }) => {
  // Negative case. Assumption: the refusal is a visible message containing "not allowed" and "domain",
  // shown while the Update Inbox Address dialog stays open so the user can fix the email.
  await openInboxesPage(page);
  const program = await createInbox(page);
  const outside = newEmail(OUTSIDE_DOMAIN);

  const dialog = await openEdit(page, program);
  await addOwnerEmail(dialog, outside);
  await saveIn(dialog).click();

  const message = page.getByText(/not allowed/i).first();
  await expect(message, 'no refusal message is shown for an email outside the allowed domains').toBeVisible();
  await expect(message, 'the refusal message does not explain the email domain').toContainText(/domain/i);
  await expect(dialog, 'the dialog closed, so the refused email may have been saved').toBeVisible();

  await cancelIn(dialog).click();
  await expect(dialog).toBeHidden();
  await expect(inboxRow(page, program), 'the refused email appears in the grid').not.toContainText(outside);
});
