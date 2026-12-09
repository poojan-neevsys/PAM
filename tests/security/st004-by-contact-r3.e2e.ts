// ST-004: View contacts By Contact with statistics (FR-CON-03) - round 3
// Focus: who may do what (ALL_USERS, no login) and the By Contact view's data rules.
//
// This file replaces the two earlier files in this folder for the same story. Those files
// cannot be edited under the file rules (existing lines may not change), so they are left as they are.
// The earlier injection tests are not carried over: ST-004 names no security requirement for
// injection-shaped input, and the app has not confirmed the control types of the filters.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The By Contact view is reached through a button, tab or link named "By Contact".
// - The Active / All toggle is a button, radio or tab named "Active" (or "Active contacts")
//   and "All" (or "All contacts"). The rendered name is not confirmed by the app.
// - The grid is a table or grid. Its first row holds the column headers. Data rows contain cells.
//   All rows fit on one page.
// - Each filter is labelled by its exact name (for example "Portfolio"). Not confirmed by the app.
// - The right rail is the smallest element that contains both "Contact Stats" and "Source System Breakdown".
// - Each stat is shown as its label followed by its number.
// - The story does not say which toggle state the stats use. They are compared with the All-mode grid.
// - Total Grantor Contacts counts the grid rows whose Contact Type starts with "Grantor".
//   Total Recipient Contacts counts the rows whose Contact Type starts with "Recipient".
// - The story gives no formula for the average, so only a numeric value is checked.
// - The donut legend has one label per Source value. Each label may be followed by a count or a percent.
//   The rail holds nothing else besides the heading, the stat lines and the legend.
// - AC-2 needs the dataset to hold at least one inactive contact. The test finds one from the grid:
//   a row that All lists and Active does not. The tests create, change and delete no data.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here.
//   No test checks whether edit controls are shown.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const COLUMNS = ["Name", "Phone", "Email", "Job Title", "Contact Type", "Organization", "Source"];

const FILTERS = [
  "Portfolio",
  "Region",
  "Grant Program",
  "Program Office",
  "Contact Type",
  "Recipient",
  "Organization",
  "Source",
];

const ACTIVE_TOGGLE = /^Active( contacts)?$/i;
const ALL_TOGGLE = /^All( contacts)?$/i;
const SIGN_IN = /^(log ?in|sign ?in)$/i;
const NON_LEGEND = /^(Contact Stats|Source System Breakdown|Total |Average )/i;

// Opens the Contacts page from the root page and switches to the By Contact view.
async function openByContactView(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await page
    .getByRole("button", { name: "By Contact", exact: true })
    .or(page.getByRole("tab", { name: "By Contact", exact: true }))
    .or(page.getByRole("link", { name: "By Contact", exact: true }))
    .first()
    .click();
  await expect(grid(page), "the By Contact grid must be shown").toBeVisible();
}

function grid(page: Page): Locator {
  return page.getByRole("table").or(page.getByRole("grid")).first();
}

// Data rows only. The header row has column headers and no cells.
function dataRows(page: Page): Locator {
  return grid(page)
    .getByRole("row")
    .filter({ has: page.locator('td, [role="cell"], [role="gridcell"]') });
}

function cellsOf(row: Locator): Locator {
  return row.locator('td, [role="cell"], [role="gridcell"]');
}

function norm(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

async function headerTexts(page: Page): Promise<string[]> {
  return (await grid(page).getByRole("columnheader").allInnerTexts()).map(norm);
}

// Matches the header exactly, or with a suffix in brackets (the story shows "Contact Type (Grantor or Recipient)").
function headerIs(header: string, column: string): boolean {
  return header === column || header.startsWith(`${column} (`);
}

async function columnValues(page: Page, column: string): Promise<string[]> {
  const index = (await headerTexts(page)).findIndex((h) => headerIs(h, column));
  expect(index, `column "${column}" must be in the grid header`).toBeGreaterThanOrEqual(0);
  const rows = dataRows(page);
  const count = await rows.count();
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    values.push(norm(await cellsOf(rows.nth(i)).nth(index).innerText()));
  }
  return values;
}

// One key per data row: its normalised text.
async function rowKeys(page: Page): Promise<string[]> {
  const rows = dataRows(page);
  const count = await rows.count();
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    keys.push(norm(await rows.nth(i).innerText()));
  }
  return keys;
}

function toggle(page: Page, name: RegExp): Locator {
  return page
    .getByRole("button", { name })
    .or(page.getByRole("radio", { name }))
    .or(page.getByRole("tab", { name }))
    .first();
}

// True when the control reports itself as selected (aria state, or a native checked box).
async function isSelected(control: Locator): Promise<boolean> {
  const pressed = await control.getAttribute("aria-pressed");
  const checked = await control.getAttribute("aria-checked");
  const selected = await control.getAttribute("aria-selected");
  if ([pressed, checked, selected].includes("true")) return true;
  return control
    .evaluate((el) => (el as unknown as { checked?: boolean }).checked === true)
    .catch(() => false);
}

async function expectSelected(control: Locator, label: string, selected: boolean): Promise<void> {
  await expect(async () => {
    expect(await isSelected(control), `${label} selected state`).toBe(selected);
  }).toPass();
}

// The right rail: the smallest element that holds both the stats and the donut.
function railOf(page: Page): Locator {
  return page
    .locator("aside, section, div")
    .filter({ hasText: "Contact Stats" })
    .filter({ hasText: "Source System Breakdown" })
    .last();
}

// The number shown after a stat label. Returns null when there is no number.
function statValue(railText: string, label: string): number | null {
  const match = railText.match(new RegExp(`${label}\\s*:?\\s*(\\d+(?:\\.\\d+)?)`));
  return match ? Number(match[1]) : null;
}

// Donut legend labels: the rail lines that are not headings or stat lines, with any trailing count or percent removed.
function legendLabels(railText: string): string[] {
  const labels: string[] = [];
  for (const raw of railText.split("\n")) {
    let line = norm(raw);
    if (!line || NON_LEGEND.test(line)) continue;
    for (;;) {
      const next = line.replace(/[\s:(]*[\d.,]+\s*%?\)?\s*$/, "").trim();
      if (next === line) break;
      line = next;
    }
    if (line) labels.push(line);
  }
  return labels;
}

test.describe("ST-004 By Contact view", () => {
  test("AC-1: an ALL_USERS member with no session reaches the By Contact grid with no sign-in prompt and no 401 or 403 response", async ({ page }) => {
    // Assumption: ALL_USERS with testLogin "none" means the view needs no login.
    // So a 401 or 403 from the app for this view is a failure.
    const origin = new URL(process.env.BASE_URL as string).origin;
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openByContactView(page);

    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: the By Contact grid shows every column named in the story", async ({ page }) => {
    await openByContactView(page);

    const headers = await headerTexts(page);
    for (const column of COLUMNS) {
      expect(
        headers.some((h) => headerIs(h, column)),
        `column "${column}" must be shown in the grid`,
      ).toBe(true);
    }
  });

  test("AC-1: the By Contact view shows every filter named in the story", async ({ page }) => {
    // Assumption: each filter is labelled by its exact name.
    await openByContactView(page);

    for (const filter of FILTERS) {
      await expect(
        page
          .getByLabel(filter, { exact: true })
          .or(page.getByRole("combobox", { name: filter, exact: true }))
          .first(),
        `filter "${filter}" must be shown`,
      ).toBeVisible();
    }
  });

  test("AC-2: the Active toggle hides the inactive contact that All lists, and the grid changes with the toggle", async ({ page }) => {
    // Assumption: the dataset has at least one inactive contact. It is found from the grid
    // as a row that All lists and Active does not.
    await openByContactView(page);
    const active = toggle(page, ACTIVE_TOGGLE);
    const all = toggle(page, ALL_TOGGLE);

    await all.click();
    await expectSelected(all, "All", true);
    await expectSelected(active, "Active", false);
    await expect(dataRows(page).first(), "All must list at least one contact").toBeVisible();
    const allKeys = await rowKeys(page);

    await active.click();
    await expectSelected(active, "Active", true);
    await expectSelected(all, "All", false);
    await expect(async () => {
      expect(
        (await rowKeys(page)).length,
        "Active must list fewer contacts than All",
      ).toBeLessThan(allKeys.length);
    }).toPass();
    const activeKeys = await rowKeys(page);

    const activeSet = new Set(activeKeys);
    const allSet = new Set(allKeys);
    const onlyInAll = allKeys.filter((key) => !activeSet.has(key));
    expect(
      onlyInAll.length,
      "the dataset must contain an inactive contact that All lists and Active hides",
    ).toBeGreaterThan(0);
    const inactive = onlyInAll[0];

    expect(activeKeys, "the inactive contact must not be listed in Active mode").not.toContain(inactive);
    for (const key of activeKeys) {
      expect(allSet.has(key), "every Active contact must also be listed in All").toBe(true);
    }

    await all.click();
    await expectSelected(all, "All", true);
    await expect(async () => {
      expect(await rowKeys(page), "All must list the inactive contact again").toContain(inactive);
    }).toPass();
  });

  test("AC-3: Contact Stats shows the three statistic labels", async ({ page }) => {
    await openByContactView(page);

    for (const label of ["Total Grantor Contacts", "Total Recipient Contacts", "Average Contacts per Recipient"]) {
      await expect(page.getByText(label, { exact: true }).first(), `"${label}" must be shown`).toBeVisible();
    }
  });

  test("AC-3: Contact Stats totals equal the grantor and recipient rows of the All-mode grid, and the average is a number", async ({ page }) => {
    // Assumption: the stats are compared with the All-mode grid, because the story gives no mode for them.
    await openByContactView(page);
    await toggle(page, ALL_TOGGLE).click();
    await expectSelected(toggle(page, ALL_TOGGLE), "All", true);
    await expect(dataRows(page).first(), "All must list at least one contact").toBeVisible();

    const types = await columnValues(page, "Contact Type");
    const grantorRows = types.filter((t) => /^Grantor/i.test(t)).length;
    const recipientRows = types.filter((t) => /^Recipient/i.test(t)).length;

    const rail = railOf(page);
    await expect(rail, "right rail with Contact Stats must be shown").toBeVisible();
    const railText = await rail.innerText();

    expect(
      statValue(railText, "Total Grantor Contacts"),
      "Total Grantor Contacts must equal the Grantor rows in the grid",
    ).toBe(grantorRows);
    expect(
      statValue(railText, "Total Recipient Contacts"),
      "Total Recipient Contacts must equal the Recipient rows in the grid",
    ).toBe(recipientRows);
    expect(
      statValue(railText, "Average Contacts per Recipient"),
      "Average Contacts per Recipient must be a number",
    ).not.toBeNull();
  });

  test("AC-3: the Source System Breakdown donut lists exactly the Source values in the All-mode grid", async ({ page }) => {
    // Assumption: the donut covers the All-mode contacts, and its legend labels are the Source values.
    await openByContactView(page);
    await toggle(page, ALL_TOGGLE).click();
    await expectSelected(toggle(page, ALL_TOGGLE), "All", true);
    await expect(dataRows(page).first(), "All must list at least one contact").toBeVisible();

    const gridSources = [...new Set(await columnValues(page, "Source"))]
      .filter((v) => v !== "")
      .sort();
    expect(gridSources.length, "the grid must show at least one Source value").toBeGreaterThan(0);

    const rail = railOf(page);
    await expect(
      rail.getByText("Source System Breakdown", { exact: true }).first(),
      "Source System Breakdown heading must be shown in the right rail",
    ).toBeVisible();
    await expect(
      rail.locator("svg, canvas").first(),
      "a donut chart must be drawn for Source System Breakdown",
    ).toBeVisible();

    const categories = [...new Set(legendLabels(await rail.innerText()))].sort();
    expect(categories.length, "the donut must show at least one category").toBeGreaterThan(0);

    for (const category of categories) {
      expect(gridSources, `donut category "${category}" must be a Source value in the grid`).toContain(category);
    }
    for (const source of gridSources) {
      expect(categories, `Source value "${source}" from the grid must appear in the donut`).toContain(source);
    }
  });
});
