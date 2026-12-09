import { test, expect, type Page, type Locator } from '@playwright/test';

// Story: Split Name into First Name and Last Name Columns, Sortable from the Table Header.
// This round-2 file supersedes contacts-name-columns-sort.e2e.ts (which stays as it was).
//
// Data: tests that need contacts create their own uniquely named PAM contacts through the
// Grant Detail > Add Recipient Contact > New Contact flow (the same flow ST-007 uses). Contacts are
// left in place. Tests never edit or delete data they did not create. The only data read and not
// created is the legacy combined-name contact named by LEGACY_COMBINED_NAME (AC-2 migration).
//
// Environment (the same fixtures the other contacts UI tests use):
//   GRANT_NAMES           comma-separated grant names; the first is the grant the creation flow starts from
//   RECIPIENT_UEI         a valid recipient UEI for the Organization field
//   TEST_RUN_TAG          required; a unique value for each run (for example a CI build id), so names and
//                         emails never repeat between runs
//   LEGACY_COMBINED_NAME  required only for the AC-2 migration test: the full name of a seeded contact that
//                         was stored as one combined name, for example "Maria de la Cruz"

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the contacts page is reached from the home page through a link named "Contacts".
// No login is required.
async function openContactsPage(page: Page) {
  await page.goto('/');
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  await expect(contactsTable(page), 'the contacts table is not shown on the contacts page').toBeVisible();
}

function contactsTable(page: Page): Locator {
  return page.getByRole('table').or(page.getByRole('grid')).first();
}

// The data row that holds a given text in one of its cells (a first name or a last name).
function rowWithCell(page: Page, text: string): Locator {
  return page.getByRole('row').filter({ has: page.getByRole('cell', { name: text, exact: true }) }).first();
}

// The column header whose name starts with the given label (a sorted header also shows an arrow).
function columnHeader(page: Page, label: string): Locator {
  return page.getByRole('columnheader', { name: new RegExp(`^${escapeRegex(label)}`) }).first();
}

// The element that receives the sort action: a button inside the header if there is one, else the header.
function sortControl(page: Page, label: string): Locator {
  return columnHeader(page, label).getByRole('button').or(columnHeader(page, label)).first();
}

// Assumption: the search box is labelled "Search" (the story says "search" but names no field).
function searchBox(page: Page): Locator {
  return page
    .getByRole('searchbox', { name: /search/i })
    .or(page.getByRole('textbox', { name: /search/i }))
    .first();
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---- Data creation (same flow as ST-007) ------------------------------------------------------

function requireEnv(name: string): string {
  const value = (process.env[name] ?? '').trim();
  if (!value) {
    throw new Error(`${name} must be set for the contacts page tests`);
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

// Unique data: the run tag (required, unique per run), the worker index and a per-process counter.
// Letters and digits only, so the names are valid in emails and in exact-text lookups.
let counter = 0;
function suffix(workerIndex: number): string {
  counter += 1;
  const tag = requireEnv('TEST_RUN_TAG').replace(/[^A-Za-z0-9]/g, '');
  if (!tag) {
    throw new Error('TEST_RUN_TAG must contain at least one letter or digit');
  }
  return `${tag}W${workerIndex}N${counter}`;
}

// Assumption: "Add Recipient Contact" is a button or link on Grant Detail (as in ST-007).
function addRecipientControl(page: Page): Locator {
  return page
    .getByRole('button', { name: 'Add Recipient Contact', exact: true })
    .or(page.getByRole('link', { name: 'Add Recipient Contact', exact: true }))
    .first();
}

// Assumption: the control that opens the new-contact form is named "New Contact" (or "Create New Contact").
function newContactControl(page: Page): Locator {
  return page
    .getByRole('button', { name: /^(create )?new contact$/i })
    .or(page.getByRole('link', { name: /^(create )?new contact$/i }))
    .first();
}

// Field by its label. A trailing "*" (required) is optional.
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

// Assumption: the new-contact form has separate "First Name" and "Last Name" fields, because the story
// says names are stored as separate fields. Either may be left blank so the dash rule can be tested.
// Assumption: the form still asks for Organization (recipient, by UEI) and Email, as in ST-007.
async function createContact(page: Page, names: { first: string | null; last: string | null }) {
  const grants = grantNames();
  // Email local part: letters and digits only (a name with a space would make an invalid email).
  const emailBase = `${names.first ?? ''}${names.last ?? ''}`.replace(/[^A-Za-z0-9]/g, '');

  await page.goto('/');
  await page.getByRole('link', { name: grants[0], exact: true }).first().click();
  await addRecipientControl(page).click();
  await newContactControl(page).click();
  await expect(field(page, 'First Name'), 'the new-contact form did not open').toBeVisible();
  if (names.first !== null) {
    await field(page, 'First Name').fill(names.first);
  }
  if (names.last !== null) {
    await field(page, 'Last Name').fill(names.last);
  }
  await field(page, 'Organization (recipient, by UEI)').fill(requireEnv('RECIPIENT_UEI'));
  await field(page, 'Email').fill(`${emailBase}@example.test`);
  await nextButton(page).click();

  // Step 3: the grant the flow started from is pre-selected.
  await expect(grantCheckbox(page, grants[0]), `grant "${grants[0]}" is not pre-selected in step 3`).toBeChecked();
  await nextButton(page).click();

  // Step 4: confirmation, then save. Waiting for it to hide means the save has finished.
  await expect(page.getByText(/confirm/i).first(), 'the confirmation screen (step 4) is not shown').toBeVisible();
  await saveButton(page).click();
  await expect(page.getByText(/confirm/i).first(), 'the contact was not saved; the confirmation screen is still shown').toBeHidden();
}

// ---- Reading the table and checking order -----------------------------------------------------

type Person = { first: string; last: string };
type Key = 'first' | 'last';
type Dir = 'asc' | 'desc';

// The dash (—) shown for a missing value counts as blank for sorting.
function cellValue(text: string | null): string {
  const value = (text ?? '').trim();
  return value === '—' ? '' : value;
}

// Position of a column among the header cells. The data cells line up with the header cells.
async function columnIndex(page: Page, label: string): Promise<number> {
  const texts = await page.getByRole('columnheader').allTextContents();
  const index = texts.findIndex((t) => t.trim().startsWith(label));
  expect(index, `the "${label}" column header is missing`).toBeGreaterThanOrEqual(0);
  return index;
}

// Reads the First Name and Last Name of every data row, in table order.
async function readRows(page: Page): Promise<Person[]> {
  const firstIdx = await columnIndex(page, 'First Name');
  const lastIdx = await columnIndex(page, 'Last Name');
  const rows = page.getByRole('row').filter({ has: page.getByRole('cell') });
  const count = await rows.count();
  const people: Person[] = [];
  for (let i = 0; i < count; i++) {
    const cells = rows.nth(i).getByRole('cell');
    people.push({
      first: cellValue(await cells.nth(firstIdx).textContent()),
      last: cellValue(await cells.nth(lastIdx).textContent()),
    });
  }
  return people;
}

// Assumption (AC-6): text is compared ignoring case (locale base sensitivity), so "apple" sorts before "Banana".
// Blank values go last in both directions. Ties on the primary column are broken by the other name in
// A→Z order, whatever the primary direction is.
const cmpText = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' });

function sortedCopy(people: Person[], key: Key, dir: Dir): Person[] {
  const other: Key = key === 'first' ? 'last' : 'first';
  const byOther = (x: Person, y: Person) => {
    const xb = x[other] === '';
    const yb = y[other] === '';
    if (xb !== yb) return xb ? 1 : -1;
    return xb ? 0 : cmpText(x[other], y[other]);
  };
  return [...people].sort((x, y) => {
    const xb = x[key] === '';
    const yb = y[key] === '';
    if (xb !== yb) return xb ? 1 : -1;
    if (!xb) {
      const c = cmpText(x[key], y[key]);
      if (c !== 0) return dir === 'asc' ? c : -c;
    }
    return byOther(x, y);
  });
}

// True when the full order (primary column, then tie-break by the other name) is as expected.
function fullOrdered(people: Person[], key: Key, dir: Dir): boolean {
  const pair = (p: Person) => [p.first, p.last];
  const expected = sortedCopy(people, key, dir).map(pair);
  return JSON.stringify(people.map(pair)) === JSON.stringify(expected);
}

async function expectFullOrder(page: Page, key: Key, dir: Dir) {
  const label = key === 'first' ? 'First Name' : 'Last Name';
  await expect
    .poll(async () => fullOrdered(await readRows(page), key, dir), {
      message: `the rows are not in the expected order for ${dir === 'asc' ? 'A→Z' : 'Z→A'} by ${label} (blank last, ties broken by the other name A→Z)`,
    })
    .toBe(true);
}

// Computed style of a header control, used to detect the hover style.
function looks(control: Locator): Promise<string> {
  return control.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.backgroundColor}|${s.color}|${s.textDecorationLine}`;
  });
}

// ---- AC-1 ------------------------------------------------------------------------------------

test('AC-1: the Name column is replaced by First Name and Last Name column headers', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Ana${s}`, last: `Lopez${s}` });
  await openContactsPage(page);

  await expect(columnHeader(page, 'First Name'), 'the "First Name" column header is missing').toBeVisible();
  await expect(columnHeader(page, 'Last Name'), 'the "Last Name" column header is missing').toBeVisible();
  // Negative case: the single Name column must be gone.
  await expect(
    page.getByRole('columnheader', { name: 'Name', exact: true }),
    'the single "Name" column is still shown',
  ).toHaveCount(0);
});

// Assumption: a missing value is shown as a dash (—) in its cell.
test('AC-1: a missing Last Name shows a dash in the Last Name cell', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  const first = `Solo${s}`;
  await createContact(page, { first, last: null });
  await openContactsPage(page);

  const row = rowWithCell(page, first);
  await expect(row, `the contact "${first}" is not in the table`).toBeVisible();
  const lastIdx = await columnIndex(page, 'Last Name');
  await expect(row.getByRole('cell').nth(lastIdx), 'the Last Name cell of a contact with no last name is not a dash').toHaveText('—');
  // Negative case: the cell with a value must not show a dash.
  const firstIdx = await columnIndex(page, 'First Name');
  await expect(row.getByRole('cell').nth(firstIdx), 'the First Name cell does not show the first name').toHaveText(first);
});

// Assumption: a contact with no first name is possible, as with no last name.
test('AC-1: a missing First Name shows a dash in the First Name cell', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  const last = `Nofirst${s}`;
  await createContact(page, { first: null, last });
  await openContactsPage(page);

  const row = rowWithCell(page, last);
  await expect(row, `the contact with last name "${last}" is not in the table`).toBeVisible();
  const firstIdx = await columnIndex(page, 'First Name');
  await expect(row.getByRole('cell').nth(firstIdx), 'the First Name cell of a contact with no first name is not a dash').toHaveText('—');
  const lastIdx = await columnIndex(page, 'Last Name');
  await expect(row.getByRole('cell').nth(lastIdx), 'the Last Name cell does not show the last name').toHaveText(last);
});

// ---- AC-2 ------------------------------------------------------------------------------------

// Assumption: the story does not say how a legacy combined name is seeded, so the environment names one
// (LEGACY_COMBINED_NAME). The test reads that contact; it does not change it. The first word of the
// combined name must end up in First Name and the remaining words in Last Name.
test('AC-2: an existing combined name is split, first word into First Name and the rest into Last Name', async ({ page }) => {
  test.setTimeout(180_000);
  const legacy = requireEnv('LEGACY_COMBINED_NAME');
  const words = legacy.split(/\s+/);
  expect(words.length, 'LEGACY_COMBINED_NAME must have at least two words').toBeGreaterThanOrEqual(2);
  const firstWord = words[0];
  const restOfName = words.slice(1).join(' ');

  await openContactsPage(page);

  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: firstWord, exact: true }) })
    .filter({ has: page.getByRole('cell', { name: restOfName, exact: true }) })
    .first();
  await expect(row, `the migrated contact "${legacy}" is not shown with "${firstWord}" in First Name and "${restOfName}" in Last Name`).toBeVisible();

  const firstIdx = await columnIndex(page, 'First Name');
  const lastIdx = await columnIndex(page, 'Last Name');
  await expect(row.getByRole('cell').nth(firstIdx), 'the First Name column does not hold the first word of the old combined name').toHaveText(firstWord);
  await expect(row.getByRole('cell').nth(lastIdx), 'the Last Name column does not hold the rest of the old combined name').toHaveText(restOfName);
  // Negative case: the whole combined name must not be shown in one cell.
  await expect(
    row.getByRole('cell', { name: legacy, exact: true }),
    'the old combined name is still shown in one cell',
  ).toHaveCount(0);
});

// Assumption: first and last names are separate fields on the new-contact form and in the table.
test('AC-2: first and last names are stored and shown as separate fields', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  const first = `Ana${s}`;
  const last = `Lopez Ruiz${s}`;
  await createContact(page, { first, last });
  await openContactsPage(page);

  const row = rowWithCell(page, first);
  await expect(row, `the contact "${first}" is not in the table`).toBeVisible();
  const firstIdx = await columnIndex(page, 'First Name');
  const lastIdx = await columnIndex(page, 'Last Name');
  await expect(row.getByRole('cell').nth(firstIdx), 'the First Name column does not show the first name').toHaveText(first);
  await expect(row.getByRole('cell').nth(lastIdx), 'the Last Name column does not show the whole last name').toHaveText(last);
  // Negative case: the combined name must not be shown as one value.
  await expect(
    row.getByRole('cell', { name: `${first} ${last}`, exact: true }),
    'the combined full name is shown in one cell',
  ).toHaveCount(0);
});

// ---- AC-3 ------------------------------------------------------------------------------------

test('AC-3: search matches the first name, the last name and the full name', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  const first = `Frida${s}`;
  const last = `Kahlo${s}`;
  await createContact(page, { first, last });
  await openContactsPage(page);

  await expect(rowWithCell(page, first), 'the new contact is not shown before searching').toBeVisible();
  const search = searchBox(page);
  await expect(search, 'no search box is shown on the contacts page').toBeVisible();

  await search.fill(first);
  await expect(rowWithCell(page, first), `searching by first name "${first}" does not show the contact`).toBeVisible();

  await search.fill(last);
  await expect(rowWithCell(page, first), `searching by last name "${last}" does not show the contact`).toBeVisible();

  await search.fill(`${first} ${last}`);
  await expect(rowWithCell(page, first), `searching by full name "${first} ${last}" does not show the contact`).toBeVisible();
});

// Negative case: a search for text that is in no name hides the contact.
test('AC-3: a search that matches no name hides the contact', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  const first = `Frida${s}`;
  await createContact(page, { first, last: `Kahlo${s}` });
  await openContactsPage(page);

  await expect(rowWithCell(page, first), 'the new contact is not shown before searching').toBeVisible();
  await searchBox(page).fill(`zz-no-such-name-${s}`);
  await expect(rowWithCell(page, first), 'the contact is still shown for a search that matches no name').toBeHidden();
});

// ---- AC-4 ------------------------------------------------------------------------------------

// Assumption: the first click on a header sorts A→Z and the second click sorts Z→A.
test('AC-4: clicking the First Name header sorts A→Z, then clicking it again sorts Z→A', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const a = `Adam${s}`;
  const z = `Zara${s}`;
  await createContact(page, { first: z, last: `Lee${s}` });
  await createContact(page, { first: a, last: `Ng${s}` });
  await openContactsPage(page);

  await expect(rowWithCell(page, a), 'the contact added first is not shown').toBeVisible();
  await expect(rowWithCell(page, z), 'the contact added second is not shown').toBeVisible();

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'asc');

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'desc');
});

// Assumption: same click behaviour as First Name, on the Last Name header.
test('AC-4: clicking the Last Name header sorts A→Z, then clicking it again sorts Z→A', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const a = `Kim${s}`;
  const z = `Yost${s}`;
  await createContact(page, { first: `Ivy${s}`, last: z });
  await createContact(page, { first: `Omar${s}`, last: a });
  await openContactsPage(page);

  await expect(rowWithCell(page, z), 'the contact with last name "Yost" is not shown').toBeVisible();
  await expect(rowWithCell(page, a), 'the contact with last name "Kim" is not shown').toBeVisible();

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'asc');

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'desc');
});

// Negative case: no separate sort control of any kind. Checks, on the contacts page:
//  - no combobox or listbox is named with sort or order wording;
//  - no option offers A→Z, Z→A, ascending or descending;
//  - every button named with sort or order wording sits inside a column header (the header itself is the control);
//  - no menu, menu button or menu item is named with sort or order wording.
test('AC-4: there is no separate sort control; sorting is done from the column headers', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Nia${s}`, last: `Park${s}` });
  await openContactsPage(page);

  await expect(columnHeader(page, 'First Name'), 'the "First Name" column header is missing').toBeVisible();

  const sortWording = /sort|order/i;
  await expect(
    page.getByRole('combobox', { name: sortWording }),
    'a separate sort dropdown (combobox) is shown',
  ).toHaveCount(0);
  await expect(
    page.getByRole('listbox', { name: sortWording }),
    'a separate sort list (listbox) is shown',
  ).toHaveCount(0);
  await expect(
    page.getByRole('option', { name: /^(A\s*[→-]\s*Z|Z\s*[→-]\s*A|ascending|descending)$/i }),
    'a sort option (A→Z, Z→A, ascending or descending) is offered outside the column headers',
  ).toHaveCount(0);
  await expect(
    page.getByRole('menu').or(page.getByRole('menubutton')).or(page.getByRole('menuitem'))
      .filter({ hasText: sortWording }),
    'a sort menu is shown',
  ).toHaveCount(0);

  const allSortButtons = await page.getByRole('button', { name: sortWording }).count();
  const headerSortButtons = await page.getByRole('columnheader').getByRole('button', { name: sortWording }).count();
  expect(
    allSortButtons,
    'a sort button is shown outside the column headers (every sort button must be a header control)',
  ).toBe(headerSortButtons);
});

// ---- AC-5 ------------------------------------------------------------------------------------

// Assumption: ▲ marks an ascending (A→Z) sort and ▼ marks a descending (Z→A) sort.
test('AC-5: the sorted column shows ▲ when A→Z and ▼ when Z→A, and the other column shows no arrow', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Bea${s}`, last: `Cole${s}` });
  await createContact(page, { first: `Ari${s}`, last: `Dunn${s}` });
  await openContactsPage(page);

  await sortControl(page, 'First Name').click();
  await expect(columnHeader(page, 'First Name'), 'the sorted First Name column does not show ▲ when A→Z').toHaveText(/▲/);
  await expect(columnHeader(page, 'Last Name'), 'the unsorted Last Name column shows an arrow').not.toHaveText(/[▲▼]/);

  await sortControl(page, 'First Name').click();
  await expect(columnHeader(page, 'First Name'), 'the sorted First Name column does not show ▼ when Z→A').toHaveText(/▼/);
  await expect(columnHeader(page, 'First Name'), 'the column still shows ▲ after the second click').not.toHaveText(/▲/);
});

// Assumption: the hover style is a change of background colour, text colour or text decoration on hover.
test('AC-5: sortable headers show a pointer cursor and a hover style', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Eli${s}`, last: `Frost${s}` });
  await openContactsPage(page);

  for (const label of ['First Name', 'Last Name']) {
    const control = sortControl(page, label);
    await expect(control, `the "${label}" header does not show a pointer cursor`).toHaveCSS('cursor', 'pointer');

    await page.mouse.move(0, 0);
    const before = await looks(control);
    await control.hover();
    await expect
      .poll(() => looks(control), { message: `the "${label}" header shows no hover style` })
      .not.toBe(before);
  }
});

// ---- AC-6 ------------------------------------------------------------------------------------

// Assumption (AC-6): ignoring case means "apple" sorts before "Banana" (a case-only sort would put "Banana" first).
test('AC-6: sorting ignores case', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const banana = `Banana${s}`;
  const apple = `apple${s}`;
  await createContact(page, { first: banana, last: `Fruit${s}` });
  await createContact(page, { first: apple, last: `Fruit${s}` });
  await openContactsPage(page);

  await expect(rowWithCell(page, banana), 'the "Banana" contact is not shown').toBeVisible();
  await expect(rowWithCell(page, apple), 'the "apple" contact is not shown').toBeVisible();

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'asc');

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'desc');
});

// Assumption (AC-6): blank Last Name values go last in both directions (sorting by Last Name).
test('AC-6: blank Last Name values are placed last in both sort directions', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const solo = `Solo${s}`;
  await createContact(page, { first: solo, last: null });
  await createContact(page, { first: `Mona${s}`, last: `Bell${s}` });
  await openContactsPage(page);

  await expect(rowWithCell(page, solo), 'the contact with no last name is not shown').toBeVisible();

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'asc');
  // Negative case: the blank Last Name must be the final row.
  expect((await readRows(page)).at(-1)?.last ?? 'missing', 'a blank Last Name is not placed last (A→Z)').toBe('');

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'desc');
  expect((await readRows(page)).at(-1)?.last ?? 'missing', 'a blank Last Name is not placed last (Z→A)').toBe('');
});

// Assumption (AC-6): blank First Name values go last in both directions (sorting by First Name).
test('AC-6: blank First Name values are placed last in both sort directions', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const noFirst = `Quinn${s}`;
  await createContact(page, { first: null, last: noFirst });
  await createContact(page, { first: `Pia${s}`, last: `Rowe${s}` });
  await openContactsPage(page);

  await expect(rowWithCell(page, noFirst), 'the contact with no first name is not shown').toBeVisible();

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'asc');
  // Negative case: the blank First Name must be the final row.
  expect((await readRows(page)).at(-1)?.first ?? 'missing', 'a blank First Name is not placed last (A→Z)').toBe('');

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'desc');
  expect((await readRows(page)).at(-1)?.first ?? 'missing', 'a blank First Name is not placed last (Z→A)').toBe('');
});

// Assumption (AC-6): two contacts with the same last name are tie-broken by First Name A→Z, in both directions.
test('AC-6: ties on Last Name are broken by First Name A→Z in both directions', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const tie = `Tie${s}`;
  await createContact(page, { first: `Yara${s}`, last: tie });
  await createContact(page, { first: `Ben${s}`, last: tie });
  await openContactsPage(page);

  await expect(rowWithCell(page, `Ben${s}`), 'the contact "Ben" is not shown').toBeVisible();
  await expect(rowWithCell(page, `Yara${s}`), 'the contact "Yara" is not shown').toBeVisible();

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'asc');

  await sortControl(page, 'Last Name').click();
  await expectFullOrder(page, 'last', 'desc');
});

// Assumption (AC-6): two contacts with the same first name are tie-broken by Last Name A→Z, in both directions.
test('AC-6: ties on First Name are broken by Last Name A→Z in both directions', async ({ page }) => {
  test.setTimeout(240_000);
  const s = suffix(test.info().workerIndex);
  const sharedFirst = `Sam${s}`;
  const lastZ = `Zeller${s}`;
  const lastA = `Abbott${s}`;
  await createContact(page, { first: sharedFirst, last: lastZ });
  await createContact(page, { first: sharedFirst, last: lastA });
  await openContactsPage(page);

  await expect(rowWithCell(page, lastZ), 'the contact with last name "Zeller" is not shown').toBeVisible();
  await expect(rowWithCell(page, lastA), 'the contact with last name "Abbott" is not shown').toBeVisible();

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'asc');

  await sortControl(page, 'First Name').click();
  await expectFullOrder(page, 'first', 'desc');
});

// ---- AC-7 ------------------------------------------------------------------------------------

// Assumption: Enter toggles the header like a click: first A→Z (ascending), then Z→A (descending).
test('AC-7: Enter on a focused First Name header sorts it and sets aria-sort', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Gus${s}`, last: `Hart${s}` });
  await openContactsPage(page);

  const header = columnHeader(page, 'First Name');
  const control = sortControl(page, 'First Name');
  await expect(header, 'the "First Name" column header is missing').toBeVisible();
  // Negative case: the header is not sorted before any key is pressed.
  await expect(header).not.toHaveAttribute('aria-sort', /^(ascending|descending)$/);

  await control.focus();
  await expect(control, 'the First Name header cannot receive keyboard focus').toBeFocused();

  await page.keyboard.press('Enter');
  await expect(header, 'Enter did not set aria-sort to ascending').toHaveAttribute('aria-sort', 'ascending');
  await expectFullOrder(page, 'first', 'asc');
  // The other header does not claim to be sorted.
  await expect(columnHeader(page, 'Last Name')).not.toHaveAttribute('aria-sort', /^(ascending|descending)$/);

  await expect(control).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(header, 'the second Enter did not set aria-sort to descending').toHaveAttribute('aria-sort', 'descending');
  await expectFullOrder(page, 'first', 'desc');
});

// Assumption: Space toggles the header like a click, the same as Enter.
test('AC-7: Space on a focused Last Name header sorts it and sets aria-sort', async ({ page }) => {
  test.setTimeout(180_000);
  const s = suffix(test.info().workerIndex);
  await createContact(page, { first: `Joy${s}`, last: `Ines${s}` });
  await openContactsPage(page);

  const header = columnHeader(page, 'Last Name');
  const control = sortControl(page, 'Last Name');
  await expect(header, 'the "Last Name" column header is missing').toBeVisible();
  // Negative case: the header is not sorted before any key is pressed.
  await expect(header).not.toHaveAttribute('aria-sort', /^(ascending|descending)$/);

  await control.focus();
  await expect(control, 'the Last Name header cannot receive keyboard focus').toBeFocused();

  await page.keyboard.press('Space');
  await expect(header, 'Space did not set aria-sort to ascending').toHaveAttribute('aria-sort', 'ascending');
  await expectFullOrder(page, 'last', 'asc');

  await expect(control).toBeFocused();
  await page.keyboard.press('Space');
  await expect(header, 'the second Space did not set aria-sort to descending').toHaveAttribute('aria-sort', 'descending');
  await expectFullOrder(page, 'last', 'desc');
});
