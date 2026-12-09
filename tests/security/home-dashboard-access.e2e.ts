// Home dashboard with Assigned Work, Quick Links and Alert Metrics.
// Focus: who may do what, ownership of the counts and tables, and injection-shaped search input.
//
// Assumptions (the story does not name these, so they are stated here):
// - The app needs no login (testLogin "none"). Any visitor with no session is the allowed role,
//   and the Home dashboard is served at "/".
// - The story names no roles other than the logged-in user, no refusal status and no refusal
//   message. So tests for missing login, wrong role and another user's data cannot assert a
//   status or message from the story. No test invents one. This gap is reported in the summary.
// - "Assigned to you" is checked through the info line count: the grants table, the alert totals
//   and the search results must agree with the X in "based on the X Grants that have been assigned to you."
// - The keyword search (searchbox or textbox named "search", with a "Search" button) is the only
//   free-text input on the dashboard.
// - Tests are read-only. They create nothing, change nothing and delete nothing. They never click
//   "Add PAM Note to Selected Grants", "Export", "Refresh" or any Quick Links target, because those
//   write data or call outside services. Only "/" and the search box are used.

import { test, expect, type Locator, type Page } from '@playwright/test';

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const SQL_INJECTION = "' OR 1=1 --";
const SCRIPT_INJECTION = '<script>window.__home_access_xss = 1;</script>';
// A fixed keyword that no assigned grant is expected to contain.
const NO_MATCH_KEYWORD = 'PAM-NO-MATCH-HOME-ACCESS-5c1e';
const SIGN_IN_PATTERN = /^(log ?in|sign ?in)$/i;
const INFO_LINE = /The metrics below are based on the (\d+) Grants that have been assigned to you\./;
const QUICK_LINKS = ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov'];

function paymentsTable(page: Page): Locator {
  return page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Request ID', exact: true }) });
}

function grantsTable(page: Page): Locator {
  return page
    .getByRole('table')
    .filter({ has: page.getByRole('columnheader', { name: 'Project Period End Date', exact: true }) });
}

function dataRows(page: Page, table: Locator): Locator {
  return table.getByRole('row').filter({ has: page.getByRole('cell') });
}

function searchBox(page: Page): Locator {
  return page.getByRole('searchbox').or(page.getByRole('textbox', { name: /search/i })).first();
}

function searchButton(page: Page): Locator {
  return page.getByRole('button', { name: 'Search', exact: true }).first();
}

async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Home', exact: true })
      .or(page.getByText('Home', { exact: true }))
      .first(),
    'the "Home" title is not shown',
  ).toBeVisible();
}

// The dashboard must not ask a visitor to sign in, because the app needs no login.
async function expectNoSignInPrompt(page: Page): Promise<void> {
  await expect(
    page.getByRole('button', { name: SIGN_IN_PATTERN })
      .or(page.getByRole('link', { name: SIGN_IN_PATTERN })),
    'a sign-in prompt is shown on the Home dashboard',
  ).toHaveCount(0);
}

// Reads X from "The metrics below are based on the X Grants that have been assigned to you."
async function assignedGrantCount(page: Page): Promise<number> {
  const text = await page.locator('body').innerText();
  const match = text.match(INFO_LINE);
  expect(match, 'the info line "The metrics below are based on the X Grants that have been assigned to you." is not shown').not.toBeNull();
  return Number(match![1]);
}

// Number of grant rows in "My Assigned Grants". The "No items available" state counts as 0.
async function grantRowCount(page: Page): Promise<number> {
  const table = grantsTable(page);
  await expect(table, 'the "My Assigned Grants" table is not shown').toBeVisible();
  const emptyState = await page.getByText('No items available', { exact: true }).count();
  if (emptyState > 0) return 0;
  return await dataRows(page, table).count();
}

// Every "Grants with Alerts" total on the page, in reading order.
async function alertTotals(page: Page): Promise<number[]> {
  const text = await page.locator('body').innerText();
  return [...text.matchAll(/Grants with Alerts\s*:?\s*(\d+)/g)].map((m) => Number(m[1]));
}

test.describe('Home dashboard: access, ownership and injection-shaped input', () => {
  test('AC-1: an anonymous visitor reaches the Home dashboard with no sign-in prompt', async ({ page }) => {
    // Assumption: testLogin is "none", so the allowed role is any visitor with no session.
    await openHome(page);
    await expectNoSignInPrompt(page);
  });

  test('AC-2: the payment requests table is shown without a sign-in prompt and holds at most 3 requests', async ({ page }) => {
    // Assumption: "3 most recent" is a cap of 3 rows. The ownership of the rows is checked in AC-7.
    await openHome(page);
    await expectNoSignInPrompt(page);
    const table = paymentsTable(page);
    await expect(table, 'the "My Assigned Payment Requests" table is not shown').toBeVisible();
    const count = await dataRows(page, table).count();
    expect(count, `the payment requests table shows ${count} requests, more than the 3 most recent`).toBeLessThanOrEqual(3);
  });

  test('AC-2: Request ID links and the See All link stay on the application origin', async ({ page }) => {
    // Assumption: Request ID links and "See All" point to pages of the same application, not to
    // another host. Relative hrefs resolve against BASE_URL. No link is clicked.
    await openHome(page);
    const base = new URL(process.env.BASE_URL as string);
    const table = paymentsTable(page);
    const rows = dataRows(page, table);
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const href = await rows.nth(i).getByRole('link').first().getAttribute('href');
      expect(href, `Request ID link in row ${i + 1} has no href`).not.toBeNull();
      expect(new URL(href as string, base).origin, `Request ID link in row ${i + 1} leaves the application`).toBe(base.origin);
    }
    const seeAll = page.getByRole('link', { name: 'See All', exact: true });
    await expect(seeAll, 'the "See All" link is not shown').toBeVisible();
    const seeAllHref = await seeAll.getAttribute('href');
    expect(seeAllHref, '"See All" has no href').not.toBeNull();
    expect(new URL(seeAllHref as string, base).origin, '"See All" leaves the application').toBe(base.origin);
  });

  test('AC-3: keyword search stores an SQL-injection value as plain text, shows no SQL error and returns no more than the assigned grants', async ({ page }) => {
    // Assumption: a keyword search only narrows the grants assigned to the user. The injected value
    // must not widen the result beyond the assigned count from the info line.
    const serverErrors: number[] = [];
    let dialogs = 0;
    page.on('response', (response) => {
      if (response.status() >= 500) serverErrors.push(response.status());
    });
    page.on('dialog', async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });

    await openHome(page);
    const assigned = await assignedGrantCount(page);

    const box = searchBox(page);
    await box.fill(SQL_INJECTION);
    await expect(box, 'the search box did not keep the injection value as typed').toHaveValue(SQL_INJECTION);
    await searchButton(page).click();
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByText(/SQLSTATE|syntax error|ORA-\d+|stack trace/i),
      'a database or stack-trace error is shown after the injection search',
    ).toHaveCount(0);
    expect(serverErrors, 'no 5xx responses expected').toEqual([]);
    expect(dialogs, 'no script dialog expected').toBe(0);

    const shown = await grantRowCount(page);
    expect(
      shown,
      `the injection search shows ${shown} grants, more than the ${assigned} assigned to the user`,
    ).toBeLessThanOrEqual(assigned);
  });

  test('AC-3: keyword search stores a <script> value as plain text and does not run it', async ({ page }) => {
    let dialogs = 0;
    page.on('dialog', async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });

    await openHome(page);
    const box = searchBox(page);
    await box.fill(SCRIPT_INJECTION);
    await expect(box, 'the search box did not keep the <script> value as typed').toHaveValue(SCRIPT_INJECTION);
    await searchButton(page).click();
    await page.waitForLoadState('networkidle');

    const executed = await page.evaluate(
      () => (window as unknown as Record<string, unknown>).__home_access_xss,
    );
    expect(executed, 'the <script> value must not execute').toBeUndefined();
    expect(dialogs, 'no script dialog expected').toBe(0);
    await expect(
      page.locator('script').filter({ hasText: '__home_access_xss' }),
      'the <script> value was injected into the page as a script element',
    ).toHaveCount(0);
  });

  test('AC-4: a keyword that matches no assigned grant shows "No items available" and "0 selected"', async ({ page }) => {
    // Negative case for ownership: a value that matches no assigned grant returns no grant rows.
    await openHome(page);
    const box = searchBox(page);
    await box.fill(NO_MATCH_KEYWORD);
    await searchButton(page).click();
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByText('No items available', { exact: true }).first(),
      'the empty grants table does not show "No items available"',
    ).toBeVisible();
    await expect(
      page.getByText(/^\d+ selected$/).first(),
      'the empty grants table does not show "0 selected"',
    ).toHaveText('0 selected');
  });

  test('AC-5: every Quick Links link is an https link that opens in a new tab with rel noopener', async ({ page }) => {
    // Assumption: the external services are reached over https. The story says only "new tab",
    // so rel="noopener" is a security assumption added here. No link is clicked.
    await openHome(page);
    for (const name of QUICK_LINKS) {
      const link = page.getByRole('link', { name, exact: true });
      await expect(link, `the "${name}" Quick Links link is not shown`).toBeVisible();
      await expect(link, `the "${name}" link does not open in a new tab`).toHaveAttribute('target', '_blank');
      const href = await link.getAttribute('href');
      expect(href, `the "${name}" link has no href`).not.toBeNull();
      expect(new URL(href as string).protocol, `the "${name}" link is not an https link`).toBe('https:');
      const rel = (await link.getAttribute('rel')) ?? '';
      expect(rel, `the "${name}" link opens a new tab without rel="noopener"`).toMatch(/noopener/);
    }
  });

  test('AC-6: the three alert metric cards each show a "Grants with Alerts" total', async ({ page }) => {
    // Negative case for the card set: a missing card shows fewer than three totals.
    await openHome(page);
    await expect(
      page.getByText('Grants with Alerts', { exact: true }),
      'each of the Drawdowns, Amendments (PAA) and Submissions cards should show a "Grants with Alerts" total',
    ).toHaveCount(3);
    const totals = await alertTotals(page);
    expect(totals.length, 'the "Grants with Alerts" totals could not be read as whole numbers').toBe(3);
  });

  test('AC-7: the grants table lists exactly the assigned grants counted in the info line', async ({ page }) => {
    // Assumption: the grants table is not paginated, so every assigned grant is a row on the page.
    await openHome(page);
    const assigned = await assignedGrantCount(page);
    const shown = await grantRowCount(page);
    expect(shown, `the grants table shows ${shown} grants but the info line says ${assigned} are assigned`).toBe(assigned);
  });

  test('AC-7: every "Grants with Alerts" total is no greater than the assigned grant count', async ({ page }) => {
    // Assumption: each alert total counts grants assigned to the logged-in user, so it cannot
    // exceed the X in the info line. A total above X would mean another user's grants are counted.
    await openHome(page);
    const assigned = await assignedGrantCount(page);
    const totals = await alertTotals(page);
    expect(totals.length, 'no "Grants with Alerts" totals could be read').toBeGreaterThan(0);
    totals.forEach((total, index) => {
      expect(
        total,
        `alert card ${index + 1} counts ${total} grants with alerts, more than the ${assigned} assigned`,
      ).toBeLessThanOrEqual(assigned);
    });
  });
});
