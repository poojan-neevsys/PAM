// FIX-10 (pam-09): filter dropdowns, Recipients default view, By Recipient roles
// Requirements: FR-GRID-02, FR-REC-02, FR-CON-02
// Focus: who may do what (no login, PAM user role) and the filter inputs the story names.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL points at the PAM application. Pages are reached from the root page through
//   links named "Recipients" and "Contacts" (no path is invented).
// - The By Recipient view is reached through a control named "By Recipient" (button, tab or link).
// - Filters are native <select> elements (role combobox) with a visible label. The label is either a
//   separate element or wraps the select; both cases are checked by their own text rectangles.
//   A filter with nothing chosen shows "Any".
// - Native select arrows sit inside the select's horizontal padding, so the selected text fits when its
//   measured width is within clientWidth minus left and right padding (1px tolerance).
// - Apply Filters and Clear Filters are buttons with those exact names. Clear Filters resets the
//   dropdowns to Any and restores the unfiltered grid without another Apply.
// - Tabs such as "Active" are buttons, radios or tabs; the selected one reports
//   aria-selected, aria-pressed or aria-checked = "true".
// - Grids are a table or grid; the first row is the header row; data cells line up with the headers.
// - The Recipients grid has a column whose header contains "Recipient" (the recipient name).
// - A filter option appears as the exact text of a grid cell in the filtered column. A row is kept by
//   the filter when one of its cells equals the chosen option (exact match, so "Active" does not match
//   "Inactive").
// - "Fully visible" means the button is visible, not clipped, and inside a 1280x900 viewport.
// - The PAM user role is any visitor with no session: testLogin is "none" and the app needs no login.
// - The story gives no refusal status or message for a wrong role or another user's data, and names
//   no role other than the PAM user. So no wrong-role or other-user test is written; none is guessed.
// - The filter bar takes only dropdown choices (no free-text input is named in the story), so no
//   injection-shaped input test is written for it; none is guessed.
// - Tests only read data. They create and change nothing, so there is nothing to clean up.
// - AC-5 grant names: the story names no data source for a recipient's grant people. The exact-name
//   test reads a known recipient from environment variables PAM_FIX10_RECIPIENT, PAM_FIX10_GMS,
//   PAM_FIX10_GMO, PAM_FIX10_PO and PAM_FIX10_PAO. These are test data, not secrets. The fixture is
//   mandatory: when any of them is missing, that test FAILS (it is not skipped) and says which one.
// - AC-2 filter value: the test needs a dropdown value that keeps some baseline rows and drops at least
//   one. It picks such a value from the data and FAILS when none exists; it never falls back to a value
//   that matches every row.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ROLE_COLUMNS = ["GMS", "GMO", "PO", "PAO"];
const CHEVRON =
  '[class*="chevron" i], [data-icon*="chevron" i], [data-testid*="chevron" i], [aria-label*="chevron" i], [title*="chevron" i]';

const FIXTURE = {
  recipient: process.env.PAM_FIX10_RECIPIENT ?? "",
  GMS: process.env.PAM_FIX10_GMS ?? "",
  GMO: process.env.PAM_FIX10_GMO ?? "",
  PO: process.env.PAM_FIX10_PO ?? "",
  PAO: process.env.PAM_FIX10_PAO ?? "",
};
const MISSING_FIXTURE = Object.entries({
  PAM_FIX10_RECIPIENT: FIXTURE.recipient,
  PAM_FIX10_GMS: FIXTURE.GMS,
  PAM_FIX10_GMO: FIXTURE.GMO,
  PAM_FIX10_PO: FIXTURE.PO,
  PAM_FIX10_PAO: FIXTURE.PAO,
})
  .filter(([, v]) => v === "")
  .map(([k]) => k);

type Rect = { left: number; right: number; top: number; bottom: number; width: number; height: number };

// Any control (button, tab, radio or link) with this exact name.
function controlNamed(page: Page, name: string): Locator {
  return page
    .getByRole("button", { name, exact: true })
    .or(page.getByRole("tab", { name, exact: true }))
    .or(page.getByRole("radio", { name, exact: true }))
    .or(page.getByRole("link", { name, exact: true }))
    .first();
}

// The grid on the page (table or grid role).
function gridOf(page: Page): Locator {
  return page.getByRole("table").or(page.getByRole("grid")).first();
}

// Data rows as text (header row excluded).
async function dataRows(page: Page): Promise<string[]> {
  const rows = await gridOf(page).getByRole("row").allTextContents();
  return rows.slice(1).map((r) => r.replace(/\s+/g, " ").trim());
}

// Data cells per data row (header row excluded). Index i matches dataRows()[i].
async function dataCells(page: Page): Promise<string[][]> {
  const rows = gridOf(page).getByRole("row");
  const total = await rows.count();
  const out: string[][] = [];
  for (let i = 1; i < total; i++) {
    const cells = await rows.nth(i).locator("td, [role='cell'], [role='gridcell']").allTextContents();
    out.push(cells.map((c) => c.trim()));
  }
  return out;
}

// Column headers of the grid, trimmed.
async function headersOf(page: Page): Promise<string[]> {
  const headers = await gridOf(page).locator("th, [role='columnheader']").allTextContents();
  return headers.map((h) => h.trim());
}

// True when the control reports itself as selected.
async function isSelected(control: Locator): Promise<boolean> {
  const pressed = await control.getAttribute("aria-pressed");
  const checked = await control.getAttribute("aria-checked");
  const selected = await control.getAttribute("aria-selected");
  return [pressed, checked, selected].includes("true");
}

// All filter dropdowns on the page.
function filterBoxes(page: Page): Locator {
  return page.getByRole("combobox");
}

// Text of the option currently chosen in a dropdown.
async function selectedText(box: Locator): Promise<string> {
  const text = await box.evaluate((el) => {
    const select = el as HTMLSelectElement;
    return select.selectedOptions && select.selectedOptions[0]
      ? select.selectedOptions[0].textContent ?? ""
      : "";
  });
  return text.trim();
}

// Text of every option in a dropdown.
async function optionTexts(box: Locator): Promise<string[]> {
  const texts = await box.locator("option").allTextContents();
  return texts.map((t) => t.trim());
}

function overlaps(a: Rect, b: Rect): boolean {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

// Negative: a sign-in prompt or a password field must not be shown to a visitor with no login.
async function expectNoSignInPrompt(page: Page): Promise<void> {
  await expect(page.locator('input[type="password"]'), "no password field may be shown").toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^(log ?in|sign ?in)$/i }),
    "no sign-in button may be shown",
  ).toHaveCount(0);
}

async function openRecipients(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Recipients", exact: true }).first().click();
  await expect(gridOf(page)).toBeVisible();
}

async function openContactsByRecipient(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await controlNamed(page, "By Recipient").click();
  await expect(gridOf(page)).toBeVisible();
}

// Each collapsible card toggle (a button with aria-expanded) must show exactly one chevron,
// and that chevron must be visible.
async function expectOneVisibleChevronPerCard(page: Page): Promise<void> {
  const cards = page.locator("button[aria-expanded]");
  await expect
    .poll(() => cards.count(), "at least one collapsible card must be shown")
    .toBeGreaterThan(0);

  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    const chevrons = cards.nth(i).locator(CHEVRON);
    // Negative: zero chevrons and two or more chevrons both fail.
    expect(await chevrons.count(), `collapsible card ${i} must show exactly one chevron`).toBe(1);
    await expect(chevrons.first(), `collapsible card ${i} must show its chevron`).toBeVisible();
  }
}

test.describe("FIX-10 filters, Recipients default view and By Recipient roles", () => {
  test("AC-1: each filter is a labelled dropdown that shows Any or its selected value, with no spinner box or overlap", async ({ page }) => {
    await openRecipients(page);

    const boxes = filterBoxes(page);
    const count = await boxes.count();
    expect(count, "at least one filter dropdown must be shown").toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const box = boxes.nth(i);
      // Negative: a spinner (number) input or a non-dropdown control is not a filter dropdown.
      expect(await box.evaluate((el) => el.tagName), `filter ${i} must be a dropdown`).toBe("SELECT");
      await expect(box, `filter ${i} must have an accessible label`).toHaveAccessibleName(/\S/);

      // The displayed selection must be nonempty and be "Any" or one of the dropdown's own values.
      const shown = await selectedText(box);
      const options = await optionTexts(box);
      expect(shown, `filter ${i} must show a selection, not an empty box`).not.toBe("");
      expect(
        shown === "Any" || options.includes(shown),
        `filter ${i} must show "Any" or one of its values, got "${shown}"`,
      ).toBe(true);

      // Label layout. The label's own text is measured from its text nodes outside the select, so this
      // works whether the label is a separate element or wraps the select.
      const layout = await box.evaluate((el) => {
        const sel = el as HTMLSelectElement;
        const rectOf = (r: DOMRect) => ({
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        });
        let labelEl: HTMLElement | null = sel.labels && sel.labels.length > 0 ? sel.labels[0] : null;
        if (!labelEl) {
          for (const id of (sel.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean)) {
            const node = document.getElementById(id);
            if (node) {
              labelEl = node;
              break;
            }
          }
        }
        if (!labelEl) return null;
        const textParts: string[] = [];
        const textRects: ReturnType<typeof rectOf>[] = [];
        const walker = document.createTreeWalker(labelEl, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          if (!sel.contains(node)) {
            const content = (node.textContent ?? "").trim();
            if (content !== "") {
              textParts.push(content);
              const range = document.createRange();
              range.selectNodeContents(node);
              for (const r of Array.from(range.getClientRects())) {
                if (r.width > 0 && r.height > 0) textRects.push(rectOf(r));
              }
            }
          }
          node = walker.nextNode();
        }
        return {
          labelText: textParts.join(" "),
          wrapped: labelEl.contains(sel),
          textRects,
          select: rectOf(sel.getBoundingClientRect()),
        };
      });
      expect(layout, `filter ${i} must have a label element`).not.toBeNull();
      const L = layout as NonNullable<typeof layout>;
      expect(L.labelText, `filter ${i} label must have text`).toMatch(/\S/);
      expect(L.textRects.length, `filter ${i} label "${L.labelText}" must be shown`).toBeGreaterThan(0);
      for (const r of L.textRects) {
        expect(
          overlaps(r, L.select),
          `filter ${i} label "${L.labelText}" must not overlap its value box${L.wrapped ? " (label wraps the select)" : ""}`,
        ).toBe(false);
      }
      expect(L.select.width > 0 && L.select.height > 0, `filter ${i} value box must be shown`).toBe(true);

      // Clipping of the displayed selection: the selected text must fit inside the value box after
      // left and right padding. Canvas measurement uses the select's own computed font.
      const clip = await box.evaluate((el) => {
        const sel = el as HTMLSelectElement;
        const text = (sel.selectedOptions[0]?.textContent ?? "").trim();
        const cs = getComputedStyle(sel);
        const ctx = document.createElement("canvas").getContext("2d");
        if (!ctx) return null;
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return {
          text,
          measured: ctx.measureText(text).width,
          available: sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        };
      });
      expect(clip, `filter ${i} text measuring must be available in the browser`).not.toBeNull();
      const C = clip as NonNullable<typeof clip>;
      expect(
        C.measured <= C.available + 1,
        `filter ${i} selected text "${C.text}" must not be clipped (needs ${C.measured.toFixed(1)}px, has ${C.available}px)`,
      ).toBe(true);
    }

    // No two filter value boxes may overlap each other.
    const rects = (await boxes.evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      }),
    )) as Rect[];
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        expect(overlaps(rects[i], rects[j]), `filter ${i} and filter ${j} must not overlap`).toBe(false);
      }
    }

    // Negative: no number (spinner) input is used on the filter bar.
    await expect(page.locator('input[type="number"]'), "no spinner input may be shown").toHaveCount(0);
  });

  test("AC-2: Apply Filters filters the grid to the chosen value and Clear Filters resets it", async ({ page }) => {
    await openRecipients(page);

    const baseline = await dataRows(page);
    const baselineCells = await dataCells(page);
    expect(baseline.length, "the unfiltered grid must list rows").toBeGreaterThan(0);

    const box = filterBoxes(page).first();
    await expect(box).toBeVisible();
    expect(await selectedText(box), "the filter must start at Any").toBe("Any");

    const options = (await optionTexts(box)).filter((o) => o !== "" && o !== "Any");
    expect(options.length, "the first filter must offer at least one value").toBeGreaterThan(0);

    // The value must keep some baseline rows and drop at least one, so the grid visibly changes.
    // A value that matches every row, or no row, is not accepted.
    const value = options.find((o) => {
      const matches = baselineCells.filter((cells) => cells.includes(o)).length;
      return matches > 0 && matches < baselineCells.length;
    });
    expect(
      value,
      "the first filter needs an option that keeps some rows and drops at least one (the data must offer one)",
    ).toBeDefined();
    const chosen = value as string;

    // The rows the filter must keep: exactly the baseline rows that have the chosen value in a cell.
    const expectedRows = baseline.filter((_, i) => baselineCells[i].includes(chosen));
    expect(expectedRows.length).toBeGreaterThan(0);
    expect(expectedRows.length).toBeLessThan(baseline.length);

    await box.selectOption({ label: chosen });
    await controlNamed(page, "Apply Filters").click();

    // After Apply the grid must show exactly the matching rows.
    await expect
      .poll(() => dataRows(page), `after Apply Filters the grid must show only the rows with "${chosen}"`)
      .toEqual(expectedRows);
    expect(await selectedText(box), "the chosen value must stay selected after Apply").toBe(chosen);

    // Clear Filters resets the dropdown to Any and restores the original rows.
    await controlNamed(page, "Clear Filters").click();
    await expect
      .poll(() => selectedText(box), "Clear Filters must reset the dropdown to Any")
      .toBe("Any");
    await expect
      .poll(() => dataRows(page), "Clear Filters must restore the original rows")
      .toEqual(baseline);
  });

  test("AC-3: Apply Filters and Clear Filters are fully visible on the Recipients page", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openRecipients(page);

    const viewport = page.viewportSize();
    expect(viewport, "the viewport size must be known").not.toBeNull();

    for (const name of ["Apply Filters", "Clear Filters"]) {
      const button = controlNamed(page, name);
      await expect(button, `"${name}" must be visible`).toBeVisible();

      const box = await button.boundingBox();
      expect(box, `"${name}" must have a layout box`).not.toBeNull();
      if (box && viewport) {
        expect(box.width > 0 && box.height > 0, `"${name}" must have a size`).toBe(true);
        expect(box.x, `"${name}" must not be cut off on the left`).toBeGreaterThanOrEqual(0);
        expect(box.y, `"${name}" must not be cut off at the top`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `"${name}" must not be cut off on the right`).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height, `"${name}" must not be cut off at the bottom`).toBeLessThanOrEqual(viewport.height);
      }

      // Negative: the label itself must not be clipped by the button.
      const clipped = await button.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(clipped, `the text of "${name}" must not be clipped`).toBe(false);
    }
  });

  test("AC-4: the Recipients Active tab is selected by default and lists recipients, with no sign-in prompt", async ({ page }) => {
    // Fresh context: no session, so this also checks that a visitor with no login reaches the view.
    await openRecipients(page);
    await expectNoSignInPrompt(page);

    const active = controlNamed(page, "Active");
    await expect(active, "the Active tab must be shown").toBeVisible();
    expect(await isSelected(active), "Active must be selected on first load").toBe(true);

    // Recipient content: the grid has a recipient column, and each row names a recipient.
    const headers = await headersOf(page);
    const recipientCol = headers.findIndex((h) => /recipient/i.test(h));
    expect(recipientCol, "the Recipients grid must have a recipient column").toBeGreaterThanOrEqual(0);

    await expect
      .poll(async () => (await dataRows(page)).length, "the default Active view must list at least one recipient")
      .toBeGreaterThan(0);
    const cells = await dataCells(page);
    for (const row of cells) {
      const name = row[recipientCol] ?? "";
      // Negative: an empty recipient cell, or a header label in the data, is not a recipient.
      expect(name, "each listed row must name a recipient").not.toBe("");
      expect(name, "a recipient cell must not repeat the column header").not.toBe(headers[recipientCol]);
    }
    const defaultRows = await dataRows(page);

    // Clicking Active again must show the same recipients as the default view.
    await active.click();
    await expect
      .poll(() => dataRows(page), "Active must show the same recipients as the default view")
      .toEqual(defaultRows);
  });

  test("AC-5: By Recipient shows the GMS, GMO, PO and PAO columns with names from each recipient's grants", async ({ page }) => {
    await openContactsByRecipient(page);
    await expectNoSignInPrompt(page);

    const grid = gridOf(page);
    for (const role of ROLE_COLUMNS) {
      await expect(
        grid.getByRole("columnheader", { name: role, exact: true }),
        `column "${role}" must be shown`,
      ).toBeVisible();
    }

    const headers = await headersOf(page);
    await expect
      .poll(async () => (await dataRows(page)).length, "By Recipient must list at least one recipient")
      .toBeGreaterThan(0);

    const cellsByRow = await dataCells(page);
    for (const role of ROLE_COLUMNS) {
      const index = headers.indexOf(role);
      expect(index, `column "${role}" must be found in the header row`).toBeGreaterThanOrEqual(0);

      // Negative: a name must be shown, not the bare role code, an empty cell or a code-shaped value.
      const named = cellsByRow.filter((cells) => {
        const value = cells[index] ?? "";
        return value !== "" && value !== role && !/^[A-Z]{2,4}$/.test(value);
      });
      expect(named.length, `at least one recipient must show a ${role} name`).toBeGreaterThan(0);
    }
  });

  test("AC-5: By Recipient shows the expected GMS, GMO, PO and PAO names for the known recipient's grants", async ({ page }) => {
    // The fixture is mandatory: without it this test fails and names the missing variables.
    expect(
      MISSING_FIXTURE,
      `the grant fixture is mandatory; set ${MISSING_FIXTURE.join(", ")} to a known recipient and the names on its grants`,
    ).toEqual([]);

    await openContactsByRecipient(page);

    const headers = await headersOf(page);
    const recipientCol = headers.findIndex((h) => /recipient/i.test(h));
    expect(recipientCol, "the By Recipient grid must have a recipient column").toBeGreaterThanOrEqual(0);
    const roleCols = Object.fromEntries(ROLE_COLUMNS.map((r) => [r, headers.indexOf(r)])) as Record<string, number>;
    for (const role of ROLE_COLUMNS) {
      expect(roleCols[role], `column "${role}" must be found in the header row`).toBeGreaterThanOrEqual(0);
    }

    const rowsForRecipient = (await dataCells(page)).filter((cells) => cells[recipientCol] === FIXTURE.recipient);
    expect(rowsForRecipient.length, `the known recipient "${FIXTURE.recipient}" must be listed`).toBeGreaterThan(0);

    // The recipient's grant names must be shown: one of its rows carries exactly the expected names,
    // each in its own role column.
    const matches = rowsForRecipient.some((cells) =>
      ROLE_COLUMNS.every((role) => cells[roleCols[role]] === FIXTURE[role as keyof typeof FIXTURE]),
    );
    expect(matches, "a row for the known recipient must show the expected GMS, GMO, PO and PAO names").toBe(true);
  });

  test("AC-6: each collapsible card on the Recipients page shows exactly one visible chevron", async ({ page }) => {
    await openRecipients(page);
    await expectOneVisibleChevronPerCard(page);
  });

  test("AC-6: each collapsible card on the Contacts By Recipient view shows exactly one visible chevron", async ({ page }) => {
    await openContactsByRecipient(page);
    await expectOneVisibleChevronPerCard(page);
  });
});
