import { test, expect, type Locator, type Page } from '@playwright/test';

// Home dashboard: who may see what (ownership and access rules), revision 3 of the security suite.
// This file replaces the flagged tests of home-dashboard-access.e2e.ts and home-dashboard-access-r2.e2e.ts.
// Those two files are not edited here (existing files may only gain lines), so run this file for this story.
//
// Read-only. No data is created, changed or deleted. Search, filter and selection are page state only.
// The Quick Links are never clicked (they point to outside services). The note dialog is closed without saving.
//
// Access rules taken from the story:
// - Every table and count shows only records assigned to the logged-in user (AC-7).
// - The info line states how many grants are assigned to the user (AC-1).
// The story names no roles, no login and no refusal status or message, and testLogin is "none". So no
// login-refusal or wrong-role test is written: the story gives no status or message to assert. Ownership is
// tested with controlled fixture records instead (see the environment variables below).
//
// Fixture environment variables. The test environment supplies them. A test whose fixture is missing is
// skipped with a message; it never passes silently.
//   HOME_FIXTURE_GRANT_FAINS           comma-separated FAINs of the grants assigned to the logged-in user
//   HOME_FIXTURE_PAYMENT_REQUEST_IDS   comma-separated Request IDs of the payment requests assigned to that user
//   HOME_FIXTURE_REQUEST_ALERTS        JSON object: Request ID -> exact text of its Alerts cell ("" when none).
//                                      It must cover every request the dashboard shows.
//   HOME_FIXTURE_BREAKDOWN_COUNTS      JSON object: breakdown label -> expected count for the logged-in user
//   HOME_FIXTURE_OTHER_USER_FAIN       a FAIN assigned to a different user (must not be shown to the logged-in user)
//   HOME_FIXTURE_OTHER_USER_REQUEST_ID a Request ID assigned to a different user (must not be shown)

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the Home dashboard is served at the root path of BASE_URL.
const HOME = '/';
const ADD_NOTE = 'Add PAM Note to Selected Grants';
const NO_ITEMS = 'No items available';
const INFO_LINE = /^The metrics below are based on the \d+ Grants that have been assigned to you\.$/;
const BREAKDOWN_LABELS = [
  'No Drawdown 90/120/180+ Days',
  'PAA Active 45+ Days',
  'NCC 30/90 Days Until Close',
  'Submissions Overdue',
];

// Assumption: a fixed desktop viewport shows the two-column layout described in AC-1.
test.use({ viewport: { width: 1280, height: 900 } });

// Assumption: the story's examples are the breakdown rows of these cards. The card titles are the names the
// story gives (Drawdowns, Amendments (PAA), Submissions).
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

function fixtureJson<T>(name: string): T | undefined {
  const raw = process.env[name];
  if (!raw) return undefined;
  return JSON.parse(raw) as T;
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

// Grant data rows: table rows whose cell holds a selection checkbox.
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

async function searchFor(page: Page, text: string) {
  await keywordBox(page).fill(text);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
}

async function boxOf(locator: Locator, message: string) {
  const box = await locator.boundingBox();
  expect(box, message).not.toBeNull();
  return box!;
}

// Returns the column index of a header, found by its header text.
async function columnIndex(table: Locator, header: string): Promise<number> {
  const headers = (await table.getByRole('columnheader').allInnerTexts()).map((t) => t.trim());
  const index = headers.findIndex((h) => h === header);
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

// ---------- AC-1: layout and the ownership info line ----------

test('AC-1: shows the top nav bar with Home, Grants, Recipients, Contacts and Reports above the "Home" title', async ({ page }) => {
  // Assumption: the top nav bar is the page's first navigation landmark.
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

// Assumption: the left column is the span of the two work tables. The right column is the span of the
// Quick Links heading, its links and the three alert cards. "Wide" means the left column is at least 1.5
// times the right column. "Two columns" means the right column is beside the tables (not below them) and
// starts at or after the right edge of the tables.
test('AC-1: the right column holds both Quick Links and the alert metric cards, beside a wider left column of work tables', async ({ page }) => {
  await openHome(page);
  const leftTables = [paymentsTable(page), grantsTable(page)];
  for (const table of leftTables) {
    await expect(table, 'a work table is not shown in the left column').toBeVisible();
  }
  const quickLinksHeading = page.getByText('Quick Links', { exact: true }).first();
  const quickLinkGrantSolutions = page.getByRole('link', { name: 'GrantSolutions', exact: true }).first();
  const metricTitles = CARDS.map(({ card }) => page.getByText(card, { exact: true }).first());
  const rightItems = [quickLinksHeading, quickLinkGrantSolutions, ...metricTitles];
  for (const item of rightItems) {
    await expect(item, 'a Quick Links item or an alert metric card is not shown in the right column').toBeVisible();
  }

  const left = [];
  for (const table of leftTables) left.push(await boxOf(table, 'a work table has no size'));
  const right = [];
  for (const item of rightItems) right.push(await boxOf(item, 'a right column item has no size'));

  const leftRight = Math.max(...left.map((b) => b.x + b.width));
  const leftX = Math.min(...left.map((b) => b.x));
  const leftBottom = Math.max(...left.map((b) => b.y + b.height));
  const rightX = Math.min(...right.map((b) => b.x));
  const rightRight = Math.max(...right.map((b) => b.x + b.width));
  const rightTop = Math.min(...right.map((b) => b.y));
  const leftWidth = leftRight - leftX;
  const rightWidth = rightRight - rightX;

  expect(rightX, 'the right column starts inside the work tables; it is not a separate column').toBeGreaterThanOrEqual(leftRight);
  expect(rightTop, 'the right column is stacked below the work tables instead of beside them').toBeLessThan(leftBottom);
  expect(
    leftWidth,
    `the left column is ${leftWidth}px wide and the right column is ${rightWidth}px wide; the left column should be at least 1.5 times wider`,
  ).toBeGreaterThanOrEqual(1.5 * rightWidth);
});

// Assumption: "above the panels" means the info line's bottom edge is above the top of every panel
// (both work tables and the Quick Links heading).
test('AC-1: shows the info line "The metrics below are based on the X Grants that have been assigned to you." above the panels', async ({ page }) => {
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

// Assumption: the dashboard shows the logged-in user's requests only, at most 3 of them.
// The expected count is min(3, number of assigned requests in the fixture).
test('AC-2: shows only the logged-in user\'s payment requests, and at most 3 of them', async ({ page }) => {
  const requestIds = fixtureList('HOME_FIXTURE_PAYMENT_REQUEST_IDS');
  test.skip(requestIds.length === 0, 'HOME_FIXTURE_PAYMENT_REQUEST_IDS is not set; the logged-in user\'s requests are needed for this test');

  await openHome(page);
  const rows = paymentRows(page);
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  const shownIds = await cellTexts(rows, await columnIndex(paymentsTable(page), 'Request ID'));
  expect(shownIds.length, `the dashboard shows ${shownIds.length} payment requests; it should show ${Math.min(3, requestIds.length)}`).toBe(
    Math.min(3, requestIds.length),
  );
  expect(new Set(shownIds).size, 'the same payment request is shown twice').toBe(shownIds.length);
  for (const id of shownIds) {
    expect(requestIds.includes(id), `"${id}" is on the dashboard but is not an assigned payment request of the logged-in user`).toBe(true);
  }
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

// Assumption: HOME_FIXTURE_REQUEST_ALERTS covers every request shown. The expected Alerts text of each row is
// explicit, so an empty Alerts cell and a missing badge both fail the test.
test('AC-2: each payment request row shows the expected Alerts cell content, and "PmtReq Overdue" is a red badge', async ({ page }) => {
  const expected = fixtureJson<Record<string, string>>('HOME_FIXTURE_REQUEST_ALERTS');
  test.skip(expected === undefined, 'HOME_FIXTURE_REQUEST_ALERTS is not set; the expected alert state of the requests is needed for this test');

  await openHome(page);
  const table = paymentsTable(page);
  const rows = paymentRows(page);
  await expect(rows.first(), 'the payment requests table has no rows').toBeVisible();
  const idIndex = await columnIndex(table, 'Request ID');
  const alertsIndex = await columnIndex(table, 'Alerts');
  const count = await rows.count();
  expect(count, 'the payment requests table has no data rows').toBeGreaterThan(0);

  for (let i = 0; i < count; i++) {
    const cells = rows.nth(i).getByRole('cell');
    const id = (await cells.nth(idIndex).innerText()).trim();
    expect(
      Object.prototype.hasOwnProperty.call(expected, id),
      `row ${i + 1} ("${id}") has no expected alert state in the fixture`,
    ).toBe(true);
    const alertText = (await cells.nth(alertsIndex).innerText()).trim();
    expect(alertText, `the Alerts cell of "${id}" does not show its expected content`).toBe(expected![id]);
    if (expected![id].includes('PmtReq Overdue')) {
      const badge = cells.nth(alertsIndex).getByText('PmtReq Overdue', { exact: true });
      await expect(badge, `"${id}" has no "PmtReq Overdue" badge in the Alerts cell`).toHaveCount(1);
      expect(isRed(await backgroundOf(badge)), `the "PmtReq Overdue" badge for "${id}" is not red`).toBe(true);
    }
  }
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
  await expect(paymentRows(page).first(), 'the full list of payment requests shows no rows after "See All"').toBeVisible();
  for (const column of ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date']) {
    await expect(
      paymentsTable(page).getByRole('columnheader', { name: column, exact: true }),
      `the full list has no "${column}" column`,
    ).toBeVisible();
  }
});

// ---------- AC-3: My Assigned Grants keyword search (accepted input) ----------

// Security requirement linked to AC-3: the keyword box accepts typed text, so the value must be treated as
// plain text. A SQL-shaped value must match no grant, must not reveal a database error, and must stay in the box
// as typed. Assumption: a keyword with no match shows "No items available" in the grants table.
test('AC-3: keyword search treats the SQL-shaped value \' OR 1=1 -- as plain text and matches no grant', async ({ page }) => {
  const payload = "' OR 1=1 --";
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });

  await openHome(page);
  await searchFor(page, payload);
  await expect(keywordBox(page), 'the keyword box did not keep the value as typed').toHaveValue(payload);
  await expect(grantsTable(page).getByText(NO_ITEMS, { exact: true }), 'the SQL-shaped value did not return "No items available"').toBeVisible();
  await expect(grantRows(page), 'the SQL-shaped value matched grant rows; it must be treated as plain text').toHaveCount(0);
  const bodyText = await page.locator('body').innerText();
  expect(bodyText, 'a database or server error text is shown after the SQL-shaped search').not.toMatch(/\bSQL\b|syntax error|ORA-\d+|stack trace/i);
  expect(dialogs, 'the SQL-shaped search opened a browser dialog').toEqual([]);
});

// Security requirement linked to AC-3: the script-shaped value must be stored and shown as plain text. It must
// not run, must not create a script element, and must match no grant.
test('AC-3: keyword search treats the script-shaped value <script>...</script> as plain text and does not run it', async ({ page }) => {
  const payload = '<script>window.__pamSecurityProbe = "ran"</script>';
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });

  await openHome(page);
  await searchFor(page, payload);
  await expect(keywordBox(page), 'the keyword box did not keep the value as typed').toHaveValue(payload);
  await expect(grantsTable(page).getByText(NO_ITEMS, { exact: true }), 'the script-shaped value did not return "No items available"').toBeVisible();
  await expect(grantRows(page), 'the script-shaped value matched grant rows').toHaveCount(0);
  const probe = await page.evaluate(() => (window as unknown as Record<string, unknown>).__pamSecurityProbe);
  expect(probe, 'the script-shaped search value was executed in the page').toBeUndefined();
  const probeScripts = await page
    .locator('script')
    .evaluateAll((els) => els.some((e) => (e.textContent ?? '').includes('__pamSecurityProbe')));
  expect(probeScripts, 'the script-shaped search value was inserted as a script element').toBe(false);
  expect(dialogs, 'the script-shaped search opened a browser dialog').toEqual([]);
});

// ---------- AC-4: My Assigned Grants selection and note action ----------

// Assumption: the story does not say what the note action opens. This test assumes clicking the button opens a
// dialog that lists the FAIN of each selected grant and of no other grant. The dialog is closed with Escape,
// and no note is saved, so the action's effect is checked without changing data.
// Assumption: HOME_FIXTURE_GRANT_FAINS holds at least 2 assigned FAINs, and neither is a substring of the other.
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

  // Selected: first only. The note must name the first grant and not the second.
  await rowFor(first).getByRole('checkbox').check();
  await expect(selectedCount(page)).toHaveText('1 selected');
  await addNote.click();
  let dialog = page.getByRole('dialog');
  await expect(dialog, `"${ADD_NOTE}" did not open a dialog for the selected grant`).toBeVisible();
  await expect(dialog, `the note does not include the selected grant "${first}"`).toContainText(first);
  await expect(dialog, `the note includes the unselected grant "${second}"`).not.toContainText(second);
  await page.keyboard.press('Escape');
  await expect(dialog, 'the note dialog did not close').toBeHidden();

  // Selected: first and second. The note must now name both.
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

// ---------- AC-6: alert metric cards ----------

// Assumption: HOME_FIXTURE_BREAKDOWN_COUNTS gives the exact expected count of each breakdown label for the
// logged-in user. Each count is checked against the number shown in its own card.
test('AC-6: each breakdown row shows its exact expected count for the logged-in user', async ({ page }) => {
  const expected = fixtureJson<Record<string, number>>('HOME_FIXTURE_BREAKDOWN_COUNTS');
  test.skip(expected === undefined, 'HOME_FIXTURE_BREAKDOWN_COUNTS is not set; the expected breakdown counts are needed for this test');
  for (const label of BREAKDOWN_LABELS) {
    expect(typeof expected![label], `the fixture has no expected count for "${label}"`).toBe('number');
  }

  await openHome(page);
  for (const { card, labels } of CARDS) {
    const cardLocator = alertCard(page, card);
    for (const label of labels) {
      const shown = await readBreakdown(cardLocator, label);
      expect(shown, `the "${label}" row in the "${card}" card shows ${shown}; expected ${expected![label]}`).toBe(expected![label]);
    }
  }
});

// Assumption: each alert card holds exactly one "Grants with Alerts" total with a whole number.
test('AC-6: each alert card shows one numeric "Grants with Alerts" total and an icon', async ({ page }) => {
  await openHome(page);
  for (const { card } of CARDS) {
    const cardLocator = alertCard(page, card);
    await expect(
      cardLocator.getByText(/Grants with Alerts/),
      `the "${card}" card does not show one "Grants with Alerts" total`,
    ).toHaveCount(1);
    const total = await readTotal(cardLocator, card);
    expect(total, `the "${card}" total is not a whole number of grants`).toBeGreaterThanOrEqual(0);
    await expect(cardLocator.locator('svg, img, i').first(), `the "${card}" alert card has no icon`).toBeVisible();
  }
});

// ---------- AC-7: ownership of every table and count ----------

// Assumption: the grants table is not paginated, so all assigned grants are rows on the page.
// Assumption: the default test session is the logged-in user whose assignments are in the fixture.
test('AC-7: My Assigned Grants lists exactly the logged-in user\'s assigned grants, and the info line counts the same number', async ({ page }) => {
  const fains = fixtureList('HOME_FIXTURE_GRANT_FAINS');
  test.skip(fains.length === 0, 'HOME_FIXTURE_GRANT_FAINS is not set; the logged-in user\'s assigned grants are needed for this test');

  await openHome(page);
  const x = await readInfoCount(page);
  expect(x, `the info line says ${x} assigned grants; the logged-in user has ${fains.length}`).toBe(fains.length);

  const grants = grantRows(page);
  await expect(grants.first(), 'the grants table has no rows').toBeVisible();
  await expect.poll(() => grants.count(), {
    message: `My Assigned Grants does not list the ${fains.length} grants of the logged-in user`,
  }).toBe(fains.length);
  const shown = (await cellTexts(grants, await columnIndex(grantsTable(page), 'FAIN'))).sort();
  expect(shown, 'My Assigned Grants does not list exactly the logged-in user\'s assigned grants').toEqual([...fains].sort());
});

// Assumption: the full list behind "See All" is the logged-in user's assigned payment requests.
test('AC-7: the full payment requests list holds exactly the logged-in user\'s assigned requests', async ({ page }) => {
  const requestIds = fixtureList('HOME_FIXTURE_PAYMENT_REQUEST_IDS');
  test.skip(requestIds.length === 0, 'HOME_FIXTURE_PAYMENT_REQUEST_IDS is not set; the logged-in user\'s requests are needed for this test');

  await openHome(page);
  await page.getByRole('link', { name: 'See All', exact: true }).click();
  const rows = paymentRows(page);
  await expect(rows.first(), 'the full list of payment requests has no rows').toBeVisible();
  const ids = (await cellTexts(rows, await columnIndex(paymentsTable(page), 'Request ID'))).sort();
  expect(ids, 'the full list does not hold exactly the logged-in user\'s assigned payment requests').toEqual([...requestIds].sort());
});

// Negative case: a grant assigned to another user must not appear in My Assigned Grants, and a keyword
// search for it must find nothing. The search only returns the logged-in user's grants.
test('AC-7: a grant assigned to another user is not listed in My Assigned Grants and does not match a keyword search', async ({ page }) => {
  // Assumption: the other user's FAIN does not contain the logged-in user's FAINs as a substring.
  const otherFain = process.env.HOME_FIXTURE_OTHER_USER_FAIN ?? '';
  test.skip(otherFain === '', 'HOME_FIXTURE_OTHER_USER_FAIN is not set; a grant of another user is needed for this test');

  await openHome(page);
  await expect(page.getByText(otherFain, { exact: true }), `the grant "${otherFain}" of another user is shown on Home`).toHaveCount(0);

  await searchFor(page, otherFain);
  await expect(grantsTable(page).getByText(NO_ITEMS, { exact: true }), `searching for "${otherFain}" of another user found a grant`).toBeVisible();
  await expect(grantRows(page), `searching for "${otherFain}" of another user listed grant rows`).toHaveCount(0);
});

// Negative case: a payment request assigned to another user must not appear on Home or in the full list.
test('AC-7: a payment request assigned to another user is not on Home and not in the full list', async ({ page }) => {
  const otherRequest = process.env.HOME_FIXTURE_OTHER_USER_REQUEST_ID ?? '';
  test.skip(otherRequest === '', 'HOME_FIXTURE_OTHER_USER_REQUEST_ID is not set; a request of another user is needed for this test');

  await openHome(page);
  await expect(page.getByText(otherRequest, { exact: true }), `the request "${otherRequest}" of another user is shown on Home`).toHaveCount(0);

  await page.getByRole('link', { name: 'See All', exact: true }).click();
  await expect(paymentRows(page).first(), 'the full list of payment requests shows no rows').toBeVisible();
  await expect(
    page.getByText(otherRequest, { exact: true }),
    `the request "${otherRequest}" of another user is in the full list`,
  ).toHaveCount(0);
});

// Negative case: an alert count can never exceed the grants assigned to the user.
test('AC-7: no "Grants with Alerts" total is larger than the grant count in the info line', async ({ page }) => {
  await openHome(page);
  const x = await readInfoCount(page);
  for (const { card } of CARDS) {
    const total = await readTotal(alertCard(page, card), card);
    expect(total, `the "${card}" total (${total}) is larger than the ${x} assigned grants`).toBeLessThanOrEqual(x);
  }
});

// Assumption: the Alert filter has an option with the same name as each card (for example "Drawdowns"),
// and selecting it filters My Assigned Grants straight away. The filter is page state only.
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
