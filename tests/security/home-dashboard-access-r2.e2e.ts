import { test, expect, Page, Locator } from '@playwright/test';

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Shared assumptions for this file:
// - The story names no URL path, so the Home dashboard is opened at "/" relative to BASE_URL.
// - testLogin is "none": the app needs no login, so no login or wrong-role case is defined by the story.
//   The only visitor is the logged-in user the app shows on "/".
// - Table headers are real <th> cells (role columnheader); panel titles and counts appear as plain text.
// - Dates in the tables are in a format Date.parse accepts (for example MM/DD/YYYY).
// - Nothing is created or changed on the server. Only search, sort, checkbox and filter state is touched in the UI.

const INFO_LINE = /^The metrics below are based on the \d+ Grants that have been assigned to you\.$/;
const NAV_ITEMS = ['Home', 'Grants', 'Recipients', 'Contacts', 'Reports'];
const REQUEST_HEADERS = ['Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date'];
const GRANT_HEADERS = [
  'FAIN',
  'Alerts',
  'Recipient',
  'Grant Program',
  'Program Office',
  'GMM/MGM',
  'Budget Period End Date',
  'Project Period End Date',
];
const GRANT_FILTERS = [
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
const QUICK_LINKS = ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov'];
const SQLI_PAYLOAD = "' OR 1=1 --";
const XSS_PAYLOAD = '<script>alert(1)</script>';
// Fixed marker that is not used by any record this test suite reads. The test creates no data.
// Assumption: no existing FAIN, recipient, program or note contains this marker, so the search matches nothing.
const NO_MATCH_KEYWORD = 'ZZ-HOME-R2-NO-MATCH-7F3A9C';

async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText(INFO_LINE)).toBeVisible();
}

function trackDialogs(page: Page): string[] {
  const seen: string[] = [];
  page.on('dialog', (d) => {
    seen.push(d.message());
    void d.dismiss();
  });
  return seen;
}

function tableWithHeader(page: Page, header: string): Locator {
  return page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: header, exact: true }) });
}

async function headerTexts(table: Locator): Promise<string[]> {
  const raw = await table.getByRole('columnheader').allTextContents();
  return raw.map((s) => s.trim());
}

async function columnIndex(table: Locator, header: string): Promise<number> {
  const headers = await headerTexts(table);
  const i = headers.indexOf(header);
  expect(i, `column "${header}" is present`).toBeGreaterThanOrEqual(0);
  return i + 1; // 1-based nth-child index
}

async function columnValues(table: Locator, col: number): Promise<string[]> {
  const raw = await table.locator(`tbody tr > td:nth-child(${col})`).allTextContents();
  return raw.map((s) => s.trim());
}

async function dataRowCount(table: Locator): Promise<number> {
  const rows = table.locator('tbody tr');
  const n = await rows.count();
  if (n === 1 && /No items available/.test(await rows.first().innerText())) {
    return 0;
  }
  return n;
}

function parseDate(text: string): number {
  const t = Date.parse(text.trim());
  if (Number.isNaN(t)) {
    throw new Error(`Date text is not parseable: "${text}"`);
  }
  return t;
}

function isDescending(values: number[]): boolean {
  for (let i = 0; i + 1 < values.length; i++) {
    if (values[i] < values[i + 1]) return false;
  }
  return true;
}

function isSortedStrings(values: string[], dir: 'asc' | 'desc'): boolean {
  for (let i = 0; i + 1 < values.length; i++) {
    const c = values[i].localeCompare(values[i + 1]);
    if (dir === 'asc' && c > 0) return false;
    if (dir === 'desc' && c < 0) return false;
  }
  return true;
}

function buttonNamed(page: Page, name: string): Locator {
  return page
    .getByRole('button', { name, exact: true })
    .or(page.locator(`[aria-label="${name}"], [title="${name}"]`));
}

function keywordInput(page: Page): Locator {
  return page
    .getByRole('textbox', { name: /keyword|search/i })
    .or(page.getByPlaceholder(/keyword|search/i));
}

function metricCard(page: Page, title: string): Locator {
  // The card is the nearest ancestor of the card title that also holds the "Grants with Alerts" label.
  return page.locator(
    `xpath=(//*[normalize-space(.)='${title}'])[1]/ancestor::*[contains(., 'Grants with Alerts')][1]`,
  );
}

async function cardTotal(page: Page, title: string): Promise<number> {
  const text = await metricCard(page, title).innerText();
  const m = text.match(/Grants with Alerts\D*(\d+)/);
  expect(m, `"Grants with Alerts" total is shown in the ${title} card`).not.toBeNull();
  return Number(m![1]);
}

// ---------- AC-1: layout ----------

test('AC-1: the top navigation lists Home, Grants, Recipients, Contacts and Reports', async ({ page }) => {
  await openHome(page);
  const nav = page.getByRole('navigation').first();
  for (const item of NAV_ITEMS) {
    await expect(nav.getByText(item, { exact: true })).toBeVisible();
  }
});

test('AC-1: the Home title, the exact info line and the two-column layout are shown', async ({ page }) => {
  // Assumption: the "Home" title is a heading element.
  await openHome(page);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();

  const info = page.getByText(INFO_LINE);
  await expect(info).toHaveCount(1);
  await expect(info).toHaveText(INFO_LINE);

  // Wide left column holds the work table; narrow right column holds the metrics cards.
  const leftTable = tableWithHeader(page, 'Request ID');
  const rightCard = metricCard(page, 'Drawdowns');
  const leftBox = await leftTable.boundingBox();
  const rightBox = await rightCard.boundingBox();
  expect(leftBox, 'payment requests table has a layout box').not.toBeNull();
  expect(rightBox, 'Drawdowns metric card has a layout box').not.toBeNull();
  expect(rightBox!.x, 'right column starts in the right half of the page').toBeGreaterThan(
    leftBox!.x + leftBox!.width / 2,
  );
  expect(leftBox!.width, 'left column is wider than the right column').toBeGreaterThan(rightBox!.width);
});

test('AC-1: an anonymous visitor reaches the Home dashboard with no sign-in prompt', async ({ page }) => {
  await openHome(page);
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  // No password field is shown, because the app needs no login.
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
});

// ---------- AC-2: My Assigned Payment Requests ----------

test('AC-2: the requests table has the required columns in order', async ({ page }) => {
  await openHome(page);
  const table = tableWithHeader(page, 'Request ID');
  expect(await headerTexts(table)).toEqual(REQUEST_HEADERS);
  await expect(page.getByText(/^My Assigned Payment Requests \(\d+\)$/)).toBeVisible();
});

test('AC-2: rows show a link Request ID, filled cells and red PmtReq Overdue badges', async ({ page }) => {
  // Assumption: a red badge has a background whose red channel dominates green and blue.
  await openHome(page);
  const table = tableWithHeader(page, 'Request ID');
  const rowCount = await dataRowCount(table);
  const idCol = await columnIndex(table, 'Request ID');
  const linkCount = await table.locator(`tbody tr > td:nth-child(${idCol}) a`).count();
  expect(linkCount, 'every row has a Request ID link').toBe(rowCount);

  for (const header of ['FAIN', 'Recipient', 'Received Date', 'Due Date']) {
    const col = await columnIndex(table, header);
    const values = await columnValues(table, col);
    expect(values.length).toBe(rowCount);
    for (const v of values) expect(v.length, `${header} cell is not empty`).toBeGreaterThan(0);
  }

  const overdue = table.getByText('PmtReq Overdue', { exact: true });
  const n = await overdue.count();
  for (let i = 0; i < n; i++) {
    const bg = await overdue.nth(i).evaluate((el) => getComputedStyle(el).backgroundColor);
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    expect(m, `badge background is a colour: ${bg}`).not.toBeNull();
    const [r, g, b] = [Number(m![1]), Number(m![2]), Number(m![3])];
    expect(r > g + 50 && r > b + 50, `PmtReq Overdue badge is red, got ${bg}`).toBe(true);
  }
});

test('AC-2: shows the three most recent requests in descending Received Date, matching See All', async ({
  page,
}) => {
  // Assumption: "most recent" means descending Received Date; there are no ties among the top three.
  // Assumption: the first "See All" link on the page belongs to the payment requests panel.
  // Assumption: the full list uses the same column headers as the dashboard table.
  await openHome(page);
  const countText = await page.getByText(/^My Assigned Payment Requests \(\d+\)$/).innerText();
  const total = Number(countText.match(/\((\d+)\)/)![1]);

  const dashTable = tableWithHeader(page, 'Request ID');
  const idCol = await columnIndex(dashTable, 'Request ID');
  const dateCol = await columnIndex(dashTable, 'Received Date');
  const dashIds = await columnValues(dashTable, idCol);
  const dashDates = (await columnValues(dashTable, dateCol)).map(parseDate);

  expect(dashIds.length, 'shows min(3, total) requests').toBe(Math.min(3, total));
  expect(isDescending(dashDates), 'Received Date is descending').toBe(true);

  await page.getByRole('link', { name: 'See All', exact: true }).first().click();
  const fullTable = tableWithHeader(page, 'Request ID');
  await expect(fullTable).toBeVisible();
  const fIdCol = await columnIndex(fullTable, 'Request ID');
  const fDateCol = await columnIndex(fullTable, 'Received Date');
  const fullIds = await columnValues(fullTable, fIdCol);
  const fullDates = (await columnValues(fullTable, fDateCol)).map(parseDate);

  const ranked = fullIds
    .map((id, i) => ({ id, t: fullDates[i] }))
    .sort((a, b) => b.t - a.t)
    .slice(0, Math.min(3, fullIds.length))
    .map((r) => r.id);
  expect(dashIds, 'dashboard shows the three most recent requests from the full list').toEqual(ranked);
});

test('AC-2: the See All link goes to a same-origin page', async ({ page }) => {
  await openHome(page);
  const link = page.getByRole('link', { name: 'See All', exact: true }).first();
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  expect(href, 'See All has an href').toBeTruthy();
  const target = new URL(href!, page.url());
  expect(target.origin).toBe(new URL(process.env.BASE_URL!).origin);
});

// ---------- AC-3: My Assigned Grants search, filters and buttons ----------

test('AC-3: the keyword box, Search button and all nine filter dropdowns are present and enabled', async ({
  page,
}) => {
  await openHome(page);
  await expect(page.getByText('My Assigned Grants', { exact: true })).toBeVisible();
  await expect(keywordInput(page)).toBeVisible();
  await expect(keywordInput(page)).toBeEnabled();
  await expect(buttonNamed(page, 'Search')).toBeEnabled();
  for (const label of GRANT_FILTERS) {
    const filter = page.getByLabel(label, { exact: true });
    await expect(filter, `filter "${label}" is visible`).toBeVisible();
    await expect(filter, `filter "${label}" is enabled`).toBeEnabled();
  }
});

test('AC-3: Export, Filter and Refresh icon buttons are present and enabled, and Refresh keeps the panel', async ({
  page,
}) => {
  // Assumption: Export and Filter are not clicked, because Export downloads a file and Filter opens a panel.
  await openHome(page);
  for (const name of ['Export', 'Filter', 'Refresh']) {
    await expect(buttonNamed(page, name), `${name} button is visible`).toBeVisible();
    await expect(buttonNamed(page, name), `${name} button is enabled`).toBeEnabled();
  }
  await buttonNamed(page, 'Refresh').click();
  await expect(page.getByText('My Assigned Grants', { exact: true })).toBeVisible();
  await expect(tableWithHeader(page, 'Grant Program')).toBeVisible();
});

test('AC-3: injection-shaped keyword "\' OR 1=1 --" is stored as plain text and returns no extra rows', async ({
  page,
}) => {
  // Assumption: the literal payload matches no assigned grant, so the expected result is the empty state.
  // If the input were treated as SQL, every row would come back, and the baseline check below would catch that.
  const dialogs = trackDialogs(page);
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  const baseline = await dataRowCount(grants);
  expect(baseline, 'the unfiltered grants list has rows to compare against').toBeGreaterThan(0);

  const input = keywordInput(page);
  await input.fill(SQLI_PAYLOAD);
  await buttonNamed(page, 'Search').click();

  await expect(input).toHaveValue(SQLI_PAYLOAD);
  await expect(page.getByText('No items available', { exact: true })).toBeVisible();
  expect(await dataRowCount(grants)).toBe(0);
  expect(dialogs, 'no dialog was raised').toEqual([]);
  await expect(page.getByText(/SQLSTATE|syntax error|ORA-\d+/i)).toHaveCount(0);
});

test('AC-3: injection-shaped keyword "<script>alert(1)</script>" is stored as plain text and never runs', async ({
  page,
}) => {
  // Assumption: the literal payload matches no assigned grant, so the expected result is the empty state.
  const dialogs = trackDialogs(page);
  await openHome(page);

  const input = keywordInput(page);
  await input.fill(XSS_PAYLOAD);
  await buttonNamed(page, 'Search').click();

  await expect(input).toHaveValue(XSS_PAYLOAD);
  await expect(page.getByText('No items available', { exact: true })).toBeVisible();
  expect(dialogs, 'no alert dialog was raised').toEqual([]);

  const injectedScripts = await page
    .locator('script')
    .evaluateAll((els) => els.some((e) => (e.textContent || '').includes('alert(1)')));
  expect(injectedScripts, 'no injected script element is in the page').toBe(false);
  await expect(page.locator('img[onerror]')).toHaveCount(0);
});

// ---------- AC-4: grants table ----------

test('AC-4: the grants table has the specified columns, in order, with a checkbox column', async ({ page }) => {
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  const headers = await headerTexts(grants);
  expect(headers.filter((h) => h !== '')).toEqual(GRANT_HEADERS);
  expect(headers.length, 'checkbox column plus nine data columns').toBe(GRANT_HEADERS.length + 1);
  await expect(grants.locator('input[type="checkbox"]').first()).toBeVisible();
});

test('AC-4: Project Period End Date is the default sort, descending', async ({ page }) => {
  // Assumption: the active sort is exposed as aria-sort on the column header.
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  const header = grants.getByRole('columnheader', { name: 'Project Period End Date', exact: true });
  await expect(header).toHaveAttribute('aria-sort', 'descending');

  const col = await columnIndex(grants, 'Project Period End Date');
  const dates = (await columnValues(grants, col)).map(parseDate);
  expect(isDescending(dates), 'Project Period End Date values are descending').toBe(true);
});

test('AC-4: clicking the FAIN header sorts the FAIN column ascending', async ({ page }) => {
  // Assumption: the first click on a header sorts ascending.
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  const col = await columnIndex(grants, 'FAIN');
  await grants.getByRole('columnheader', { name: 'FAIN', exact: true }).click();
  await expect
    .poll(async () => isSortedStrings(await columnValues(grants, col), 'asc'))
    .toBe(true);
});

test('AC-4: selecting rows updates the "X selected" count and enables Add PAM Note to Selected Grants', async ({
  page,
}) => {
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  const rows = grants.locator('tbody tr');
  const n = await rows.count();
  expect(n, 'the grants list has rows to select').toBeGreaterThan(0);
  const pick = Math.min(2, n);

  await expect(page.getByText('0 selected', { exact: true })).toBeVisible();
  for (let i = 0; i < pick; i++) {
    await rows.nth(i).locator('input[type="checkbox"]').check();
  }
  await expect(page.getByText(`${pick} selected`, { exact: true })).toBeVisible();
  // Assumption: the note is not submitted here, because that would create data this test cannot clean up.
  await expect(buttonNamed(page, 'Add PAM Note to Selected Grants')).toBeEnabled();
});

test('AC-4: a keyword that matches no assigned grant shows "No items available" and "0 selected"', async ({
  page,
}) => {
  // The keyword carries a fixed marker that no existing record contains, so the empty state is deterministic.
  await openHome(page);
  const grants = tableWithHeader(page, 'Grant Program');
  await keywordInput(page).fill(NO_MATCH_KEYWORD);
  await buttonNamed(page, 'Search').click();

  await expect(page.getByText('No items available', { exact: true })).toBeVisible();
  await expect(page.getByText('0 selected', { exact: true })).toBeVisible();
  expect(await dataRowCount(grants)).toBe(0);
});

// ---------- AC-5: Quick Links ----------

test('AC-5: the Quick Links card lists GrantSolutions, PMS, Grants.gov, SAM.gov and USASpending.gov', async ({
  page,
}) => {
  await openHome(page);
  await expect(page.getByText('Quick Links', { exact: true })).toBeVisible();
  for (const name of QUICK_LINKS) {
    await expect(page.getByRole('link', { name, exact: true }), `"${name}" link`).toHaveCount(1);
  }
});

test('AC-5: each Quick Links link is an https external link that opens in a new tab', async ({ page }) => {
  // Assumption: "external" means the link host differs from the BASE_URL host.
  // No link is clicked, so no outside service is contacted.
  await openHome(page);
  const baseHost = new URL(process.env.BASE_URL!).hostname;
  for (const name of QUICK_LINKS) {
    const link = page.getByRole('link', { name, exact: true });
    await expect(link, `"${name}" opens in a new tab`).toHaveAttribute('target', '_blank');
    const href = await link.getAttribute('href');
    expect(href, `"${name}" has an href`).toBeTruthy();
    const url = new URL(href!, page.url());
    expect(url.protocol, `"${name}" uses https`).toBe('https:');
    expect(url.hostname, `"${name}" is external`).not.toBe(baseHost);
  }
});

// ---------- AC-6: alert metric cards ----------

test('AC-6: the Drawdowns card shows an icon, the "Grants with Alerts" total and the No Drawdown breakdown', async ({
  page,
}) => {
  await openHome(page);
  const card = metricCard(page, 'Drawdowns');
  await expect(card.locator('svg, img, i, [class*="icon" i]').first()).toBeVisible();
  const text = await card.innerText();
  expect(text).toMatch(/Grants with Alerts\D*\d+/);
  expect(text).toMatch(/No Drawdown[\s\S]*90[\s\S]*120[\s\S]*180\+\s*Days/);
});

test('AC-6: the Amendments (PAA) card shows an icon, the "Grants with Alerts" total and the PAA Active 45+ Days count', async ({
  page,
}) => {
  await openHome(page);
  const card = metricCard(page, 'Amendments (PAA)');
  await expect(card.locator('svg, img, i, [class*="icon" i]').first()).toBeVisible();
  const text = await card.innerText();
  expect(text).toMatch(/Grants with Alerts\D*\d+/);
  expect(text).toMatch(/PAA Active[\s\S]*45\+\s*Days[\s\S]*\d/);
});

test('AC-6: the Submissions card shows an icon, the "Grants with Alerts" total and the Submissions Overdue count', async ({
  page,
}) => {
  await openHome(page);
  const card = metricCard(page, 'Submissions');
  await expect(card.locator('svg, img, i, [class*="icon" i]').first()).toBeVisible();
  const text = await card.innerText();
  expect(text).toMatch(/Grants with Alerts\D*\d+/);
  expect(text).toMatch(/Submissions Overdue[\s\S]*\d/);
});

test('AC-6: the NCC 30/90 Days Until Close breakdown is shown in the metrics column', async ({ page }) => {
  // Assumption: the NCC line may sit in any metric card, so the check covers the whole metrics column.
  await openHome(page);
  await expect(page.getByText(/NCC\s+30\/90 Days Until Close/)).toBeVisible();
});

// ---------- AC-7: data scope and counts ----------

test('AC-7: the assigned-grants count in the info line equals the grants list, and every alert total is no larger', async ({
  page,
}) => {
  // Assumption: the grants list shows all assigned grants on one page.
  // Assumption: another user's records cannot be seeded through this story, so this checks that every
  // count is limited to the assigned list. It does not prove exclusion of a specific other user's record.
  await openHome(page);
  const infoText = await page.getByText(INFO_LINE).innerText();
  const assigned = Number(infoText.match(/based on the (\d+) Grants/)![1]);

  const grants = tableWithHeader(page, 'Grant Program');
  expect(await dataRowCount(grants), 'grants list rows equal the assigned count').toBe(assigned);

  for (const title of ['Drawdowns', 'Amendments (PAA)', 'Submissions']) {
    const total = await cardTotal(page, title);
    expect(total, `${title} total is within the assigned grants`).toBeLessThanOrEqual(assigned);
  }
});

test('AC-7: the Drawdowns total equals the row count of the Alert filter for drawdowns', async ({ page }) => {
  // Assumption: the Alert dropdown is a native select with an option whose label matches /drawdown/i.
  await openHome(page);
  const total = await cardTotal(page, 'Drawdowns');
  const alert = page.getByLabel('Alert', { exact: true });
  const options = await alert.locator('option').allTextContents();
  const option = options.map((o) => o.trim()).find((o) => /drawdown/i.test(o));
  expect(option, 'Alert filter has a drawdown option').toBeDefined();

  await alert.selectOption({ label: option! });
  await buttonNamed(page, 'Search').click();
  const grants = tableWithHeader(page, 'Grant Program');
  await expect.poll(() => dataRowCount(grants)).toBe(total);
});

test('AC-7: the Amendments (PAA) total equals the row count of the Alert filter for amendments', async ({ page }) => {
  // Assumption: the Alert dropdown is a native select with an option whose label matches /PAA|amend/i.
  await openHome(page);
  const total = await cardTotal(page, 'Amendments (PAA)');
  const alert = page.getByLabel('Alert', { exact: true });
  const options = await alert.locator('option').allTextContents();
  const option = options.map((o) => o.trim()).find((o) => /PAA|amend/i.test(o));
  expect(option, 'Alert filter has a PAA or amendment option').toBeDefined();

  await alert.selectOption({ label: option! });
  await buttonNamed(page, 'Search').click();
  const grants = tableWithHeader(page, 'Grant Program');
  await expect.poll(() => dataRowCount(grants)).toBe(total);
});

test('AC-7: the Submissions total equals the row count of the Alert filter for submissions', async ({ page }) => {
  // Assumption: the Alert dropdown is a native select with an option whose label matches /submission/i.
  await openHome(page);
  const total = await cardTotal(page, 'Submissions');
  const alert = page.getByLabel('Alert', { exact: true });
  const options = await alert.locator('option').allTextContents();
  const option = options.map((o) => o.trim()).find((o) => /submission/i.test(o));
  expect(option, 'Alert filter has a submission option').toBeDefined();

  await alert.selectOption({ label: option! });
  await buttonNamed(page, 'Search').click();
  const grants = tableWithHeader(page, 'Grant Program');
  await expect.poll(() => dataRowCount(grants)).toBe(total);
});
