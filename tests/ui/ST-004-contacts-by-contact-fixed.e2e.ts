import { test, expect, type Page, type Locator } from '@playwright/test';

// ST-004: View contacts By Contact with statistics (postman-pam-04).
// Corrected AC-2 and AC-3 tests. They replace the weak tests in
// ST-004-contacts-by-contact.e2e.ts. Read-only: no data is created or deleted.
//
// Assumption (fixture): the story gives no UI or API path to create contacts, and
// decision D-011 turns contact edits off in production. The test environment must
// therefore already contain one active contact and one inactive contact. Their exact
// names are read from ST004_ACTIVE_CONTACT and ST004_INACTIVE_CONTACT. If either is
// missing, the test fails with a message instead of passing on an unknown grid.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Source values the story names as examples. Used for the negative donut check.
const NAMED_SOURCES = [
  'GMM User Primary Assignment',
  'PAM',
  'PMS',
  'RXP',
  'MGM Eligible Organizations',
  'manual entries',
];

function requireFixture(): { active: string; inactive: string } {
  const active = process.env.ST004_ACTIVE_CONTACT ?? '';
  const inactive = process.env.ST004_INACTIVE_CONTACT ?? '';
  if (!active || !inactive) {
    throw new Error(
      'ST004_ACTIVE_CONTACT and ST004_INACTIVE_CONTACT must name a seeded active and a seeded inactive contact',
    );
  }
  return { active, inactive };
}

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

// Assumption: the Source System Breakdown donut sits in a section, aside or region
// that contains its heading text. That container is the right-rail panel.
function breakdownPanel(page: Page): Locator {
  return page
    .getByText('Source System Breakdown', { exact: true })
    .locator('xpath=ancestor::*[self::section or self::aside or @role="region" or @role="complementary"][1]');
}

// Reads the distinct values of the grid's Source column for the rows shown now.
// Assumption: the grid has one page for the fixture data and the Source header
// sits at the same cell index as the data cells.
async function gridSourceValues(page: Page): Promise<string[]> {
  const headerNames = (await page.getByRole('columnheader').allTextContents()).map((h) => h.trim());
  const index = headerNames.indexOf('Source');
  expect(index, 'the By Contact grid has no Source column').toBeGreaterThanOrEqual(0);

  const rows = dataRows(page);
  const count = await rows.count();
  expect(count, 'the By Contact grid has no contact rows').toBeGreaterThan(0);

  const values = new Set<string>();
  for (let i = 0; i < count; i++) {
    const cell = rows
      .nth(i)
      .getByRole('cell')
      .or(rows.nth(i).getByRole('gridcell'))
      .nth(index);
    const value = (await cell.textContent())?.trim();
    if (value) values.add(value);
  }
  return [...values];
}

test('AC-2: Active lists the active fixture contact and hides the inactive one', async ({ page }) => {
  const { active, inactive } = requireFixture();
  await openByContactView(page);

  // Start from All so the inactive contact is visibly listed. Switching to Active then
  // waits until that row disappears, so the check cannot pass on a stale grid.
  await allToggle(page).check();
  await expect(contactCell(page, inactive), 'the inactive contact should be listed under All contacts').toBeVisible();

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(contactCell(page, active), 'the active contact should be listed under Active').toBeVisible();
  await expect(
    contactCell(page, inactive),
    'the inactive contact must not be listed under Active',
  ).toHaveCount(0);
});

test('AC-2: All contacts lists both the active and the inactive fixture contact', async ({ page }) => {
  const { active, inactive } = requireFixture();
  await openByContactView(page);

  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();
  await expect(contactCell(page, active), 'the active contact should be listed under All contacts').toBeVisible();
  await expect(contactCell(page, inactive), 'the inactive contact should be listed under All contacts').toBeVisible();
});

test('AC-2: switching back to Active removes the inactive contact and deselects All contacts', async ({ page }) => {
  // Negative case: the toggle is exclusive and Active must hide inactive contacts.
  const { active, inactive } = requireFixture();
  await openByContactView(page);

  await allToggle(page).check();
  await expect(contactCell(page, inactive)).toBeVisible();

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(allToggle(page)).not.toBeChecked();
  await expect(contactCell(page, active)).toBeVisible();
  await expect(contactCell(page, inactive)).toHaveCount(0);
});

// Assumption: the donut covers the contacts listed in the grid. The check runs with
// All contacts selected, so every Source value in the fixture is included.
test('AC-3: the Source System Breakdown donut shows every Source value in the grid rows', async ({ page }) => {
  const { active, inactive } = requireFixture();
  await openByContactView(page);

  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();
  // Wait for the fixture rows so the Source values are read from the full list.
  await expect(contactCell(page, active)).toBeVisible();
  await expect(contactCell(page, inactive)).toBeVisible();

  const sourceValues = await gridSourceValues(page);
  expect(sourceValues.length, 'the grid should show at least one Source value').toBeGreaterThan(0);

  const panel = breakdownPanel(page);
  await expect(
    panel.getByText('Source System Breakdown', { exact: true }),
    'the Source System Breakdown heading is missing from the right rail',
  ).toBeVisible();

  // Each Source value from the grid must appear as a donut category.
  for (const value of sourceValues) {
    await expect(
      panel.getByText(value, { exact: false }).first(),
      `the donut does not show the grid Source value "${value}"`,
    ).toBeVisible();
  }

  // Negative case: a named source that no grid row has must not appear in the donut.
  const panelText = (await panel.textContent()) ?? '';
  for (const candidate of NAMED_SOURCES) {
    if (!sourceValues.includes(candidate)) {
      expect(
        panelText.includes(candidate),
        `the donut shows "${candidate}", but no contact row has that Source value`,
      ).toBe(false);
    }
  }
});
