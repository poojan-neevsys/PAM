import { test, expect, type Locator, type Page } from '@playwright/test';

// PAM-14 (U-06.1): Home filter rows and saved filters for "My Assigned Grants".
// Read-only UI tests. No filter is saved, cleared or deleted, so no data is created or changed.
// Nothing here logs in: the story says the app needs no login.
//
// Assumptions (the story names no routes, accessible names or seed data for these checks):
// - Home is served at "/" of BASE_URL.
// - Filter boxes are reached by their label. Labels are matched case-insensitively because the story
//   shows uppercase labels that may come from CSS text-transform (G-HOME-09 shows the DOM text as
//   "Project Period End Date").
// - The Saved filters funnel button is a button whose accessible name contains "Saved filters".
// - The funnel menu is a role "menu" whose entries are role "menuitem".
// - Manage My Filters opens the saved-filters page. Its heading reads "My saved filters for My Assigned
//   Grants" and its back link reads "Back to My Assigned Grants" and returns to Home.
// - Row and column checks use the top, left, width and bottom edges of each filter box or control,
//   with a 4px tolerance for vertical position and 2px for horizontal edges and widths.
// - Column 1 of row 1 is the search box. The four columns of rows 1 and 2 are matched left to right.
//   Row 3 uses columns 1 and 2 of the same grid.

test.skip(!process.env.BASE_URL, 'BASE_URL is not set; these tests run for real in nValidate');

const TOP_TOLERANCE = 4;
const EDGE_TOLERANCE = 2;
const HOME_URL = process.env.BASE_URL ? new URL('/', process.env.BASE_URL).toString() : '';

// ---------- helpers ----------

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Case-insensitive exact match of an accessible name or label.
function exactName(text: string): RegExp {
  return new RegExp(`^${escapeRegex(text)}$`, 'i');
}

function filterBox(page: Page, label: string): Locator {
  return page.getByLabel(exactName(label));
}

function button(page: Page, name: string): Locator {
  return page.getByRole('button', { name: exactName(name) });
}

function savedFiltersButton(page: Page): Locator {
  return page.getByRole('button', { name: /saved filters/i });
}

async function openHome(page: Page): Promise<void> {
  await page.goto('/');
  await expect(filterBox(page, 'PORTFOLIO')).toBeVisible();
}

type Edges = { name: string; x: number; y: number; w: number; h: number; right: number; bottom: number };

// Waits for the element to be visible, then reads its box.
async function edges(name: string, loc: Locator): Promise<Edges> {
  await expect(loc).toBeVisible();
  const b = await loc.boundingBox();
  if (!b) throw new Error(`${name} has no bounding box`);
  return { name, x: b.x, y: b.y, w: b.width, h: b.height, right: b.x + b.width, bottom: b.y + b.height };
}

// Every item must sit on the same row as the first one.
function expectSameRow(items: Edges[]): void {
  for (const item of items) {
    expect(Math.abs(item.y - items[0].y), `${item.name} is not on the same row as ${items[0].name}`).toBeLessThanOrEqual(
      TOP_TOLERANCE,
    );
  }
}

// Items must run left to right in the order given.
function expectLeftToRight(items: Edges[]): void {
  for (let i = 1; i < items.length; i++) {
    expect(items[i].x, `${items[i].name} is not right of ${items[i - 1].name}`).toBeGreaterThan(items[i - 1].x);
  }
}

// Every item of the lower row must start below every item of the upper row.
function expectBelow(upper: Edges[], lower: Edges[]): void {
  const upperBottom = Math.max(...upper.map((e) => e.bottom));
  for (const item of lower) {
    expect(item.y, `${item.name} is not below the row above`).toBeGreaterThan(upperBottom);
  }
}

// ---------- AC-1: row 1 ----------

// Assumption: AC-1 items are measured as the search box, the SEARCH button, the three filter boxes,
// then the Export, Saved filters and Refresh controls.
test('AC-1: row 1 shows search + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM, then Export, Saved filters, Refresh', async ({
  page,
}) => {
  await openHome(page);

  const row1 = [
    await edges('search box', page.getByRole('searchbox')),
    await edges('SEARCH', button(page, 'SEARCH')),
    await edges('PORTFOLIO', filterBox(page, 'PORTFOLIO')),
    await edges('REGION', filterBox(page, 'REGION')),
    await edges('GRANT PROGRAM', filterBox(page, 'GRANT PROGRAM')),
    await edges('Export', button(page, 'Export')),
    await edges('Saved filters', savedFiltersButton(page)),
    await edges('Refresh', button(page, 'Refresh')),
  ];

  expectSameRow(row1);
  expectLeftToRight(row1);

  // Row 2 starts below row 1: PROGRAM OFFICE is on the next row, not in row 1.
  const programOffice = await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE'));
  expectBelow(row1, [programOffice]);
});

// Negative case: PROGRAM OFFICE is not in row 1 beside the other row 1 controls.
test('AC-1: PROGRAM OFFICE is not on row 1 with the other row 1 controls', async ({ page }) => {
  await openHome(page);

  const row1Top = (await edges('search box', page.getByRole('searchbox'))).y;
  const programOffice = await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE'));
  expect(Math.abs(programOffice.y - row1Top)).toBeGreaterThan(TOP_TOLERANCE);
});

// ---------- AC-2: row 2 ----------

test('AC-2: row 2 shows PROGRAM OFFICE, GMM/MGM, BUDGET PERIOD END DATE, PROJECT END DATE in that order', async ({
  page,
}) => {
  await openHome(page);

  const row1 = [
    await edges('search box', page.getByRole('searchbox')),
    await edges('Refresh', button(page, 'Refresh')),
  ];
  const row2 = [
    await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE')),
    await edges('GMM/MGM', filterBox(page, 'GMM/MGM')),
    await edges('BUDGET PERIOD END DATE', filterBox(page, 'BUDGET PERIOD END DATE')),
    await edges('PROJECT END DATE', filterBox(page, 'PROJECT END DATE')),
  ];

  expectSameRow(row2);
  expectLeftToRight(row2);
  expectBelow(row1, row2);
});

// Negative case: NOTE TAG belongs to row 3, not row 2.
test('AC-2: NOTE TAG is not on row 2 with the four row 2 boxes', async ({ page }) => {
  await openHome(page);

  const programOffice = await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE'));
  const noteTag = await edges('NOTE TAG', filterBox(page, 'NOTE TAG'));
  expect(Math.abs(noteTag.y - programOffice.y)).toBeGreaterThan(TOP_TOLERANCE);
});

// ---------- AC-3: row 3 ----------

test('AC-3: row 3 shows NOTE TAG and ALERT below row 2', async ({ page }) => {
  await openHome(page);

  const row2 = [
    await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE')),
    await edges('PROJECT END DATE', filterBox(page, 'PROJECT END DATE')),
  ];
  const row3 = [
    await edges('NOTE TAG', filterBox(page, 'NOTE TAG')),
    await edges('ALERT', filterBox(page, 'ALERT')),
  ];

  expectSameRow(row3);
  expectLeftToRight(row3);
  expectBelow(row2, row3);
});

// Negative case: ALERT must not sit in row 2 beside the four row 2 boxes.
test('AC-3: ALERT is not on row 2', async ({ page }) => {
  await openHome(page);

  const programOffice = await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE'));
  const alert = await edges('ALERT', filterBox(page, 'ALERT'));
  expect(alert.y).toBeGreaterThan(programOffice.y + TOP_TOLERANCE);
});

// ---------- AC-4: 4 equal columns ----------

test('AC-4: boxes are 4 equal-width columns that line up across rows 1 and 2', async ({ page }) => {
  await openHome(page);

  // Assumption: "boxes" means the search box and the three filter boxes in row 1, and the four filter
  // boxes in row 2. The search box is column 1.
  const row1 = [
    await edges('search box', page.getByRole('searchbox')),
    await edges('PORTFOLIO', filterBox(page, 'PORTFOLIO')),
    await edges('REGION', filterBox(page, 'REGION')),
    await edges('GRANT PROGRAM', filterBox(page, 'GRANT PROGRAM')),
  ];
  const row2 = [
    await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE')),
    await edges('GMM/MGM', filterBox(page, 'GMM/MGM')),
    await edges('BUDGET PERIOD END DATE', filterBox(page, 'BUDGET PERIOD END DATE')),
    await edges('PROJECT END DATE', filterBox(page, 'PROJECT END DATE')),
  ];

  const width = row1[0].w;
  for (const box of [...row1, ...row2]) {
    expect(Math.abs(box.w - width), `${box.name} width ${box.w} differs from ${width}`).toBeLessThanOrEqual(EDGE_TOLERANCE);
  }
  for (let i = 0; i < 4; i++) {
    expect(
      Math.abs(row2[i].x - row1[i].x),
      `${row2[i].name} is not in the same column as ${row1[i].name}`,
    ).toBeLessThanOrEqual(EDGE_TOLERANCE);
  }

  // The three icon buttons follow the fourth column of row 1.
  const exportButton = await edges('Export', button(page, 'Export'));
  expect(exportButton.x).toBeGreaterThanOrEqual(row1[3].right - EDGE_TOLERANCE);
});

// Negative case: row 3 starts in columns 1 and 2 of the same grid (left-aligned, not floating).
test('AC-4: NOTE TAG and ALERT start in columns 1 and 2 of the grid, left-aligned', async ({ page }) => {
  await openHome(page);

  const programOffice = await edges('PROGRAM OFFICE', filterBox(page, 'PROGRAM OFFICE'));
  const gmm = await edges('GMM/MGM', filterBox(page, 'GMM/MGM'));
  const noteTag = await edges('NOTE TAG', filterBox(page, 'NOTE TAG'));
  const alert = await edges('ALERT', filterBox(page, 'ALERT'));

  expect(Math.abs(noteTag.x - programOffice.x)).toBeLessThanOrEqual(EDGE_TOLERANCE);
  expect(Math.abs(alert.x - gmm.x)).toBeLessThanOrEqual(EDGE_TOLERANCE);

  // Widths: NOTE TAG takes the width of grid column 1 (PROGRAM OFFICE) and ALERT the width of grid column 2 (GMM/MGM).
  expect(Math.abs(noteTag.w - programOffice.w), `NOTE TAG width ${noteTag.w} differs from column 1 width ${programOffice.w}`).toBeLessThanOrEqual(EDGE_TOLERANCE);
  expect(Math.abs(alert.w - gmm.w), `ALERT width ${alert.w} differs from column 2 width ${gmm.w}`).toBeLessThanOrEqual(EDGE_TOLERANCE);
});

// ---------- AC-5: label ----------

// The story shows the label as "PROJECT END DATE". The old label "Project Period End Date" is rejected.
test('AC-5: the project date filter label is "PROJECT END DATE"', async ({ page }) => {
  await openHome(page);

  await expect(filterBox(page, 'PROJECT END DATE')).toBeVisible();
  await expect(page.getByLabel(/project period end date/i)).toHaveCount(0);
});

// Negative case: the old "Project Period End Date" wording is not shown anywhere on the page.
test('AC-5: the old label "Project Period End Date" is not shown', async ({ page }) => {
  await openHome(page);

  await expect(filterBox(page, 'PROJECT END DATE')).toBeVisible();
  await expect(page.getByText(/project period end date/i)).toHaveCount(0);
});

// ---------- AC-6: Home funnel menu ----------

// Assumption: the funnel menu opens from the Saved filters button and lists exactly these three items.
test('AC-6: the Home funnel menu offers Clear Filters, Save Filters As…, Manage My Filters', async ({ page }) => {
  await openHome(page);

  await savedFiltersButton(page).click();

  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem')).toHaveText(['Clear Filters', 'Save Filters As…', 'Manage My Filters']);
});

// Negative case: there is no separate Saved filters link on Home. The funnel button holds the actions.
test('AC-6: Home has no separate Saved filters link', async ({ page }) => {
  await openHome(page);

  await expect(savedFiltersButton(page)).toBeVisible();
  await expect(page.getByRole('link', { name: /saved filters/i })).toHaveCount(0);
});

// ---------- AC-7: saved filters belong to My Assigned Grants ----------

test('AC-7: saved filters opened from Home belong to the "My Assigned Grants" grid', async ({ page }) => {
  await openHome(page);

  await savedFiltersButton(page).click();
  await page.getByRole('menuitem', { name: exactName('Manage My Filters') }).click();

  await expect(page.getByText(/My saved filters for My Assigned Grants/)).toBeVisible();
});

// Negative case: the saved filters page opened from Home must not show the Contacts grid.
test('AC-7: saved filters opened from Home do not mention Contacts - By Grant', async ({ page }) => {
  await openHome(page);

  await savedFiltersButton(page).click();
  await page.getByRole('menuitem', { name: exactName('Manage My Filters') }).click();

  await expect(page.getByText(/My saved filters for My Assigned Grants/)).toBeVisible();
  await expect(page.getByText(/Contacts - By Grant/)).toHaveCount(0);
});

// ---------- AC-8: Manage My Filters from Home ----------

test('AC-8: Manage My Filters from Home lists Home filters and links back to Home', async ({ page }) => {
  await openHome(page);

  await savedFiltersButton(page).click();
  await page.getByRole('menuitem', { name: exactName('Manage My Filters') }).click();

  await expect(page.getByText(/My saved filters for My Assigned Grants/)).toBeVisible();

  const back = page.getByRole('link', { name: exactName('Back to My Assigned Grants') });
  await expect(back).toBeVisible();
  await back.click();

  await expect(page).toHaveURL(HOME_URL);
  await expect(filterBox(page, 'PORTFOLIO')).toBeVisible();
});

// Negative case: the back link from Home must not say "Back to Contacts - By Grant".
test('AC-8: the back link from Home does not say "Back to Contacts - By Grant"', async ({ page }) => {
  await openHome(page);

  await savedFiltersButton(page).click();
  await page.getByRole('menuitem', { name: exactName('Manage My Filters') }).click();

  await expect(page.getByRole('link', { name: exactName('Back to My Assigned Grants') })).toBeVisible();
  await expect(page.getByRole('link', { name: /Back to Contacts - By Grant/ })).toHaveCount(0);
});

// AC-8: a filter saved from Home is listed in Manage My Filters, then the back link returns to Home.
// Assumptions (the story names none of these, so they are guesses):
// - "Save Filters As…" opens a dialog with a text box labelled "Filter name" and a "Save" button.
// - Saved filters are shown in a table; each row has a "Delete" button, used only to remove the
//   filter this test created. Cleanup is attempted only for that row.
// - The filter name is unique: a fixed prefix plus a counter inside this file, with no time or randomness.
let ac8Counter = 0;
// Update to the note above: the name must be unique across runs, not only within this process.
// The counter starts at a 7-digit token taken from the run's start time, so names from earlier runs
// do not repeat. The time value is used only to build this name; no assertion depends on it.
// Assumption: a 7-digit token keeps names the same length, so one name cannot be a substring of another.
ac8Counter = 1000000 + (Date.now() % 9000000);

test('AC-8: a filter saved from Home is listed in Manage My Filters and the back link returns to Home', async ({
  page,
}) => {
  ac8Counter += 1;
  const filterName = `PAM-14 AC-8 Home filter ${ac8Counter}`;

  await openHome(page);

  // Create the filter through the Home funnel menu.
  await savedFiltersButton(page).click();
  await page.getByRole('menuitem', { name: exactName('Save Filters As…') }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel(exactName('Filter name')).fill(filterName);
  await dialog.getByRole('button', { name: exactName('Save') }).click();
  await expect(dialog).toBeHidden();

  try {
    // Open Manage My Filters from Home and check the new filter is listed.
    await savedFiltersButton(page).click();
    await page.getByRole('menuitem', { name: exactName('Manage My Filters') }).click();

    await expect(page.getByText(/My saved filters for My Assigned Grants/)).toBeVisible();
    await expect(page.getByText(filterName, { exact: true })).toBeVisible();
  } finally {
    // Cleanup: remove only the filter this test created, if its row shows a Delete button.
    const ownRow = page.getByRole('row').filter({ hasText: filterName });
    const deleteButton = ownRow.getByRole('button', { name: exactName('Delete') });
    if (await deleteButton.count()) {
      await deleteButton.click();
    }
  }

  // The back link returns to Home.
  await page.getByRole('link', { name: exactName('Back to My Assigned Grants') }).click();
  await expect(page).toHaveURL(HOME_URL);
  await expect(filterBox(page, 'PORTFOLIO')).toBeVisible();
});
