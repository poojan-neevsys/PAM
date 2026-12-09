import { test, expect, type Locator, type Page } from '@playwright/test';

// Home dashboard with Assigned Work, Quick Links and Alert Metrics.
// Read-only UI tests. The story gives no UI path to create grants or payment requests,
// so these tests create no data and delete nothing. They never click the external
// Quick Links, so no outside service is called.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the Home dashboard is served at the root path "/".
// Assumption: the story attachment is not available, so the layout is checked only as far
// as the acceptance criteria describe it.

// The payment requests table is the one with a "Request ID" column header.
function paymentsTable(page: Page): Locator {
  return page.getByRole('table').filter({ has: page.getByRole('columnheader', { name: 'Request ID' }) });
}

// The grants table is the one with a "Project Period End Date" column header.
function grantsTable(page: Page): Locator {
  return page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Project Period End Date' }) });
}

// Data rows are the table rows that contain cells (the header row has column headers only).
function dataRows(page: Page, table: Locator): Locator {
  return table.getByRole('row').filter({ has: page.getByRole('cell') });
}

// Reads the text of one column, found by its header text, for every data row.
async function columnValues(page: Page, table: Locator, header: string): Promise<string[]> {
  const headers = (await table.getByRole('columnheader').allInnerTexts()).map((t) => t.trim());
  const index = headers.findIndex((h) => h.includes(header));
  expect(index, `column "${header}" is missing from the table`).toBeGreaterThanOrEqual(0);
  const rows = dataRows(page, table);
  const count = await rows.count();
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    values.push((await rows.nth(i).getByRole('cell').nth(index).innerText()).trim());
  }
  return values;
}

async function boxOf(locator: Locator, message: string) {
  const box = await locator.boundingBox();
  expect(box, message).not.toBeNull();
  return box!;
}

// Assumption: the dashboard is reached by opening "/" and waiting for the Home title.
async function openHome(page: Page) {
  await page.goto(HOME);
  await expect(
    page.getByRole('heading', { name: 'Home', exact: true }),
    'the "Home" title is not shown on the dashboard',
  ).toBeVisible();
}

test('AC-1: shows the top nav bar with Home, Grants, Recipients, Contacts and Reports', async ({ page }) => {
  // Assumption: the top nav bar is a navigation landmark.
  await openHome(page);
  const nav = page.getByRole('navigation').first();
  await expect(nav, 'the top nav bar is not shown').toBeVisible();
  for (const name of ['Home', 'Grants', 'Recipients', 'Contacts', 'Reports']) {
    await expect(
      nav.getByRole('link', { name, exact: true }),
      `the top nav bar has no "${name}" link`,
    ).toBeVisible();
  }
});

test('AC-1: shows a two-column layout with the wide work tables on the left and links and metrics on the right', async ({ page }) => {
  // Assumption: "wide left column" is checked as the grants table sitting fully to the left
  // of the Quick Links panel. The story gives no pixel widths.
  await openHome(page);
  const table = grantsTable(page);
  await expect(table, 'the grants table is not shown').toBeVisible();
  const quickLinks = page.getByText('Quick Links', { exact: true });
  await expect(quickLinks, 'the "Quick Links" panel is not shown').toBeVisible();

  const tableBox = await boxOf(table, 'the grants table has no size');
  const linksBox = await boxOf(quickLinks, 'the "Quick Links" title has no size');
  expect(
    tableBox.x + tableBox.width,
    'the work table is not in the left column; it overlaps or sits right of the Quick Links panel',
  ).toBeLessThanOrEqual(linksBox.x);
});

test('AC-1: shows the info line "The metrics below are based on the X Grants that have been assigned to you."', async ({ page }) => {
  // Assumption: X is a whole number of grants.
  await openHome(page);
  const info = page.getByText(/^The metrics below are based on the \d+ Grants that have been assigned to you\.$/);
  await expect(info, 'the info line above the panels is missing or has different wording').toBeVisible();
});

test('AC-2: shows the payment requests table with the columns Request ID, Alerts, FAIN, Recipient, Received Date and Due Date', async ({ page }) => {
  await openHome(page);
  const table = paymentsTable(page);
  await expect(table, 'the "My Assigned Payment Requests" table is not shown').toBeVisible();
  for (const column of ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date']) {
    await expect(
      table.getByRole('columnheader', { name: column, exact: true }),
      `the payment requests table has no "${column}" column`,
    ).toBeVisible();
  }
});

test('AC-2: Request ID values are links', async ({ page }) => {
  await openHome(page);
  const rows = dataRows(page, paymentsTable(page));
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  await expect(
    rows.first().getByRole('link').first(),
    'the Request ID in the first payment request row is not a link',
  ).toBeVisible();
});

test('AC-2: shows at most the 3 most recent payment requests', async ({ page }) => {
  // Assumption: the environment has at least one payment request assigned to the logged-in user.
  // Negative case: the table must not show more than 3 rows.
  await openHome(page);
  const rows = dataRows(page, paymentsTable(page));
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  const count = await rows.count();
  expect(count, 'the payment requests table shows more than the 3 most recent requests').toBeLessThanOrEqual(3);
});

// Assumption (unclear criterion): requests are ordered by Received Date, newest first.
// Assumption: the Received Date text is a date that Date.parse understands (for example MM/DD/YYYY).
test('AC-2: payment requests are ordered by Received Date, newest first', async ({ page }) => {
  await openHome(page);
  const table = paymentsTable(page);
  await expect(dataRows(page, table).first(), 'the payment requests table has no rows').toBeVisible();
  const dates = (await columnValues(page, table, 'Received Date')).map((d) => Date.parse(d));
  for (const d of dates) {
    expect(Number.isNaN(d), 'a Received Date value is not a readable date').toBe(false);
  }
  for (let i = 0; i + 1 < dates.length; i++) {
    expect(
      dates[i],
      `row ${i + 1} has an older Received Date than row ${i + 2}; the list is not newest first`,
    ).toBeGreaterThanOrEqual(dates[i + 1]);
  }
});

test('AC-2: "PmtReq Overdue" red badge appears only in the Alerts column of the payment requests table', async ({ page }) => {
  // Assumption: the environment has at least one overdue payment request assigned to the user.
  await openHome(page);
  const table = paymentsTable(page);
  await expect(dataRows(page, table).first(), 'the payment requests table has no rows').toBeVisible();
  const alertValues = await columnValues(page, table, 'Alerts');
  const inAlertsColumn = alertValues.filter((v) => v.includes('PmtReq Overdue')).length;
  expect(inAlertsColumn, 'no "PmtReq Overdue" badge is shown in the Alerts column').toBeGreaterThan(0);
  await expect(
    page.getByText('PmtReq Overdue', { exact: true }),
    '"PmtReq Overdue" is shown outside the Alerts column',
  ).toHaveCount(inAlertsColumn);
});

test('AC-2: shows a "See All" link to the full list', async ({ page }) => {
  // Assumption: the target of "See All" is a real link, not "#".
  await openHome(page);
  const seeAll = page.getByRole('link', { name: 'See All', exact: true });
  await expect(seeAll, 'the "See All" link is not shown under the payment requests table').toBeVisible();
  const href = await seeAll.getAttribute('href');
  expect(href === null || href === '#' || href === '', '"See All" has no destination').toBe(false);
});

test('AC-3: shows a keyword search box with a Search button', async ({ page }) => {
  // Assumption: the search box is a searchbox or a textbox whose name mentions "search".
  await openHome(page);
  const searchBox = page
    .getByRole('searchbox')
    .or(page.getByRole('textbox', { name: /search/i }));
  await expect(searchBox.first(), 'the keyword search box in "My Assigned Grants" is not shown').toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Search', exact: true }),
    'the "Search" button is not shown',
  ).toBeVisible();
});

test('AC-3: shows filter dropdowns for each named field', async ({ page }) => {
  // Assumption: each filter is a combobox (or a control labelled with the field name).
  await openHome(page);
  const filters = [
    'Portfolio',
    'Region',
    'Grant Program',
    'Program Office',
    'GMM/MGM',
    'Budget Period End Date',
    'Project Period End Date',
    'Note Tag',
    'Alert',
  ];
  for (const name of filters) {
    await expect(
      page
        .getByRole('combobox', { name, exact: true })
        .or(page.getByLabel(name, { exact: true }))
        .first(),
      `the "${name}" filter dropdown is not shown`,
    ).toBeVisible();
  }
});

test('AC-3: shows the Export, Filter and Refresh icon buttons', async ({ page }) => {
  // Assumption: each icon button has an accessible name equal to its word.
  await openHome(page);
  for (const name of ['Export', 'Filter', 'Refresh']) {
    await expect(
      page.getByRole('button', { name, exact: true }),
      `the "${name}" icon button is not shown`,
    ).toBeVisible();
  }
});

test('AC-3: a keyword with no matches shows "No items available" in the grants table', async ({ page }) => {
  // Negative case: a keyword that matches nothing must not show grant rows.
  // Assumption: searching only filters the grants table and does not change data.
  await openHome(page);
  const searchBox = page
    .getByRole('searchbox')
    .or(page.getByRole('textbox', { name: /search/i }))
    .first();
  await searchBox.fill('PAM-NO-MATCH-ST-HOME-7f3a');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByText('No items available', { exact: true }).first(),
    'a search with no matches does not show "No items available"',
  ).toBeVisible();
});

test('AC-4: shows the grants table with a checkbox column and the named columns', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  await expect(table, 'the grants table is not shown').toBeVisible();
  await expect(
    table.getByRole('checkbox').first(),
    'the grants table has no selection checkbox column',
  ).toBeVisible();
  for (const column of [
    'FAIN',
    'Alerts',
    'Recipient',
    'Grant Program',
    'Program Office',
    'GMM/MGM',
    'Budget Period End Date',
    'Project Period End Date',
  ]) {
    await expect(
      table.getByRole('columnheader', { name: column, exact: true }),
      `the grants table has no "${column}" column`,
    ).toBeVisible();
  }
});

// Assumption (unclear criterion): Project Period End Date is sorted ascending by default.
// Assumption: the sort state is exposed as aria-sort on the column header.
// Assumption: the Project Period End Date text is a date that Date.parse understands.
test('AC-4: Project Period End Date is the default sort, ascending', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  await expect(dataRows(page, table).first(), 'the grants table has no rows').toBeVisible();
  await expect(
    table.getByRole('columnheader', { name: 'Project Period End Date', exact: true }),
    'the Project Period End Date column is not marked as the sort column',
  ).toHaveAttribute('aria-sort', 'ascending');
  const dates = (await columnValues(page, table, 'Project Period End Date')).map((d) => Date.parse(d));
  for (const d of dates) {
    expect(Number.isNaN(d), 'a Project Period End Date value is not a readable date').toBe(false);
  }
  for (let i = 0; i + 1 < dates.length; i++) {
    expect(
      dates[i],
      `row ${i + 1} has a later Project Period End Date than row ${i + 2}; the default sort is not ascending`,
    ).toBeLessThanOrEqual(dates[i + 1]);
  }
});

// Assumption: clicking a column header sorts the grants table by that column.
test('AC-4: clicking the FAIN header sorts the grants table by FAIN', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  await expect(dataRows(page, table).first(), 'the grants table has no rows').toBeVisible();
  const fainHeader = table.getByRole('columnheader', { name: 'FAIN', exact: true });
  await fainHeader.click();
  await expect(
    fainHeader,
    'clicking the FAIN header did not sort the grants table',
  ).toHaveAttribute('aria-sort', /^(ascending|descending)$/);
  const direction = await fainHeader.getAttribute('aria-sort');
  const values = await columnValues(page, table, 'FAIN');
  const sorted = [...values].sort((a, b) => a.localeCompare(b));
  if (direction === 'descending') sorted.reverse();
  expect(values, `the FAIN column is not sorted ${direction}`).toEqual(sorted);
});

test('AC-4: shows "0 selected" before any row is chosen', async ({ page }) => {
  // Assumption: the selection count starts at 0 when the page loads.
  await openHome(page);
  await expect(
    page.getByText(/^\d+ selected$/),
    'the "X selected" count below the grants table is not shown',
  ).toHaveText('0 selected');
});

test('AC-4: choosing a grant row updates the selected count, and clearing it returns to 0', async ({ page }) => {
  // Assumption: the environment has at least one grant assigned to the user.
  // Only the page selection is changed; no data is saved.
  await openHome(page);
  const table = grantsTable(page);
  const rows = dataRows(page, table);
  await expect(rows.first(), 'the grants table has no rows to select').toBeVisible();
  const selectedCount = page.getByText(/^\d+ selected$/);
  const rowCheckbox = rows.first().getByRole('checkbox');
  await rowCheckbox.check();
  await expect(selectedCount, 'choosing a row did not change the selected count').toHaveText('1 selected');
  await rowCheckbox.uncheck();
  await expect(selectedCount, 'clearing the row did not return the selected count to 0').toHaveText('0 selected');
});

test('AC-4: shows the "Add PAM Note to Selected Grants" button', async ({ page }) => {
  await openHome(page);
  await expect(
    page.getByRole('button', { name: 'Add PAM Note to Selected Grants', exact: true }),
    'the "Add PAM Note to Selected Grants" button is not shown',
  ).toBeVisible();
});

test('AC-4: the grants table shows "No items available" when no grant matches', async ({ page }) => {
  // Negative case: an empty result shows the empty-state text, not grant rows.
  // Assumption: the search is the way to make the grants table empty.
  await openHome(page);
  const searchBox = page
    .getByRole('searchbox')
    .or(page.getByRole('textbox', { name: /search/i }))
    .first();
  await searchBox.fill('PAM-NO-MATCH-ST-HOME-7f3b');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByText('No items available', { exact: true }).first(),
    'the empty grants table does not show "No items available"',
  ).toBeVisible();
  await expect(
    page.getByText(/^\d+ selected$/),
    'the empty grants table does not show the "X selected" count',
  ).toHaveText('0 selected');
});

test('AC-5: Quick Links lists GrantSolutions, PMS, Grants.gov, SAM.gov and USASpending.gov', async ({ page }) => {
  await openHome(page);
  await expect(page.getByText('Quick Links', { exact: true }), 'the "Quick Links" card is not shown').toBeVisible();
  for (const name of ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov']) {
    await expect(
      page.getByRole('link', { name, exact: true }),
      `the Quick Links card has no "${name}" link`,
    ).toBeVisible();
  }
});

// Assumption: "opens in a new tab" is checked with target="_blank" on each link.
// The links are not clicked, because they point to real external services.
test('AC-5: every Quick Links link opens in a new tab', async ({ page }) => {
  await openHome(page);
  for (const name of ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov']) {
    const link = page.getByRole('link', { name, exact: true });
    await expect(link, `the "${name}" link is not shown`).toBeVisible();
    await expect(
      link,
      `the "${name}" link does not open in a new tab (target should be _blank)`,
    ).toHaveAttribute('target', '_blank');
  }
});

// Assumption: each alert card has a title, a "Grants with Alerts" label, and the breakdown
// labels given as examples in the story (used as written).
test('AC-6: shows the Drawdowns, Amendments (PAA) and Submissions alert metric cards', async ({ page }) => {
  await openHome(page);
  for (const title of ['Drawdowns', 'Amendments (PAA)', 'Submissions']) {
    await expect(
      page.getByText(title, { exact: true }).first(),
      `the "${title}" alert metric card is not shown`,
    ).toBeVisible();
  }
});

test('AC-6: each alert card shows the "Grants with Alerts" total', async ({ page }) => {
  // Assumption: one "Grants with Alerts" total per card, so three cards show three labels.
  await openHome(page);
  await expect(
    page.getByText('Grants with Alerts', { exact: true }),
    'each alert metric card should show a "Grants with Alerts" total',
  ).toHaveCount(3);
});

test('AC-6: alert cards show the breakdown counts No Drawdown, PAA Active, NCC and Submissions Overdue', async ({ page }) => {
  await openHome(page);
  for (const label of [
    'No Drawdown 90/120/180+ Days',
    'PAA Active 45+ Days',
    'NCC 30/90 Days Until Close',
    'Submissions Overdue',
  ]) {
    await expect(
      page.getByText(label, { exact: true }).first(),
      `the alert breakdown "${label}" is not shown`,
    ).toBeVisible();
  }
});

// Assumption (AC-7): the info line X is the number of grants in "My Assigned Grants".
// Assumption: the grants table is not paginated, so all assigned grants are rows on the page.
test('AC-7: the grant count in the info line matches the number of grants in My Assigned Grants', async ({ page }) => {
  await openHome(page);
  const info = page.getByText(/^The metrics below are based on the \d+ Grants that have been assigned to you\.$/);
  await expect(info, 'the info line is not shown').toBeVisible();
  const text = (await info.innerText()).trim();
  const x = Number(text.match(/based on the (\d+) Grants/)?.[1]);
  const table = grantsTable(page);
  await expect(table, 'the grants table is not shown').toBeVisible();
  await expect(
    dataRows(page, table).count().then((c) => c),
    'the grants table row count could not be read',
  ).resolves.toBe(x);
});
