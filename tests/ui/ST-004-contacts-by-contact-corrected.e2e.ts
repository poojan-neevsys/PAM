import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-004: View contacts By Contact with statistics (postman-pam-04).
// Corrected AC-2 and AC-3 tests. They supersede the weak AC-2 and AC-3 tests in
// ST-004-contacts-by-contact.e2e.ts and ST-004-contacts-by-contact-fixed.e2e.ts.
// Those files are left unchanged, so their weak tests still run until they are removed.
// Read-only: no data is created or deleted. Decision D-011 turns contact edits off in production.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption (fixture): the story names no way to create contacts and no contact names.
// The environment must provide one active and one inactive seeded contact, named by
// ST004_ACTIVE_CONTACT and ST004_INACTIVE_CONTACT. Without them the fixture tests skip.
const FIXTURE_MESSAGE =
  'ST004_ACTIVE_CONTACT and ST004_INACTIVE_CONTACT are not set; the AC-2 fixture tests need a seeded active and a seeded inactive contact';
const FIXTURE = (() => {
  const active = process.env.ST004_ACTIVE_CONTACT ?? '';
  const inactive = process.env.ST004_INACTIVE_CONTACT ?? '';
  return active && inactive ? { active, inactive } : null;
})();

async function openByContactView(page: Page) {
  await page.goto('/');
  // Assumption: the Contacts page is reached from a link named "Contacts".
  await page.getByRole('link', { name: 'Contacts', exact: true }).click();
  // Assumption: the "By Contact" view is a tab, button or link with that name.
  await page
    .getByRole('tab', { name: 'By Contact', exact: true })
    .or(page.getByRole('button', { name: 'By Contact', exact: true }))
    .or(page.getByRole('link', { name: 'By Contact', exact: true }))
    .click();
  await expect(page.getByRole('grid').or(page.getByRole('table')).first()).toBeVisible();
}

// Assumption: the Active / All contacts toggle is exposed as two radio buttons.
function activeToggle(page: Page): Locator {
  return page.getByRole('radio', { name: 'Active', exact: true });
}
function allToggle(page: Page): Locator {
  return page.getByRole('radio', { name: 'All contacts', exact: true });
}

// Data rows: rows that do not contain a column header.
function dataRows(page: Page): Locator {
  return page.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
}

// A contact's name cell in the grid.
function contactCell(page: Page, name: string): Locator {
  return page
    .getByRole('cell', { name, exact: true })
    .or(page.getByRole('gridcell', { name, exact: true }));
}

type GridRecord = Record<string, string>;

// Reads every data row as a record keyed by the column header text.
// Assumption: the grid has one page of rows for the test data, and each row has one
// cell per column header, with no extra selection column.
async function gridRecords(page: Page): Promise<GridRecord[]> {
  const headers = (await page.getByRole('columnheader').allTextContents()).map((h) => h.trim());
  const rows = dataRows(page);
  await expect(rows.first(), 'the By Contact grid has no contact rows').toBeVisible();
  const count = await rows.count();
  const records: GridRecord[] = [];
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    const cells = (
      await row.getByRole('cell').or(row.getByRole('gridcell')).allTextContents()
    ).map((c) => c.trim());
    expect(
      cells.length,
      `grid row ${i + 1} has ${cells.length} cells but the grid has ${headers.length} columns`,
    ).toBe(headers.length);
    const record: GridRecord = {};
    headers.forEach((header, index) => {
      record[header] = cells[index];
    });
    records.push(record);
  }
  return records;
}

// Assumption: Contact Stats shows each value as text after its label, for example
// "Total Grantor Contacts 12". Returns null when the label has no numeric value.
async function statValue(page: Page, label: string): Promise<number | null> {
  const text = await page.locator('body').innerText();
  const match = text.match(new RegExp(`${label}[\\s:]*(-?\\d[\\d,]*(?:\\.\\d+)?)`));
  return match ? Number(match[1].replace(/,/g, '')) : null;
}

// Waits until the label shows a numeric value, then returns it.
async function waitForStat(page: Page, label: string): Promise<number> {
  await expect
    .poll(() => statValue(page, label), {
      message: `"${label}" should show a numeric value in Contact Stats`,
    })
    .not.toBeNull();
  return (await statValue(page, label)) as number;
}

// Assumption: the donut is the first svg or canvas after the "Source System Breakdown"
// heading in the right rail.
function donutChart(page: Page): Locator {
  return page
    .getByText('Source System Breakdown', { exact: true })
    .first()
    .locator('xpath=following::*[self::svg or self::canvas][1]');
}

// AC-2 with fixture contacts. Each test skips when the fixture variables are not set.

test('AC-2: Active lists the active fixture contact and hides the inactive one', async ({ page }) => {
  test.skip(!FIXTURE, FIXTURE_MESSAGE);
  const fixture = FIXTURE!;
  await openByContactView(page);

  // Start from All so the inactive contact is visible first. The check on Active then
  // waits until that row disappears, so it cannot pass on a stale grid.
  await allToggle(page).check();
  await expect(contactCell(page, fixture.inactive), 'the inactive contact should be listed under All contacts').toBeVisible();

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(
    contactCell(page, fixture.inactive),
    'the inactive contact must not be listed under Active',
  ).toHaveCount(0);
  await expect(contactCell(page, fixture.active), 'the active contact should be listed under Active').toBeVisible();
});

test('AC-2: All contacts lists both the active and the inactive fixture contact', async ({ page }) => {
  test.skip(!FIXTURE, FIXTURE_MESSAGE);
  const fixture = FIXTURE!;
  await openByContactView(page);

  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();
  await expect(contactCell(page, fixture.active), 'the active contact should be listed under All contacts').toBeVisible();
  await expect(contactCell(page, fixture.inactive), 'the inactive contact should be listed under All contacts').toBeVisible();
});

test('AC-2: switching from Active back to All brings the inactive fixture contact back', async ({ page }) => {
  // Negative case: Active must not be a stale copy of All. Returning to All must restore the inactive row.
  test.skip(!FIXTURE, FIXTURE_MESSAGE);
  const fixture = FIXTURE!;
  await openByContactView(page);

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(contactCell(page, fixture.inactive)).toHaveCount(0);

  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();
  await expect(activeToggle(page)).not.toBeChecked();
  await expect(contactCell(page, fixture.inactive), 'the inactive contact should return under All contacts').toBeVisible();
});

// AC-3: right rail statistics and donut.

test('AC-3: Contact Stats values are numeric and the grantor and recipient totals match the grid', async ({ page }) => {
  // Assumption: Contact Stats counts the same contacts the grid lists under All contacts.
  // Assumption: the Contact Type cell reads "Grantor" or "Recipient".
  await openByContactView(page);
  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();

  const records = await gridRecords(page);
  // Negative guard: an empty grid would make every count zero and pass trivially.
  expect(records.length, 'the grid must list contacts to compare with Contact Stats').toBeGreaterThan(0);
  expect('Contact Type' in records[0], 'the By Contact grid has no Contact Type column').toBe(true);
  const gridGrantors = records.filter((r) => /^grantor/i.test(r['Contact Type'])).length;
  const gridRecipients = records.filter((r) => /^recipient/i.test(r['Contact Type'])).length;

  await expect(page.getByText('Contact Stats', { exact: true })).toBeVisible();
  const totalGrantors = await waitForStat(page, 'Total Grantor Contacts');
  const totalRecipients = await waitForStat(page, 'Total Recipient Contacts');
  const averagePerRecipient = await waitForStat(page, 'Average Contacts per Recipient');

  expect(totalGrantors, 'Total Grantor Contacts should equal the grantor rows in the grid').toBe(gridGrantors);
  expect(totalRecipients, 'Total Recipient Contacts should equal the recipient rows in the grid').toBe(gridRecipients);
  expect(Number.isFinite(averagePerRecipient), 'Average Contacts per Recipient should be a finite number').toBe(true);
  expect(averagePerRecipient, 'Average Contacts per Recipient should not be negative').toBeGreaterThanOrEqual(0);
});

test('AC-3: the Source System Breakdown donut is rendered and its categories are the grid Source values', async ({ page }) => {
  // Assumption: the donut draws its category labels as SVG text, so they can be read from the chart.
  // Assumption: the grid shows all contacts on one page under All contacts.
  await openByContactView(page);
  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();

  const records = await gridRecords(page);
  expect('Source' in records[0], 'the By Contact grid has no Source column').toBe(true);
  const gridSources = [...new Set(records.map((r) => r['Source']).filter((v) => v !== ''))].sort();
  expect(gridSources.length, 'the grid should have at least one Source value').toBeGreaterThan(0);

  await expect(page.getByText('Source System Breakdown', { exact: true }).first()).toBeVisible();
  const chart = donutChart(page);
  await expect(chart, 'the Source System Breakdown donut is not rendered').toBeVisible();

  // Category labels are chart text that is not a bare number or percentage.
  const labels = (await chart.locator('text').allTextContents())
    .map((t) => t.trim())
    .filter((t) => t !== '' && !/^[\d.,%\s-]+$/.test(t));
  const donutCategories = [...new Set(labels)].sort();

  expect(donutCategories, 'the donut categories should match the Source values in the grid').toEqual(gridSources);
});
