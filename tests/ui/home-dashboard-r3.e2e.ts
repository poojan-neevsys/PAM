import { test, expect, type Locator, type Page } from '@playwright/test';

// Home dashboard: Assigned Work, Quick Links and Alert Metrics (revision 3).
// This file replaces the flagged tests of home-dashboard.e2e.ts and home-dashboard-r2.e2e.ts.
// Those files are not edited here (existing files may only gain lines).
//
// Read-only UI tests. The story gives no UI path to create grants or payment requests, so no data is
// created or deleted. Search, filter and selection changes are page state only and are never saved.
// The external Quick Links are never clicked, so no outside service is called.
//
// Fixture environment variables (the story names no seed data or login, so the test environment must
// supply the expected records of the logged-in user; without them the tests that need them are skipped
// with a message, they never pass silently):
//   HOME_FIXTURE_GRANT_FAINS           comma-separated FAINs of the grants assigned to the logged-in user
//   HOME_FIXTURE_PAYMENT_REQUEST_IDS   comma-separated Request IDs of the payment requests assigned to that user
//   HOME_FIXTURE_OVERDUE_REQUEST_ID    one assigned Request ID that carries the "PmtReq Overdue" badge

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the Home dashboard is served at the root path of BASE_URL.
const HOME = '/';
const ADD_NOTE = 'Add PAM Note to Selected Grants';
const NO_ITEMS = 'No items available';
const INFO_LINE = /^The metrics below are based on the \d+ Grants that have been assigned to you\.$/;

// Assumption: a fixed desktop viewport shows the two-column layout described in AC-1.
test.use({ viewport: { width: 1280, height: 900 } });

// Assumption: the story's examples are the breakdown rows of these cards. The card titles are the
// names the story gives (Drawdowns, Amendments (PAA), Submissions).
const CARDS: Array<{ card: string; labels: string[] }> = [
  { card: 'Drawdowns', labels: ['No Drawdown 90/120/180+ Days'] },
  { card: 'Amendments (PAA)', labels: ['PAA Active 45+ Days', 'NCC 30/90 Days Until Close'] },
  { card: 'Submissions', labels: ['Submissions Overdue'] },
];

// ---------- fixtures ----------

function fixtureList(name: string): string[] {
  return (process.env[name] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

// ---------- locators ----------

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

// Payment request data rows: table rows that contain cells (the header row has column headers only).
function paymentRows(page: Page): Locator {
  return paymentsTable(page).getByRole('row').filter({ has: page.getByRole('cell') });
}

// Grant data rows: table rows whose cell holds a selection checkbox (the header row has none in a cell).
function grantRows(page: Page): Locator {
  return grantsTable(page)
    .getByRole('row')
    .filter({ has: page.getByRole('cell').getByRole('checkbox') });
}

// Keyword search box in My Assigned Grants.
function keywordBox(page: Page): Locator {
  return page.getByRole('searchbox').or(page.getByRole('textbox', { name: /search/i })).first();
}

// A filter dropdown in My Assigned Grants, found by its field name.
function filterControl(page: Page, name: string): Locator {
  return page.getByRole('combobox', { name, exact: true }).or(page.getByLabel(name, { exact: true })).first();
}

// The "X selected" count below the grants table.
function selectedCount(page: Page): Locator {
  return page.getByText(/^\d+ selected$/);
}

// The card that holds a given alert metric title: the nearest ancestor that also holds the
// "Grants with Alerts" label.
function alertCard(page: Page, title: string): Locator {
  return page
    .getByText(title, { exact: true })
    .first()
    .locator('xpath=ancestor::*[.//*[contains(normalize-space(.), "Grants with Alerts")]][1]');
}

// ---------- helpers ----------

async function openHome(page: Page) {
  await page.goto(HOME);
  await expect(
    page.getByRole('heading', { name: 'Home', exact: true }),
    'the "Home" title is not shown on the dashboard',
  ).toBeVisible();
}

async function boxOf(locator: Locator, message: string) {
  const box = await locator.boundingBox();
  expect(box, message).not.toBeNull();
  return box!;
}

// Returns the column index of a header, found by its header text.
async function columnIndex(table: Locator, header: string): Promise<number> {
  const headers = (await table.getByRole('columnheader').allInnerTexts()).map((t) => t.trim());
  const index = headers.findIndex((h) => h.includes(header));
  expect(index, `column "${header}" is missing from the table`).toBeGreaterThanOrEqual(0);
  return index;
}

// Reads one column's text for every row.
async function cellTexts(rows: Locator, index: number): Promise<string[]> {
  const count = await rows.count();
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    values.push((await rows.nth(i).getByRole('cell').nth(index).innerText()).trim());
  }
  return values;
}

type Req = { id: string; received: number; text: string };

// Reads Request ID and Received Date (as a time value) for every payment request row.
async function readRequests(table: Locator, rows: Locator): Promise<Req[]> {
  const idIndex = await columnIndex(table, 'Request ID');
  const dateIndex = await columnIndex(table, 'Received Date');
  const count = await rows.count();
  const out: Req[] = [];
  for (let i = 0; i < count; i++) {
    const cells = rows.nth(i).getByRole('cell');
    const id = (await cells.nth(idIndex).innerText()).trim();
    const dateText = (await cells.nth(dateIndex).innerText()).trim();
    const received = Date.parse(dateText);
    // Assumption: Received Date is a date text such as MM/DD/YYYY that Date.parse reads.
    expect(Number.isNaN(received), `Received Date "${dateText}" is not a readable date`).toBe(false);
    out.push({ id, received, text: dateText });
  }
  return out;
}

// Reads the X in the info line "The metrics below are based on the X Grants ...".
async function readInfoCount(page: Page): Promise<number> {
  const info = page.getByText(INFO_LINE);
  await expect(info, 'the info line is not shown or has different wording').toBeVisible();
  const text = (await info.innerText()).trim();
  const match = text.match(/based on the (\d+) Grants/);
  expect(match, `the info line "${text}" has no grant count`).not.toBeNull();
  return Number(match![1]);
}

// Reads the "Grants with Alerts" total of a card. The total must be a whole number.
async function readTotal(card: Locator, title: string): Promise<number> {
  const text = await card.innerText();
  const match = text.match(/Grants with Alerts\s*(\d+)|(\d+)\s*Grants with Alerts/);
  expect(match, `the "${title}" card does not show a numeric "Grants with Alerts" total`).not.toBeNull();
  return Number(match![1] ?? match![2]);
}

// Reads the count shown next to one breakdown label. The count must be a whole number.
async function readBreakdown(card: Locator, label: string): Promise<number> {
  const labelEl = card.getByText(label, { exact: true });
  await expect(labelEl, `the breakdown "${label}" is not shown in its card`).toHaveCount(1);
  const rowText = await labelEl.locator('xpath=..').innerText();
  const escaped = label.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  const match = rowText.match(new RegExp(`${escaped}\\s*(\\d+)|(\\d+)\\s*${escaped}`));
  expect(match, `the breakdown "${label}" shows no whole-number count`).not.toBeNull();
  return Number(match![1] ?? match![2]);
}

// The computed background colour of an element, or of the nearest ancestor that has one.
async function backgroundOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    let node: Element | null = el;
    while (node) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg && bg !== 'transparent' && !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(bg)) return bg;
      node = node.parentElement;
    }
    return '';
  });
}

// Red means a strong red: red channel at least 150, green and blue at most 100.
function isRed(bg: string): boolean {
  const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m !== null && Number(m[1]) >= 150 && Number(m[2]) <= 100 && Number(m[3]) <= 100;
}

// ---------- AC-1: layout ----------

test('AC-1: shows the top nav bar with Home, Grants, Recipients, Contacts and Reports above the "Home" title', async ({ page }) => {
  // Assumption: the top nav bar is the page's navigation landmark.
  await openHome(page);
  const nav = page.getByRole('navigation').first();
  await expect(nav, 'the top nav bar is not shown').toBeVisible();
  for (const name of ['Home', 'Grants', 'Recipients', 'Contacts', 'Reports']) {
    await expect(nav.getByRole('link', { name, exact: true }), `the top nav bar has no "${name}" link`).toBeVisible();
  }
  const navBox = await boxOf(nav, 'the top nav bar has no size');
  const titleBox = await boxOf(page.getByRole('heading', { name: 'Home', exact: true }), 'the "Home" title has no size');
  expect(navBox.y + navBox.height, 'the top nav bar is not above the "Home" title').toBeLessThanOrEqual(titleBox.y);
});

test('AC-1: lays out a wide work column on the left and a narrow links and metrics column on the right, side by side', async ({ page }) => {
  // Assumption: the left column holds the two work tables; the right column holds the Quick Links card
  // and the alert metric cards. The story gives no pixel widths, so "wide" means the left column is at
  // least 1.5 times the width of the right column, and "two columns" means the right column starts to the
  // right of the work tables and near their top, not stacked below them.
  await openHome(page);
  const leftTables = [paymentsTable(page), grantsTable(page)];
  for (const table of leftTables) {
    await expect(table, 'a work table is not shown in the left column').toBeVisible();
  }
  const rightItems = [
    page.getByText('Quick Links', { exact: true }).first(),
    page.getByRole('link', { name: 'GrantSolutions', exact: true }).first(),
    page.getByText('Drawdowns', { exact: true }).first(),
    page.getByText('Amendments (PAA)', { exact: true }).first(),
    page.getByText('Submissions', { exact: true }).first(),
  ];
  for (const item of rightItems) {
    await expect(item, 'a right column item (Quick Links or an alert card) is not shown').toBeVisible();
  }

  const leftBoxes: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (const table of leftTables) leftBoxes.push(await boxOf(table, 'a work table has no size'));
  const rightBoxes: Array<{ x: number; y: number; width: number; height: number }> = [];
  for (const item of rightItems) rightBoxes.push(await boxOf(item, 'a right column item has no size'));

  const leftX = Math.min(...leftBoxes.map((b) => b.x));
  const leftRight = Math.max(...leftBoxes.map((b) => b.x + b.width));
  const leftBottom = Math.max(...leftBoxes.map((b) => b.y + b.height));
  const rightX = Math.min(...rightBoxes.map((b) => b.x));
  const rightRight = Math.max(...rightBoxes.map((b) => b.x + b.width));
  const rightTop = Math.min(...rightBoxes.map((b) => b.y));
  const leftWidth = leftRight - leftX;
  const rightWidth = rightRight - rightX;

  expect(leftRight, 'the work tables reach into the right column').toBeLessThanOrEqual(rightX);
  expect(rightTop, 'the links and metrics column is stacked below the work tables instead of beside them').toBeLessThan(leftBottom);
  expect(
    leftWidth,
    `the left column is ${leftWidth}px wide and the right column is ${rightWidth}px wide; the left column should be at least 1.5 times wider`,
  ).toBeGreaterThanOrEqual(1.5 * rightWidth);
});

test('AC-1: shows the info line "The metrics below are based on the X Grants that have been assigned to you." above the panels', async ({ page }) => {
  // Assumption: X is a whole number of grants. "Above the panels" means the info line's bottom edge is
  // above the top of every panel (both work tables and the Quick Links title).
  await openHome(page);
  const info = page.getByText(INFO_LINE);
  await expect(info, 'the info line is missing or has different wording').toBeVisible();
  const infoBox = await boxOf(info, 'the info line has no size');
  const quickLinksBox = await boxOf(page.getByText('Quick Links', { exact: true }).first(), 'the "Quick Links" panel has no size');
  const paymentsBox = await boxOf(paymentsTable(page), 'the payment requests table has no size');
  const grantsBox = await boxOf(grantsTable(page), 'the grants table has no size');
  const panelTop = Math.min(quickLinksBox.y, paymentsBox.y, grantsBox.y);
  expect(infoBox.y + infoBox.height, 'the info line is not above the panels').toBeLessThanOrEqual(panelTop);
});

// ---------- AC-2: My Assigned Payment Requests ----------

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
  const rows = paymentRows(page);
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  await expect(
    rows.first().getByRole('link').first(),
    'the Request ID in the first payment request row is not a link',
  ).toBeVisible();
});

// Assumption (unclear criterion): requests are ordered by Received Date, newest first.
test('AC-2: payment requests on the dashboard are ordered by Received Date, newest first', async ({ page }) => {
  await openHome(page);
  const rows = paymentRows(page);
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  const shown = await readRequests(paymentsTable(page), rows);
  for (let i = 0; i + 1 < shown.length; i++) {
    expect(
      shown[i].received,
      `row ${i + 1} (${shown[i].id}) was received earlier than row ${i + 2} (${shown[i + 1].id}); the list is not newest first`,
    ).toBeGreaterThanOrEqual(shown[i + 1].received);
  }
});

// Assumption (unclear criterion): requests are ordered by Received Date, newest first, so the 3 shown are
// the 3 newest of the full assigned list. The full list is the list behind "See All".
// Assumption: the expected count is min(3, full list count), so the test also holds for a user with fewer
// than 3 requests. Ties in Received Date are compared by date value, not by which row comes first.
test('AC-2: shows exactly the 3 most recently received payment requests, matching the newest entries of the full list', async ({ page }) => {
  await openHome(page);
  const homeRows = paymentRows(page);
  await expect(homeRows.first(), 'the payment requests table has no rows').toBeVisible();
  const shown = await readRequests(paymentsTable(page), homeRows);

  await page.getByRole('link', { name: 'See All', exact: true }).click();
  const fullRows = paymentRows(page);
  await expect(fullRows.first(), 'the full list of payment requests has no rows').toBeVisible();
  const all = await readRequests(paymentsTable(page), fullRows);

  expect(all.length, 'the full list of assigned payment requests is empty').toBeGreaterThan(0);
  const expectedCount = Math.min(3, all.length);
  expect(
    shown.length,
    `the payment requests table shows ${shown.length} rows; it should show the ${expectedCount} most recent of ${all.length} assigned requests`,
  ).toBe(expectedCount);

  const shownIds = shown.map((s) => s.id);
  expect(new Set(shownIds).size, 'the same payment request is shown twice').toBe(shownIds.length);
  for (const s of shown) {
    expect(
      all.some((a) => a.id === s.id),
      `"${s.id}" is shown on Home but is not in the full list of assigned payment requests`,
    ).toBe(true);
  }

  // The received dates shown must be exactly the newest dates of the full list.
  const newestDates = all.map((a) => a.received).sort((a, b) => b - a).slice(0, expectedCount);
  const shownDates = shown.map((s) => s.received).sort((a, b) => b - a);
  expect(shownDates, 'the dates shown are not the newest dates of the full list').toEqual(newestDates);

  // Every request left out must be received no later than the oldest request shown.
  const oldestShown = Math.min(...shown.map((s) => s.received));
  for (const a of all) {
    if (shownIds.includes(a.id)) continue;
    expect(
      a.received,
      `"${a.id}" (${a.text}) is not shown but was received later than the oldest shown request; the 3 most recent are not the ones displayed`,
    ).toBeLessThanOrEqual(oldestShown);
  }
});

// Assumption: the "PmtReq Overdue" badge is a red badge, so its background colour is red.
// Assumption: HOME_FIXTURE_OVERDUE_REQUEST_ID is an assigned request with the badge, and the full list
// behind "See All" has the same Alerts column.
test('AC-2: "PmtReq Overdue" is a red badge shown only in the Alerts column of the payment requests table', async ({ page }) => {
  const overdueId = process.env.HOME_FIXTURE_OVERDUE_REQUEST_ID ?? '';
  test.skip(overdueId === '', 'HOME_FIXTURE_OVERDUE_REQUEST_ID is not set; the overdue fixture request is needed for this test');

  await openHome(page);
  const table = paymentsTable(page);
  const rows = paymentRows(page);
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  const alertsIndex = await columnIndex(table, 'Alerts');

  let badgesInAlerts = 0;
  const rowCount = await rows.count();
  for (let i = 0; i < rowCount; i++) {
    const badges = rows.nth(i).getByRole('cell').nth(alertsIndex).getByText('PmtReq Overdue', { exact: true });
    const n = await badges.count();
    badgesInAlerts += n;
    for (let j = 0; j < n; j++) {
      const bg = await backgroundOf(badges.nth(j));
      expect(isRed(bg), `the "PmtReq Overdue" badge in row ${i + 1} is not red (background: "${bg}")`).toBe(true);
    }
  }
  expect(badgesInAlerts, 'no "PmtReq Overdue" badge is shown in the Alerts column of the Home payment requests').toBeGreaterThan(0);
  // The badge text must not appear anywhere else on the page.
  await expect(
    page.getByText('PmtReq Overdue', { exact: true }),
    '"PmtReq Overdue" is shown outside the Alerts column',
  ).toHaveCount(badgesInAlerts);

  // The fixture request must show the badge in the Alerts column of the full list.
  await page.getByRole('link', { name: 'See All', exact: true }).click();
  const fullTable = paymentsTable(page);
  const fixtureRow = paymentRows(page).filter({ has: page.getByRole('cell', { name: overdueId, exact: true }) });
  await expect(fixtureRow, `the overdue fixture request "${overdueId}" is not in the full list`).toHaveCount(1);
  const fullAlertsIndex = await columnIndex(fullTable, 'Alerts');
  const fixtureBadge = fixtureRow.getByRole('cell').nth(fullAlertsIndex).getByText('PmtReq Overdue', { exact: true });
  await expect(fixtureBadge, `"${overdueId}" has no "PmtReq Overdue" badge in the Alerts column`).toHaveCount(1);
  expect(isRed(await backgroundOf(fixtureBadge)), `the "PmtReq Overdue" badge for "${overdueId}" is not red`).toBe(true);
});

// Negative case: the "See All" link must lead to the full list, not stay on the dashboard.
test('AC-2: the "See All" link opens the full list of assigned payment requests', async ({ page }) => {
  await openHome(page);
  const seeAll = page.getByRole('link', { name: 'See All', exact: true });
  await expect(seeAll, 'the "See All" link is not shown under the payment requests table').toBeVisible();
  const startUrl = page.url();
  await seeAll.click();
  await expect(page, 'the "See All" link did not open another page').not.toHaveURL(startUrl);
  await expect(paymentsTable(page), 'the full list of payment requests is not shown after "See All"').toBeVisible();
  await expect(
    paymentRows(page).first(),
    'the full list of payment requests shows no rows after "See All"',
  ).toBeVisible();
  for (const column of ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date']) {
    await expect(
      paymentsTable(page).getByRole('columnheader', { name: column, exact: true }),
      `the full list has no "${column}" column`,
    ).toBeVisible();
  }
});

// ---------- AC-3: My Assigned Grants search and filters ----------

test('AC-3: shows a keyword search box with a Search button in the My Assigned Grants panel', async ({ page }) => {
  // Assumption: the search box sits in the panel titled "My Assigned Grants", above the grants table.
  await openHome(page);
  await expect(page.getByText('My Assigned Grants', { exact: true }).first(), 'the "My Assigned Grants" panel is not shown').toBeVisible();
  await expect(keywordBox(page), 'the keyword search box in "My Assigned Grants" is not shown').toBeVisible();
  await expect(page.getByRole('button', { name: 'Search', exact: true }), 'the "Search" button is not shown').toBeVisible();
  const searchBox = await boxOf(keywordBox(page), 'the keyword search box has no size');
  const tableBox = await boxOf(grantsTable(page), 'the grants table has no size');
  expect(searchBox.y + searchBox.height, 'the keyword search box is not above the grants table').toBeLessThanOrEqual(tableBox.y);
});

// Assumption: the environment has at least one assigned grant; its FAIN is the keyword.
test('AC-3: a keyword search narrows My Assigned Grants to rows that contain the keyword', async ({ page }) => {
  await openHome(page);
  const rows = grantRows(page);
  await expect(rows.first(), 'the grants table has no rows to search').toBeVisible();
  const before = await rows.count();
  const fainIndex = await columnIndex(grantsTable(page), 'FAIN');
  const keyword = (await rows.first().getByRole('cell').nth(fainIndex).innerText()).trim();
  expect(keyword, 'the first grant row has no FAIN to search for').not.toBe('');

  await keywordBox(page).fill(keyword);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect.poll(
    async () => {
      const texts = await grantRows(page).allInnerTexts();
      return texts.length > 0 && texts.every((t) => t.includes(keyword));
    },
    { message: `after searching "${keyword}", the grants table does not show only rows that contain it` },
  ).toBe(true);
  expect(await grantRows(page).count(), 'the search did not narrow the grants table').toBeLessThanOrEqual(before);
});

test('AC-3: shows filter dropdowns for Portfolio, Region, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date, Note Tag and Alert', async ({ page }) => {
  await openHome(page);
  for (const name of [
    'Portfolio',
    'Region',
    'Grant Program',
    'Program Office',
    'GMM/MGM',
    'Budget Period End Date',
    'Project Period End Date',
    'Note Tag',
    'Alert',
  ]) {
    await expect(filterControl(page, name), `the "${name}" filter dropdown is not shown`).toBeVisible();
  }
});

test('AC-3: shows the Export, Filter and Refresh icon buttons', async ({ page }) => {
  // Assumption: each icon button has an accessible name equal to its word.
  await openHome(page);
  for (const name of ['Export', 'Filter', 'Refresh']) {
    await expect(page.getByRole('button', { name, exact: true }), `the "${name}" icon button is not shown`).toBeVisible();
  }
});

// ---------- AC-4: My Assigned Grants table ----------

test('AC-4: shows the grants table with a checkbox column and the named columns', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  await expect(table, 'the grants table is not shown').toBeVisible();
  await expect(table.getByRole('checkbox').first(), 'the grants table has no selection checkbox column').toBeVisible();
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
test('AC-4: Project Period End Date is the default sort, ascending', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  const rows = grantRows(page);
  await expect(rows.first(), 'the grants table has no rows').toBeVisible();
  await expect(
    table.getByRole('columnheader', { name: 'Project Period End Date', exact: true }),
    'the Project Period End Date column is not marked as the sort column',
  ).toHaveAttribute('aria-sort', 'ascending');
  const dates = (await cellTexts(rows, await columnIndex(table, 'Project Period End Date'))).map((d) => Date.parse(d));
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
  const rows = grantRows(page);
  await expect(rows.first(), 'the grants table has no rows').toBeVisible();
  const fainHeader = table.getByRole('columnheader', { name: 'FAIN', exact: true });
  await fainHeader.click();
  await expect(fainHeader, 'clicking the FAIN header did not sort the grants table').toHaveAttribute(
    'aria-sort',
    /^(ascending|descending)$/,
  );
  const direction = await fainHeader.getAttribute('aria-sort');
  const values = await cellTexts(rows, await columnIndex(table, 'FAIN'));
  const sorted = [...values].sort((a, b) => a.localeCompare(b));
  if (direction === 'descending') sorted.reverse();
  expect(values, `the FAIN column is not sorted ${direction}`).toEqual(sorted);
});

test('AC-4: shows "0 selected" below the grants table before any row is chosen', async ({ page }) => {
  await openHome(page);
  await expect(selectedCount(page), 'the "X selected" count below the grants table is not shown or is not 0 at the start').toHaveText('0 selected');
});

// Assumption: the environment has at least one assigned grant.
test('AC-4: choosing a grant row updates the "X selected" count below the table, and clearing it returns to 0', async ({ page }) => {
  await openHome(page);
  const table = grantsTable(page);
  const rows = grantRows(page);
  await expect(rows.first(), 'the grants table has no rows to select').toBeVisible();
  const rowCheckbox = rows.first().getByRole('checkbox');
  await rowCheckbox.check();
  await expect(selectedCount(page), 'choosing a row did not change the selected count').toHaveText('1 selected');
  const tableBox = await boxOf(table, 'the grants table has no size');
  const countBox = await boxOf(selectedCount(page), 'the "X selected" count has no size');
  expect(countBox.y, 'the "X selected" count is not below the grants table').toBeGreaterThanOrEqual(tableBox.y + tableBox.height);
  await rowCheckbox.uncheck();
  await expect(selectedCount(page), 'clearing the row did not return the selected count to 0').toHaveText('0 selected');
});

// Assumption (AC-4): the story does not say what the note action opens. This test assumes clicking the
// button opens a dialog that lists the FAIN of each selected grant and of no other grant.
// Assumption: HOME_FIXTURE_GRANT_FAINS holds at least 2 assigned FAINs that are not substrings of each other.
// The dialog is closed with Escape; no note is saved.
test('AC-4: "Add PAM Note to Selected Grants" acts only on the selected rows, not on unselected rows', async ({ page }) => {
  const fains = fixtureList('HOME_FIXTURE_GRANT_FAINS');
  test.skip(fains.length < 2, 'HOME_FIXTURE_GRANT_FAINS needs at least 2 assigned FAINs for this test');
  const [first, second] = fains;

  await openHome(page);
  const rows = grantRows(page);
  await expect(rows.first(), 'the grants table has no rows').toBeVisible();
  const rowFor = (fain: string) => rows.filter({ has: page.getByRole('cell', { name: fain, exact: true }) });
  await expect(rowFor(first), `the grant "${first}" is not in My Assigned Grants`).toHaveCount(1);
  await expect(rowFor(second), `the grant "${second}" is not in My Assigned Grants`).toHaveCount(1);
  const addNote = page.getByRole('button', { name: ADD_NOTE, exact: true });
  await expect(addNote, `the "${ADD_NOTE}" button is not shown`).toBeVisible();

  // Selected: first only. Unselected: second.
  await rowFor(first).getByRole('checkbox').check();
  await expect(selectedCount(page)).toHaveText('1 selected');
  await addNote.click();
  let dialog = page.getByRole('dialog');
  await expect(dialog, `"${ADD_NOTE}" did not open a dialog for the selected grant`).toBeVisible();
  await expect(dialog, `the note does not include the selected grant "${first}"`).toContainText(first);
  await expect(dialog, `the note includes the unselected grant "${second}"`).not.toContainText(second);
  await page.keyboard.press('Escape');
  await expect(dialog, 'the note dialog did not close').toBeHidden();

  // Selected: first and second. The note must now include both.
  await rowFor(second).getByRole('checkbox').check();
  await expect(selectedCount(page)).toHaveText('2 selected');
  await addNote.click();
  dialog = page.getByRole('dialog');
  await expect(dialog, `"${ADD_NOTE}" did not open a dialog for the two selected grants`).toBeVisible();
  await expect(dialog, `the note does not include the selected grant "${first}"`).toContainText(first);
  await expect(dialog, `the note does not include the selected grant "${second}"`).toContainText(second);
  await page.keyboard.press('Escape');
  await expect(dialog, 'the note dialog did not close').toBeHidden();
});

// Negative case: a keyword that matches no grant empties the grants table. The empty-state text and the
// zero-row check are both scoped to the grants table.
test('AC-4: the grants table shows "No items available" and no data rows when no grant matches', async ({ page }) => {
  await openHome(page);
  await keywordBox(page).fill('PAM-NO-MATCH-ST-HOME-7f3c');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const table = grantsTable(page);
  await expect(table.getByText(NO_ITEMS, { exact: true }), 'the grants table does not show "No items available" when no grant matches').toBeVisible();
  const dataRowsInTable = table
    .getByRole('row')
    .filter({ has: page.getByRole('cell') })
    .filter({ hasNot: page.getByText(NO_ITEMS, { exact: true }) });
  await expect(dataRowsInTable, 'the empty grants table still shows grant rows').toHaveCount(0);
  await expect(selectedCount(page), 'the empty grants table does not show "0 selected"').toHaveText('0 selected');
});

// ---------- AC-5: Quick Links ----------

test('AC-5: Quick Links lists GrantSolutions, PMS, Grants.gov, SAM.gov and USASpending.gov', async ({ page }) => {
  await openHome(page);
  await expect(page.getByText('Quick Links', { exact: true }).first(), 'the "Quick Links" card is not shown').toBeVisible();
  for (const name of ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov']) {
    await expect(page.getByRole('link', { name, exact: true }), `the Quick Links card has no "${name}" link`).toBeVisible();
  }
});

// Assumption: "opens in a new tab" is checked with target="_blank" on each link. The links are not clicked,
// because they point to real external services.
test('AC-5: every Quick Links link opens in a new tab', async ({ page }) => {
  await openHome(page);
  for (const name of ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov']) {
    const link = page.getByRole('link', { name, exact: true });
    await expect(link, `the "${name}" link is not shown`).toBeVisible();
    await expect(link, `the "${name}" link does not open in a new tab (target should be _blank)`).toHaveAttribute('target', '_blank');
  }
});

// Negative case: a link with no real address ("#" or empty) cannot open an external site.
test('AC-5: every Quick Links link has a real web address, not "#" or empty', async ({ page }) => {
  await openHome(page);
  for (const name of ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov']) {
    await expect(page.getByRole('link', { name, exact: true }), `the "${name}" link has no http or https address`).toHaveAttribute('href', /^https?:\/\//);
  }
});

// ---------- AC-6: alert metric cards ----------

test('AC-6: shows the Drawdowns, Amendments (PAA) and Submissions alert metric cards', async ({ page }) => {
  await openHome(page);
  for (const { card } of CARDS) {
    await expect(page.getByText(card, { exact: true }).first(), `the "${card}" alert metric card is not shown`).toBeVisible();
  }
});

// Assumption: each card holds exactly one "Grants with Alerts" label with a whole-number total, and
// each breakdown label is followed by a whole-number count. A breakdown count cannot exceed its card total.
test('AC-6: each alert card shows a numeric "Grants with Alerts" total and a numeric count for each breakdown row', async ({ page }) => {
  await openHome(page);
  for (const { card, labels } of CARDS) {
    const cardLocator = alertCard(page, card);
    await expect(
      cardLocator.getByText(/Grants with Alerts/),
      `the "${card}" card does not show one "Grants with Alerts" total`,
    ).toHaveCount(1);
    const total = await readTotal(cardLocator, card);
    expect(total, `the "${card}" total is not a whole number of grants`).toBeGreaterThanOrEqual(0);
    for (const label of labels) {
      const count = await readBreakdown(cardLocator, label);
      expect(count, `the "${label}" count in the "${card}" card is not a whole number`).toBeGreaterThanOrEqual(0);
      expect(count, `the "${label}" count (${count}) is larger than the "${card}" total (${total})`).toBeLessThanOrEqual(total);
    }
  }
});

// Assumption: the icon is an svg, img or icon element inside the card.
test('AC-6: each alert card shows an icon', async ({ page }) => {
  await openHome(page);
  for (const { card } of CARDS) {
    await expect(alertCard(page, card).locator('svg, img, i').first(), `the "${card}" alert card has no icon`).toBeVisible();
  }
});

// ---------- AC-7: data and counts ----------

// Assumption: the grants table is not paginated, so all assigned grants are rows on the page.
// Assumption: the info line X is the number of grants in "My Assigned Grants".
test('AC-7: the grant count in the info line equals the grants listed in My Assigned Grants', async ({ page }) => {
  await openHome(page);
  const x = await readInfoCount(page);
  await expect(grantsTable(page), 'the grants table is not shown').toBeVisible();
  await expect.poll(
    () => grantRows(page).count(),
    { message: `the info line says ${x} Grants but My Assigned Grants does not list ${x} grants` },
  ).toBe(x);
});

// Ownership: the story says every table and count only includes records assigned to the logged-in user.
// The story gives no login (testLogin is none), so the expected records of that user come from the fixture
// variables. Any record of another user would make the exact comparisons below fail.
// Assumption: the full list behind "See All" is the logged-in user's assigned payment requests.
test('AC-7: My Assigned Grants and the payment requests list exactly the logged-in user\'s assigned records', async ({ page }) => {
  const fains = fixtureList('HOME_FIXTURE_GRANT_FAINS');
  const requestIds = fixtureList('HOME_FIXTURE_PAYMENT_REQUEST_IDS');
  test.skip(fains.length === 0, 'HOME_FIXTURE_GRANT_FAINS is not set; the logged-in user\'s assigned grants are needed for this test');
  test.skip(requestIds.length === 0, 'HOME_FIXTURE_PAYMENT_REQUEST_IDS is not set; the logged-in user\'s payment requests are needed for this test');

  await openHome(page);
  const x = await readInfoCount(page);
  expect(x, `the info line says ${x} assigned grants; the logged-in user has ${fains.length}`).toBe(fains.length);

  const grantTable = grantsTable(page);
  const grants = grantRows(page);
  await expect(grants.first(), 'the grants table has no rows').toBeVisible();
  const shownFains = (await cellTexts(grants, await columnIndex(grantTable, 'FAIN'))).sort();
  expect(shownFains, 'My Assigned Grants does not list exactly the logged-in user\'s assigned grants').toEqual([...fains].sort());

  const homeRows = paymentRows(page);
  await expect(homeRows.first(), 'the payment requests table has no rows').toBeVisible();
  const homeIds = (await readRequests(paymentsTable(page), homeRows)).map((r) => r.id);
  for (const id of homeIds) {
    expect(requestIds.includes(id), `"${id}" is on the dashboard but is not an assigned payment request of the logged-in user`).toBe(true);
  }

  await page.getByRole('link', { name: 'See All', exact: true }).click();
  const fullRows = paymentRows(page);
  await expect(fullRows.first(), 'the full list of payment requests has no rows').toBeVisible();
  const fullIds = (await readRequests(paymentsTable(page), fullRows)).map((r) => r.id).sort();
  expect(fullIds, 'the full list does not hold exactly the logged-in user\'s assigned payment requests').toEqual([...requestIds].sort());
});

test('AC-7: no "Grants with Alerts" total is larger than the grant count in the info line', async ({ page }) => {
  // Negative case: an alert count can never exceed the grants assigned to the user.
  await openHome(page);
  const x = await readInfoCount(page);
  for (const { card } of CARDS) {
    const total = await readTotal(alertCard(page, card), card);
    expect(total, `the "${card}" total (${total}) is larger than the ${x} assigned grants`).toBeLessThanOrEqual(x);
  }
});

// Assumption: the Alert filter has an option with the same name as each card (for example "Drawdowns"),
// and selecting it filters My Assigned Grants straight away. The Alert filter is assumed to be a native
// select. The filter is page state only; each test loads the page fresh.
for (const { card } of CARDS) {
  test(`AC-7: the "${card}" Grants with Alerts total equals the grant rows shown by the Alert filter "${card}"`, async ({ page }) => {
    await openHome(page);
    const total = await readTotal(alertCard(page, card), card);
    await filterControl(page, 'Alert').selectOption({ label: card });
    await expect.poll(
      () => grantRows(page).count(),
      { message: `the Alert filter "${card}" shows a different number of grants than the "${card}" total of ${total}` },
    ).toBe(total);
  });
}
