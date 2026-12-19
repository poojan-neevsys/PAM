import { test, expect, type Locator, type Page } from '@playwright/test';

// PAM-12 (FR-RPT-01, FR-RPT-04, FR-RPT-07): SF-425 Alerts review alert trend chart, Carryover "Total Remaining"
// tile, and the /reports landing page.
//
// Environment inputs (set by nValidate; the story names no seed data):
//   PAM12_CARRYOVER_SEARCH        a search term whose carryover rows are seeded and span more than one page
//   PAM12_CARRYOVER_SEARCH_TOTAL  the sum of the Remaining amounts of those rows, in dollars, e.g. "1234.56"
//   PAM12_DATASET_PROFILE         must be "production-volume" for the /reports timing test
//
// The AC-1 and AC-3 tests create no data. The AC-2 seeded test only searches; it changes nothing.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

// Assumption: the story names no paths for the reports. Each report is reached from the /reports landing
// page by clicking the link named after it.
// Assumption: the /reports list sits inside the page's main landmark, one list item per report, with the
// report name as the link text and a one-line description on the line below it.
//
// Authoritative report catalog: the eight report pages in docs/ui-reference/README.md (specs 15 to 23:
// Carryover, Closeout, Drawdown, NCC, Notes, Payment Requests, Recipient Alerts (specs 21 and 22), SF-425 Alerts).
// Assumption: their display names are exactly these names. Update this list if a report is added or removed.
const EXPECTED_REPORTS = [
  'Carryover',
  'Closeout',
  'Drawdown',
  'NCC',
  'Notes',
  'Payment Requests',
  'Recipient Alerts',
  'SF-425 Alerts',
];

function reportsMain(page: Page): Locator {
  return page.getByRole('main');
}

async function expectReportsLandingShown(page: Page) {
  await expect(
    page.getByRole('heading', { name: 'Reports', exact: true }),
    'the "Reports" landing page heading is not shown',
  ).toBeVisible();
}

// Opens a report from the /reports landing page by clicking its link.
async function openReportFromLanding(page: Page, name: string) {
  await page.goto('/reports');
  await expectReportsLandingShown(page);
  await reportsMain(page).getByRole('link', { name, exact: true }).click();
}

// Assumption: the review alert trend chart is a graphic (role img) whose accessible name contains
// "Review Alert Trend". Bars in a chart are not exposed to assistive technology, so the chart's daily values
// are read from its underlying data: a table with the same name, one body row per day, a date cell first and
// a count cell second. The chart and its table are the same data series.
function reviewAlertTrendChart(page: Page): Locator {
  return page.getByRole('img', { name: /review alert trend/i });
}

function reviewAlertTrendTable(page: Page): Locator {
  return page.getByRole('table', { name: /review alert trend/i });
}

function reviewAlertTrendRows(page: Page): Locator {
  return reviewAlertTrendTable(page).getByRole('row').filter({ has: page.getByRole('cell') });
}

// Assumption: the Carryover total tile is titled "Total Remaining" and is a region named by that title.
function totalRemainingTile(page: Page): Locator {
  return page.getByRole('region', { name: /total remaining/i });
}

// Assumption: the Carryover grid is a table with one body row per carryover record, a column headed
// "Remaining" holding each row's remaining carryover amount, and the grant identifier in the first column.
// Assumption: the Carryover page has one table.
function carryoverTable(page: Page): Locator {
  return page.getByRole('table');
}

function carryoverDataRows(page: Page): Locator {
  return carryoverTable(page).getByRole('row').filter({ has: page.getByRole('cell') });
}

// Assumption: the Carryover filters include one search box and a "Search" button.
function carryoverSearchBox(page: Page): Locator {
  return page.getByRole('searchbox');
}

// Assumption: the Carryover grid pages with a "Next" button, disabled on the last page.
function nextPageButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Next', exact: true });
}

// Reads a dollar amount such as "$1,234.56". Throws when no amount is found, so a blank or NaN tile fails.
function parseAmount(text: string): number {
  const match = text.match(/\$\s?(-?[\d,]+(?:\.\d{1,2})?)/);
  if (!match) {
    throw new Error(`no dollar amount found: "${text.trim()}"`);
  }
  return Number(match[1].replace(/,/g, ''));
}

// Whole cents, so sums of amounts compare exactly.
function toCents(text: string): number {
  return Math.round(parseAmount(text) * 100);
}

// Returns the index of the "Remaining" column header.
async function remainingColumnIndex(page: Page): Promise<number> {
  const headers = (await carryoverTable(page).getByRole('columnheader').allInnerTexts()).map((h) => h.trim());
  const index = headers.indexOf('Remaining');
  expect(index, 'the Carryover table has no "Remaining" column').toBeGreaterThanOrEqual(0);
  return index;
}

// Reads every page of the current Carryover search and returns the row count and the sum of the Remaining
// amounts across all of them, in cents. Every row must contain the search term.
async function readAllMatchingRows(page: Page, term: string): Promise<{ count: number; cents: number; pages: number }> {
  const remainingIndex = await remainingColumnIndex(page);
  let count = 0;
  let cents = 0;
  for (let pageNo = 1; pageNo <= 500; pageNo++) {
    const rows = carryoverDataRows(page);
    await expect(rows.first(), `no Carryover rows shown on page ${pageNo}`).toBeVisible();
    const firstBefore = (await rows.first().innerText()).trim();
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const cells = rows.nth(i).getByRole('cell');
      expect(
        await cells.nth(0).innerText(),
        `row ${count + 1} (page ${pageNo}) does not match the search for "${term}"`,
      ).toContain(term);
      cents += toCents(await cells.nth(remainingIndex).innerText());
      count++;
    }

    const next = nextPageButton(page);
    if ((await next.count()) === 0 || !(await next.first().isEnabled())) {
      return { count, cents, pages: pageNo };
    }
    await next.first().click();
    await expect
      .poll(async () => (await carryoverDataRows(page).first().innerText()).trim(), {
        message: `page ${pageNo + 1} of the search for "${term}" did not load`,
      })
      .not.toBe(firstBefore);
  }
  throw new Error(`the search for "${term}" matched more than 500 pages; stopping`);
}

// Assumption: "display date" means the date cell holds only the date, as YYYY-MM-DD or M/D/YYYY.
// Returns the date as YYYY-MM-DD, or null when the text is not a date in either form.
function displayDateToIso(text: string): string | null {
  const t = text.trim();
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const us = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  }
  return null;
}

// Assumption: "today" is the calendar date in Eastern time (America/New_York), the time zone the PAM
// schedules use. The window is the last 30 calendar days ending today, oldest first.
function easternToday(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

function expectedLast30Days(): string[] {
  const { year, month, day } = easternToday();
  const days: string[] = [];
  for (let back = 29; back >= 0; back--) {
    days.push(new Date(Date.UTC(year, month - 1, day - back)).toISOString().slice(0, 10));
  }
  return days;
}

// AC-1: SF-425 Alerts shows a review alert trend chart for the last 30 days.

// Assumption: the chart has one count per day for the last 30 days ending today (Eastern time), so its
// underlying table must list exactly those 30 dates, oldest first, each with a whole-number count of
// SF-425 review alerts.
test('AC-1: SF-425 Alerts shows a review alert trend chart with a daily count for each of the last 30 days', async ({ page }) => {
  await openReportFromLanding(page, 'SF-425 Alerts');
  await expect(
    reviewAlertTrendChart(page),
    'the review alert trend chart is not shown on SF-425 Alerts',
  ).toBeVisible();
  await expect(reviewAlertTrendTable(page), 'the review alert trend daily table is not shown').toBeVisible();

  const rows = reviewAlertTrendRows(page);
  await expect(rows, 'the review alert trend chart does not have exactly 30 daily rows').toHaveCount(30);

  const expectedDays = expectedLast30Days();
  for (let i = 0; i < 30; i++) {
    const cells = rows.nth(i).getByRole('cell');
    const dateText = (await cells.nth(0).innerText()).trim();
    expect(
      displayDateToIso(dateText),
      `day ${i + 1} is "${dateText}"; expected ${expectedDays[i]} (last 30 days ending today, Eastern time)`,
    ).toBe(expectedDays[i]);

    const countText = (await cells.nth(1).innerText()).trim();
    expect(/^\d+$/.test(countText), `day ${i + 1} (${expectedDays[i]}) has no whole-number count: "${countText}"`).toBe(true);
  }
});

// Assumption: the chart says it covers the last 30 days, in a title, caption or axis label on the page.
test('AC-1: the review alert trend chart is labelled as covering the last 30 days', async ({ page }) => {
  await openReportFromLanding(page, 'SF-425 Alerts');
  await expect(
    reviewAlertTrendChart(page),
    'the review alert trend chart is not shown on SF-425 Alerts',
  ).toBeVisible();
  await expect(
    page.getByText(/last 30 days/i).first(),
    'the review alert trend chart does not say it covers the last 30 days',
  ).toBeVisible();
});

// AC-2: Carryover shows a total remaining amount tile that follows the current filters.

test('AC-2: Carryover shows a "Total Remaining" tile with a dollar amount', async ({ page }) => {
  await openReportFromLanding(page, 'Carryover');
  const tile = totalRemainingTile(page);
  await expect(tile, 'the "Total Remaining" tile is not shown on Carryover').toBeVisible();
  const amount = parseAmount(await tile.innerText());
  expect(Number.isFinite(amount), 'the "Total Remaining" tile does not show a finite dollar amount').toBe(true);
});

// Assumption: nValidate seeds carryover rows that match PAM12_CARRYOVER_SEARCH and span more than one page.
// The expected total is the seeded sum, so the test checks the tile against controlled data, not against
// whatever rows happen to exist. The tile must equal the sum over every page of the search, not only the rows
// on the first page.
test('AC-2: the total remaining tile equals the sum of the remaining amounts across every page of the search', async ({ page }) => {
  const term = process.env.PAM12_CARRYOVER_SEARCH ?? '';
  const seededTotal = process.env.PAM12_CARRYOVER_SEARCH_TOTAL ?? '';
  expect(term, 'PAM12_CARRYOVER_SEARCH is not set to the seeded search term').not.toBe('');
  expect(seededTotal, 'PAM12_CARRYOVER_SEARCH_TOTAL is not a dollar amount such as "1234.56"').toMatch(/^\d+(\.\d{1,2})?$/);
  const seededCents = Math.round(Number(seededTotal) * 100);

  await openReportFromLanding(page, 'Carryover');
  const tile = totalRemainingTile(page);
  await expect(tile, 'the "Total Remaining" tile is not shown on Carryover').toBeVisible();

  await carryoverSearchBox(page).fill(term);
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  const matches = await readAllMatchingRows(page, term);
  expect(matches.count, `the search for "${term}" returned no rows`).toBeGreaterThan(0);
  expect(
    matches.cents,
    `the Remaining amounts of the ${matches.count} rows across ${matches.pages} page(s) do not add up to the seeded total`,
  ).toBe(seededCents);

  await expect
    .poll(async () => toCents(await tile.innerText()), {
      message: `the "Total Remaining" tile is not the sum of the ${matches.count} remaining amounts for the search`,
    })
    .toBe(matches.cents);
});

// Negative case: a search that matches no carryover row must bring the tile to $0, so the tile moves
// with the filter and does not stay on the unfiltered total.
test('AC-2: a search with no matching carryover rows sets the "Total Remaining" tile to $0', async ({ page }) => {
  await openReportFromLanding(page, 'Carryover');
  const tile = totalRemainingTile(page);
  await expect(tile, 'the "Total Remaining" tile is not shown on Carryover').toBeVisible();

  await carryoverSearchBox(page).fill('PAM-NO-MATCH-PAM12-carryover-7c1e');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  await expect
    .poll(async () => toCents(await tile.innerText()), {
      message: 'the "Total Remaining" tile is not $0 after a search with no matches',
    })
    .toBe(0);
});

// AC-3: /reports lists every report with a link and loads in under 2 seconds on production volume.

// Assumption: the expected catalog above is authoritative. The /reports list must hold exactly that many
// items, and their link names must match it exactly: no missing report, no extra report, no duplicate.
test('AC-3: /reports lists every report in the catalog once, each with a link and a one-line description', async ({ page }) => {
  await page.goto('/reports');
  await expectReportsLandingShown(page);

  const main = reportsMain(page);
  const reportItems = main.getByRole('listitem').filter({ has: main.getByRole('link') });
  await expect(
    reportItems,
    `/reports does not list exactly ${EXPECTED_REPORTS.length} reports`,
  ).toHaveCount(EXPECTED_REPORTS.length);

  const listedNames = (await reportItems.getByRole('link').allInnerTexts()).map((t) => t.trim()).sort();
  expect(listedNames, '/reports does not list exactly the report catalog').toEqual([...EXPECTED_REPORTS].sort());

  for (const name of EXPECTED_REPORTS) {
    const item = reportItems.filter({ has: main.getByRole('link', { name, exact: true }) });
    await expect(item, `"${name}" is not listed exactly once with its link`).toHaveCount(1);

    const link = item.getByRole('link', { name, exact: true });
    const href = await link.getAttribute('href');
    expect(href, `"${name}" has no link destination`).not.toBeNull();
    expect(href!.trim(), `"${name}" link has an empty destination`).not.toBe('');
    expect(href!.trim(), `"${name}" link points to "#"`).not.toBe('#');
    expect(new URL(href!, page.url()).pathname, `"${name}" link points back to /reports`).not.toBe('/reports');

    const lines = (await item.innerText())
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    expect(lines.length, `"${name}" has no one-line description under its name`).toBe(2);
    expect(lines[0], `"${name}" name line is wrong`).toBe(name);
    expect(lines[1].length, `"${name}" description is empty`).toBeGreaterThan(0);
  }
});

// Assumption: "loads" means the Reports heading and every report link are visible; the time runs from the
// start of the navigation. The story gives production volume (40,000 grants, 27,000 contacts, 300,000
// assignments, 100,000 SF-425 reports, 180,000 alerts), so this test runs only when nValidate sets
// PAM12_DATASET_PROFILE to "production-volume" on that dataset. The setup and timing are recorded on the test.
test('AC-3: /reports loads in under 2 seconds on production volume', async ({ page }) => {
  const profile = process.env.PAM12_DATASET_PROFILE ?? '';
  expect(
    profile,
    'PAM12_DATASET_PROFILE must be "production-volume": the 2 second limit only applies to production volume',
  ).toBe('production-volume');

  const setup = {
    profile,
    grants: 40000,
    contacts: 27000,
    assignments: 300000,
    sf425Reports: 100000,
    alerts: 180000,
  };

  const started = Date.now();
  await page.goto('/reports');
  await expectReportsLandingShown(page);
  const links = reportsMain(page).getByRole('listitem').getByRole('link');
  await expect(links, `/reports does not list all ${EXPECTED_REPORTS.length} reports`).toHaveCount(EXPECTED_REPORTS.length);
  await expect(links.first()).toBeVisible();
  const elapsed = Date.now() - started;

  await test.info().attach('reports-load-timing', {
    body: JSON.stringify({ ...setup, elapsedMs: elapsed, limitMs: 2000 }, null, 2),
    contentType: 'application/json',
  });
  expect(elapsed, `/reports took ${elapsed} ms to load on ${profile}; the limit is 2000 ms`).toBeLessThan(2000);
});

// Assumption: a report run is a fetch, XHR or document request that the report's own page makes and the
// landing page does not. This is measured against the app's real requests: the test opens the Carryover report
// from the landing page and records what it requests. Requests every page makes (measured on "/", the Home page)
// are excluded, so shared navigation data is not counted as a report run. The landing page must not make any
// of the report's run requests, whatever their path.
test('AC-3: /reports does not run any report', async ({ page }) => {
  let tracked: string[] = [];
  page.on('request', (request) => {
    const type = request.resourceType();
    if (type === 'fetch' || type === 'xhr' || type === 'document') {
      tracked.push(new URL(request.url()).pathname);
    }
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const homeRequests = new Set(tracked);
  tracked = [];

  await page.goto('/reports');
  await expectReportsLandingShown(page);
  await expect(
    reportsMain(page).getByRole('link', { name: 'Carryover', exact: true }),
    'the "Carryover" report link is not shown on /reports',
  ).toBeVisible();
  await page.waitForLoadState('networkidle');
  const landingRequests = [...tracked];
  tracked = [];

  await reportsMain(page).getByRole('link', { name: 'Carryover', exact: true }).click();
  await expect(page, 'the Carryover report did not open').not.toHaveURL(/\/reports\/?$/);
  await page.waitForLoadState('networkidle');
  const reportRequests = [...tracked];

  const runPaths = new Set(reportRequests.filter((path) => !homeRequests.has(path)));
  expect(runPaths.size, 'the Carryover report made no requests, so there is no run request to check against').toBeGreaterThan(0);

  const landingRunRequests = landingRequests.filter((path) => path !== '/reports' && runPaths.has(path));
  expect(landingRunRequests, `/reports made report run requests: ${landingRunRequests.join(', ')}`).toEqual([]);
});
