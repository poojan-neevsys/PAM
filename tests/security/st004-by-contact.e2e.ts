// ST-004: View contacts By Contact with statistics (FR-CON-03)
// Focus: who may do what (ALL_USERS, no login) and injection-shaped input in filters.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL points at the PAM application. The Contacts page is reached from the
//   root page through a link named "Contacts" (no path is invented).
// - The By Contact view is reached through a control named "By Contact".
// - The Active / All toggle is a button, radio or tab named "Active" and "All".
// - Columns are column headers in a table or grid; filters are labelled controls.
// - Stats are shown as a label followed by its value in the page text.
// - The donut is labelled "Source System Breakdown" in the right rail.
// - Tests only read data. They create and change nothing, so there is nothing to clean up.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here.
//   No test asserts whether edit controls are shown.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const COLUMNS = [
  "Name",
  "Phone",
  "Email",
  "Job Title",
  "Contact Type",
  "Organization",
  "Source",
];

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

const INJECTION_SQL = "' OR 1=1 --";
const INJECTION_SCRIPT = "<script>window.__st004_xss = 1;</script>";

// Opens the Contacts page from the root page and switches to the By Contact view.
async function openByContactView(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await page.getByRole("button", { name: "By Contact", exact: true })
    .or(page.getByRole("tab", { name: "By Contact", exact: true }))
    .or(page.getByRole("link", { name: "By Contact", exact: true }))
    .first()
    .click();
  await expect(page.getByRole("table").or(page.getByRole("grid")).first()).toBeVisible();
}

// Returns the Active or All toggle control.
function toggle(page: Page, name: "Active" | "All"): Locator {
  return page
    .getByRole("button", { name, exact: true })
    .or(page.getByRole("radio", { name, exact: true }))
    .or(page.getByRole("tab", { name, exact: true }))
    .first();
}

// True when the toggle reports itself as selected.
async function isSelected(control: Locator): Promise<boolean> {
  const pressed = await control.getAttribute("aria-pressed");
  const checked = await control.getAttribute("aria-checked");
  const selected = await control.getAttribute("aria-selected");
  return [pressed, checked, selected].includes("true");
}

// Number of data rows in the grid (header row excluded).
async function dataRowCount(page: Page): Promise<number> {
  const grid = page.getByRole("table").or(page.getByRole("grid")).first();
  const rows = grid.getByRole("row");
  const total = await rows.count();
  // The first row is the header row.
  return Math.max(0, total - 1);
}

test.describe("ST-004 By Contact view", () => {
  test("AC-1: an ALL_USERS member with no session sees the By Contact grid, columns and filters without a sign-in prompt", async ({ page }) => {
    // ALL_USERS role and testLogin "none": a fresh context must reach the view directly.
    await openByContactView(page);

    await expect(page.getByRole("button", { name: /^(log ?in|sign ?in)$/i })).toHaveCount(0);

    const grid = page.getByRole("table").or(page.getByRole("grid")).first();
    for (const column of COLUMNS) {
      await expect(
        grid.getByRole("columnheader", { name: column, exact: true }),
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

  test("AC-1: a text filter stores an injection-shaped SQL value as plain text and does not error", async ({ page }) => {
    const serverErrors: number[] = [];
    let dialogs = 0;
    page.on("response", (response) => {
      if (response.status() >= 500) serverErrors.push(response.status());
    });
    page.on("dialog", async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });

    await openByContactView(page);

    const filter = page.getByRole("textbox", { name: "Organization", exact: true })
      .or(page.getByLabel("Organization", { exact: true }))
      .first();
    await filter.fill(INJECTION_SQL);
    await page.keyboard.press("Enter");

    // The value is kept as typed, not interpreted.
    await expect(filter).toHaveValue(INJECTION_SQL);
    // No SQL or database error text is shown.
    await expect(page.getByText(/sql|syntax error|ORA-|SQLSTATE/i)).toHaveCount(0);
    expect(serverErrors, "no 5xx responses expected").toEqual([]);
    expect(dialogs, "no script dialog expected").toBe(0);
  });

  test("AC-1: a text filter stores a <script> value as plain text and does not run it", async ({ page }) => {
    let dialogs = 0;
    page.on("dialog", async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });

    await openByContactView(page);

    const filter = page.getByRole("textbox", { name: "Recipient", exact: true })
      .or(page.getByLabel("Recipient", { exact: true }))
      .first();
    await filter.fill(INJECTION_SCRIPT);
    await page.keyboard.press("Enter");

    await expect(filter).toHaveValue(INJECTION_SCRIPT);
    const executed = await page.evaluate(
      () => (window as unknown as Record<string, unknown>).__st004_xss,
    );
    expect(executed, "the <script> value must not execute").toBeUndefined();
    expect(dialogs, "no script dialog expected").toBe(0);
    await expect(page.locator("script").filter({ hasText: "__st004_xss" })).toHaveCount(0);
  });

  test("AC-2: the Active and All toggle switches the selected state and the grid", async ({ page }) => {
    await openByContactView(page);

    const active = toggle(page, "Active");
    const all = toggle(page, "All");

    // Active first: Active is selected and the Active row count is taken.
    await active.click();
    await expect(active).toBeVisible();
    expect(await isSelected(active), "Active must be selected after clicking Active").toBe(true);
    const activeRows = await dataRowCount(page);

    // Switch to All: All is selected, and All lists at least as many contacts as Active.
    await all.click();
    expect(await isSelected(all), "All must be selected after clicking All").toBe(true);
    expect(await isSelected(active), "Active must be deselected after clicking All").toBe(false);
    const allRows = await dataRowCount(page);

    expect(allRows, "All contacts must include every active contact").toBeGreaterThanOrEqual(activeRows);
  });

  test("AC-3: Contact Stats shows the three statistic labels with numeric values", async ({ page }) => {
    await openByContactView(page);

    for (const label of [
      "Total Grantor Contacts",
      "Total Recipient Contacts",
      "Average Contacts per Recipient",
    ]) {
      await expect(page.getByText(label, { exact: true }).first(), `"${label}" must be shown`).toBeVisible();
    }

    const bodyText = (await page.locator("body").innerText()).replace(/ /g, " ");
    expect(bodyText, "Total Grantor Contacts must have a whole-number value").toMatch(
      /Total Grantor Contacts\s*:?\s*\d+/,
    );
    expect(bodyText, "Total Recipient Contacts must have a whole-number value").toMatch(
      /Total Recipient Contacts\s*:?\s*\d+/,
    );
    expect(bodyText, "Average Contacts per Recipient must have a numeric value").toMatch(
      /Average Contacts per Recipient\s*:?\s*\d+(\.\d+)?/,
    );
  });

  test("AC-3: the Source System Breakdown donut is shown in the right rail with source values", async ({ page }) => {
    await openByContactView(page);

    const heading = page.getByText("Source System Breakdown", { exact: true }).first();
    await expect(heading, "Source System Breakdown heading must be shown").toBeVisible();

    // The donut is drawn as an SVG or canvas near the heading. Its legend uses Source column values.
    const rail = heading.locator("xpath=ancestor::*[self::section or self::aside or self::div][2]");
    await expect(
      rail.locator("svg, canvas").first(),
      "a donut chart must be drawn for Source System Breakdown",
    ).toBeVisible();

    const railText = await rail.innerText();
    const sourceValues = [
      "GMM User Primary Assignment",
      "PAM",
      "PMS",
      "RXP",
      "MGM Eligible Organizations",
      "manual",
    ];
    const matched = sourceValues.filter((value) => railText.toLowerCase().includes(value.toLowerCase()));
    expect(matched.length, "the donut legend must show at least one Source column value").toBeGreaterThan(0);
  });
});
