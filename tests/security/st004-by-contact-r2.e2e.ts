// ST-004: View contacts By Contact with statistics (FR-CON-03) - round 2
// Focus: who may do what (ALL_USERS, no login) and the By Contact view's data rules.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The By Contact view is reached through a control named "By Contact".
// - The Active / All toggle is a button, radio or tab. Its accessible name is "Active" or "Active contacts",
//   and "All" or "All contacts" (the story says "Active / All contacts"; the rendered name is not confirmed).
// - The grid is a table or grid. Its first row is the header. Each data row has one cell per column, in header order,
//   with no checkbox column. All rows fit on one page.
// - The right rail is the smallest container that holds both "Contact Stats" and "Source System Breakdown".
// - Each stat is shown as its label followed by its number.
// - Total Grantor Contacts = number of All-mode rows whose Contact Type starts with "Grantor".
//   Total Recipient Contacts = same for "Recipient". The story gives no formula for the average, so only its number format is checked.
// - The donut covers the All-mode contacts. Its legend labels are the Source values, compared exactly after trimming.
// - AC-2 needs two contacts that already exist in the nValidate dataset: one active and one inactive. Their e-mail addresses
//   come from the environment variables ST004_ACTIVE_CONTACT_EMAIL and ST004_INACTIVE_CONTACT_EMAIL. The story names no way
//   to create contacts, so the tests create nothing, change nothing and delete nothing.
//   If either variable is unset, the AC-2 test skips with a message.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here. No test asserts whether edit controls are shown.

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

const ACTIVE_EMAIL = process.env.ST004_ACTIVE_CONTACT_EMAIL ?? "";
const INACTIVE_EMAIL = process.env.ST004_INACTIVE_CONTACT_EMAIL ?? "";
const FIXTURE_SKIP =
  "ST004_ACTIVE_CONTACT_EMAIL and ST004_INACTIVE_CONTACT_EMAIL are not set; AC-2 needs a known active and inactive contact";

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
  await expect(grid(page)).toBeVisible();
}

function grid(page: Page): Locator {
  return page.getByRole("table").or(page.getByRole("grid")).first();
}

// Data rows only: rows that contain cells (the header row has column headers only).
function dataRows(page: Page): Locator {
  return grid(page)
    .getByRole("row")
    .filter({ has: page.locator('[role="cell"], [role="gridcell"], td') });
}

function rowWith(page: Page, email: string): Locator {
  return dataRows(page).filter({ hasText: email }).first();
}

function cellsOf(row: Locator): Locator {
  return row.locator('[role="cell"], [role="gridcell"], td');
}

// Index of a column in the grid header. Matches the header text exactly or as a prefix
// (the story shows "Contact Type (Grantor or Recipient)").
async function columnIndex(page: Page, name: string): Promise<number> {
  const headers = (await grid(page).getByRole("columnheader").allInnerTexts()).map((t) => t.trim());
  const index = headers.findIndex((h) => h === name || h.startsWith(name));
  expect(index, `column "${name}" must be in the grid header`).toBeGreaterThanOrEqual(0);
  return index;
}

// Trimmed text of one column for every data row.
async function columnValues(page: Page, name: string): Promise<string[]> {
  const index = await columnIndex(page, name);
  const rows = dataRows(page);
  const count = await rows.count();
  const values: string[] = [];
  for (let i = 0; i < count; i++) {
    values.push((await cellsOf(rows.nth(i)).nth(index).innerText()).trim());
  }
  return values;
}

// The Active or All toggle control.
function toggle(page: Page, name: RegExp): Locator {
  return page
    .getByRole("button", { name })
    .or(page.getByRole("radio", { name }))
    .or(page.getByRole("tab", { name }))
    .first();
}

// True when the control reports itself as selected (aria state or native checked).
async function isSelected(control: Locator): Promise<boolean> {
  const pressed = await control.getAttribute("aria-pressed");
  const checked = await control.getAttribute("aria-checked");
  const selected = await control.getAttribute("aria-selected");
  if ([pressed, checked, selected].includes("true")) return true;
  return control.evaluate((el) => (el as { checked?: boolean }).checked === true).catch(() => false);
}

async function expectSelected(control: Locator, label: string, selected: boolean): Promise<void> {
  await expect(async () => {
    expect(await isSelected(control), `${label} selected state`).toBe(selected);
  }).toPass();
}

// The right rail: the smallest container that holds both the stats and the donut.
function railOf(page: Page): Locator {
  return page
    .locator("aside, section, div")
    .filter({ hasText: "Contact Stats" })
    .filter({ hasText: "Source System Breakdown" })
    .last();
}

// Value shown after a stat label, e.g. "Total Grantor Contacts 12" or with the number on the next line.
function statNumber(railText: string, label: string): number | null {
  const match = railText.match(new RegExp(`${label}\\s*:?\\s*(\\d+(?:\\.\\d+)?)`));
  return match ? Number(match[1]) : null;
}

// Donut legend labels from the rail text. Removes stat lines, headings and the count or percent after each label.
function legendCategories(railText: string): string[] {
  const skip = /^(Source System Breakdown|Contact Stats|Total |Average |[\d.,%()\s:-]+$)/i;
  const labels: string[] = [];
  for (const raw of railText.split("\n")) {
    let label = raw.trim();
    if (!label || skip.test(label)) continue;
    for (;;) {
      const next = label.replace(/[\s:(]*[\d.,]+\s*%?\)?\s*$/, "").trim();
      if (next === label) break;
      label = next;
    }
    if (label) labels.push(label);
  }
  return labels;
}

test.describe("ST-004 By Contact view", () => {
  test("AC-1: an ALL_USERS member with no session reaches the By Contact grid with every column and no sign-in prompt", async ({ page }) => {
    // ALL_USERS role, testLogin "none": a fresh context must reach the view directly.
    // Substring match on the header so that "Contact Type (Grantor or Recipient)" also matches.
    await openByContactView(page);

    await expect(page.getByRole("button", { name: /^(log ?in|sign ?in)$/i })).toHaveCount(0);

    for (const column of COLUMNS) {
      await expect(
        grid(page).getByRole("columnheader", { name: column }).first(),
        `column header "${column}" must be shown`,
      ).toBeVisible();
    }
  });

  test("AC-1: the By Contact view shows every filter named in the story", async ({ page }) => {
    await openByContactView(page);

    for (const filter of FILTERS) {
      await expect(
        page.getByLabel(filter, { exact: true }).or(page.getByRole("combobox", { name: filter, exact: true })).first(),
        `filter "${filter}" must be shown`,
      ).toBeVisible();
    }
  });

  test("AC-2: the Active toggle lists only the active contact and All also lists the inactive contact", async ({ page }) => {
    test.skip(!ACTIVE_EMAIL || !INACTIVE_EMAIL, FIXTURE_SKIP);

    await openByContactView(page);
    const active = toggle(page, ACTIVE_TOGGLE);
    const all = toggle(page, ALL_TOGGLE);

    // All mode: both known contacts are listed, and the inactive one is in the grid.
    await all.click();
    await expectSelected(all, "All", true);
    await expectSelected(active, "Active", false);
    await expect(rowWith(page, INACTIVE_EMAIL), "inactive contact must be listed in All mode").toBeVisible();
    await expect(rowWith(page, ACTIVE_EMAIL), "active contact must be listed in All mode").toBeVisible();
    const allRows = await dataRows(page).allInnerTexts();

    // Active mode: the inactive contact leaves the grid; the active contact stays.
    await active.click();
    await expectSelected(active, "Active", true);
    await expectSelected(all, "All", false);
    await expect(rowWith(page, ACTIVE_EMAIL), "active contact must be listed in Active mode").toBeVisible();
    await expect(
      dataRows(page).filter({ hasText: INACTIVE_EMAIL }),
      "inactive contact must not be listed in Active mode",
    ).toHaveCount(0);
    const activeRows = await dataRows(page).allInnerTexts();

    // Every active row is also an All row, and All lists more rows than Active.
    expect(activeRows.length, "All must list more contacts than Active").toBeLessThan(allRows.length);
    for (const row of activeRows) {
      expect(allRows, "every Active row must also appear in All").toContain(row);
    }
  });

  test("AC-3: Contact Stats shows the three statistic labels", async ({ page }) => {
    await openByContactView(page);

    for (const label of ["Total Grantor Contacts", "Total Recipient Contacts", "Average Contacts per Recipient"]) {
      await expect(page.getByText(label, { exact: true }).first(), `"${label}" must be shown`).toBeVisible();
    }
  });

  test("AC-3: Contact Stats counts match the All-mode grid, and the average is a number", async ({ page }) => {
    await openByContactView(page);
    await toggle(page, ALL_TOGGLE).click();
    await expectSelected(toggle(page, ALL_TOGGLE), "All", true);

    const types = await columnValues(page, "Contact Type");
    expect(types.length, "the grid must list at least one contact").toBeGreaterThan(0);
    const grantor = types.filter((t) => /^Grantor/i.test(t)).length;
    const recipient = types.filter((t) => /^Recipient/i.test(t)).length;

    const rail = railOf(page);
    await expect(rail, "right rail with Contact Stats must be shown").toBeVisible();
    const railText = await rail.innerText();

    expect(statNumber(railText, "Total Grantor Contacts"), "Total Grantor Contacts must equal the Grantor rows").toBe(grantor);
    expect(statNumber(railText, "Total Recipient Contacts"), "Total Recipient Contacts must equal the Recipient rows").toBe(recipient);
    expect(statNumber(railText, "Average Contacts per Recipient"), "Average Contacts per Recipient must be a number").not.toBeNull();
  });

  test("AC-3: the Source System Breakdown donut lists exactly the Source values in the All-mode grid", async ({ page }) => {
    await openByContactView(page);
    await toggle(page, ALL_TOGGLE).click();
    await expectSelected(toggle(page, ALL_TOGGLE), "All", true);

    const gridSources = [...new Set((await columnValues(page, "Source")).filter((v) => v !== ""))].sort();
    expect(gridSources.length, "the grid must show at least one Source value").toBeGreaterThan(0);

    const rail = railOf(page);
    await expect(
      rail.getByText("Source System Breakdown", { exact: true }).first(),
      "Source System Breakdown heading must be shown in the right rail",
    ).toBeVisible();
    await expect(rail.locator("svg, canvas").first(), "a donut chart must be drawn for Source System Breakdown").toBeVisible();

    const categories = [...new Set(legendCategories(await rail.innerText()))].sort();
    expect(categories.length, "the donut must show at least one category").toBeGreaterThan(0);

    // Each donut category must be a Source value from the grid, and the two sets must match.
    for (const category of categories) {
      expect(gridSources, `donut category "${category}" must be a Source value in the grid`).toContain(category);
    }
    expect(categories, "donut categories must equal the Source values in the grid").toEqual(gridSources);
  });
});
