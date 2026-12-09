import { test, expect, type Page } from '@playwright/test';

// ST-004: View contacts By Contact with statistics (postman-pam-04).
// Read-only UI tests. Contact edits are off in production (decision D-011),
// so these tests create no data and delete nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the story names the "Contacts page" but no path, so the page is reached
// from the home page through a link named "Contacts". No login is required.
async function openByContactView(page: Page) {
  await page.goto('/');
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
function activeToggle(page: Page) {
  return page.getByRole('radio', { name: 'Active', exact: true });
}
function allToggle(page: Page) {
  return page.getByRole('radio', { name: 'All contacts', exact: true });
}

// Data rows: rows that do not contain a column header.
function dataRows(page: Page) {
  return page.getByRole('row').filter({ hasNot: page.getByRole('columnheader') });
}

const GRID_COLUMNS = [
  'Name',
  'Phone',
  'Email',
  'Job Title',
  'Contact Type',
  'Organization',
  'Source',
];

const FILTERS = [
  'Portfolio',
  'Region',
  'Grant Program',
  'Program Office',
  'Contact Type',
  'Recipient',
  'Organization',
  'Source',
];

test('AC-1: shows the Name, Phone, Email, Job Title, Contact Type, Organization and Source columns', async ({ page }) => {
  await openByContactView(page);
  for (const column of GRID_COLUMNS) {
    await expect(
      page.getByRole('columnheader', { name: column, exact: true }),
      `column "${column}" is missing from the By Contact grid`,
    ).toBeVisible();
  }
});

test('AC-1: shows the Portfolio, Region, Grant Program, Program Office, Contact Type, Recipient, Organization and Source filters', async ({ page }) => {
  await openByContactView(page);
  for (const filter of FILTERS) {
    await expect(
      page.getByLabel(filter, { exact: true }),
      `filter "${filter}" is missing from the By Contact view`,
    ).toBeVisible();
  }
});

test('AC-2: switching to All contacts shows at least as many contacts as Active', async ({ page }) => {
  await openByContactView(page);

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(dataRows(page).first()).toBeVisible();
  const activeCount = await dataRows(page).count();

  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();
  await expect(dataRows(page).first()).toBeVisible();

  // All contacts is a superset of active contacts. Poll until the grid has refreshed.
  await expect
    .poll(() => dataRows(page).count(), {
      message: 'All contacts should list at least the active contacts',
    })
    .toBeGreaterThanOrEqual(activeCount);
});

test('AC-2: switching back to Active deselects All contacts', async ({ page }) => {
  // Negative case: the toggle must be exclusive, so Active and All cannot both be selected.
  await openByContactView(page);
  await allToggle(page).check();
  await expect(allToggle(page)).toBeChecked();

  await activeToggle(page).check();
  await expect(activeToggle(page)).toBeChecked();
  await expect(allToggle(page)).not.toBeChecked();
});

test('AC-3: Contact Stats shows Total Grantor Contacts, Total Recipient Contacts and Average Contacts per Recipient', async ({ page }) => {
  await openByContactView(page);
  await expect(page.getByText('Contact Stats', { exact: true })).toBeVisible();
  await expect(page.getByText('Total Grantor Contacts', { exact: true })).toBeVisible();
  await expect(page.getByText('Total Recipient Contacts', { exact: true })).toBeVisible();
  await expect(page.getByText('Average Contacts per Recipient', { exact: true })).toBeVisible();
});

test('AC-3: the right rail shows a Source System Breakdown donut with values from the Source column', async ({ page }) => {
  // Assumption: the story gives example source values ("for example"), so the test
  // asserts the heading and at least one of the named source values. It does not
  // verify the donut values against the Source column's data.
  await openByContactView(page);
  await expect(page.getByText('Source System Breakdown', { exact: true })).toBeVisible();

  const rail = page
    .getByRole('complementary')
    .or(page.getByRole('region', { name: 'Source System Breakdown' }));
  // Negative case: a donut with none of the named source values must fail.
  await expect(
    rail.getByText(/GMM User Primary Assignment|PAM|PMS|RXP|MGM Eligible Organizations|manual entries/).first(),
    'the Source System Breakdown donut shows no named source value',
  ).toBeVisible();
});
