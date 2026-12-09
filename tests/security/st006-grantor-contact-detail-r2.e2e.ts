// ST-006: View grantor contact detail (FR-CON-04b) - who may do what, round 2.
// Supersedes tests/security/st006-grantor-contact-detail.e2e.ts. Fixes from the last round:
// - Layout parity now compares heading levels and texts, field labels and buttons (Edit and Comment excluded),
//   not heading texts alone.
// - A beforeAll fixture check requires at least one Grantor and one Recipient contact in the By Contact grid
//   before any test runs. Tests then pick the first row of each type in grid order (same data, same row).
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The By Contact grid is reached through a button, tab or link named "By Contact"; it lists contacts
//   with a "Name" column and a "Contact Type" column (values such as "Grantor ..." and "Recipient ...").
// - The contact name in a grid row is a link in that row. Clicking it opens Contact Detail.
// - Contact Detail is shown as a heading or text named "Contact Detail".
// - The recipient detail (FR-CON-04) is the control: it has an Edit button and a "Comment" card.
// - The Comment card is identified by text matching /comment/i (heading, label or button). Only the Comment card is
//   allowed to differ between the two detail screens, besides the Edit control and the contact name.
// - The story gives no creation path for contacts, so this file cannot provision the fixture itself. The fixture is
//   the seeded dataset: it must already hold one Grantor and one Recipient contact. If either type is missing,
//   beforeAll fails and names the missing type. No row is guessed.
// - The story gives no role other than ALL_USERS and no login (testLogin "none"). So there is no refused-role case,
//   no other-user case and no input on this screen to test for injection.
// - These tests read data only. They create, change and delete nothing, so there is nothing to clean up.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here.
//   The Edit-absence test is the rule from FR-CON-04b and does not depend on D-011.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const SIGN_IN = /^(log ?in|sign ?in)$/i;
const EDIT = /^edit$/i;
const COMMENT_TEXT = /comment/i;
const DETAIL_TITLE = "Contact Detail";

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

// Matches the header exactly, or with a suffix in brackets (for example "Contact Type (Grantor or Recipient)").
function headerIs(header: string, column: string): boolean {
  return header === column || header.startsWith(`${column} (`);
}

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

// Every Contact Type value in the grid, in grid order.
async function contactTypes(page: Page): Promise<string[]> {
  const index = (await headerTexts(page)).findIndex((h) => headerIs(h, "Contact Type"));
  expect(index, 'column "Contact Type" must be in the grid header').toBeGreaterThanOrEqual(0);
  const rows = dataRows(page);
  const count = await rows.count();
  const types: string[] = [];
  for (let i = 0; i < count; i++) {
    types.push(norm(await cellsOf(rows.nth(i)).nth(index).innerText()));
  }
  return types;
}

// The first data row whose Contact Type cell starts with the given prefix.
async function rowWithContactType(page: Page, prefix: string): Promise<{ row: Locator; name: string }> {
  const headers = await headerTexts(page);
  const index = headers.findIndex((h) => headerIs(h, "Contact Type"));
  expect(index, 'column "Contact Type" must be in the grid header').toBeGreaterThanOrEqual(0);
  const nameIndex = headers.findIndex((h) => headerIs(h, "Name"));
  expect(nameIndex, 'column "Name" must be in the grid header').toBeGreaterThanOrEqual(0);

  const rows = dataRows(page);
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const type = norm(await cellsOf(rows.nth(i)).nth(index).innerText());
    if (type.startsWith(prefix)) {
      const name = norm(await cellsOf(rows.nth(i)).nth(nameIndex).innerText());
      return { row: rows.nth(i), name };
    }
  }
  throw new Error(`no data row has a Contact Type starting with "${prefix}"`);
}

// Clicks the name of the first contact of the given type and waits for Contact Detail.
async function openDetailByType(page: Page, prefix: string): Promise<string> {
  await openByContactView(page);
  const { row, name } = await rowWithContactType(page, prefix);
  // Assumption: the name in the row is a link.
  const nameLink = row.getByRole("link").first();
  await expect(nameLink, "the contact name must be clickable").toBeVisible();
  await nameLink.click();
  await expect(
    page.getByRole("heading", { name: DETAIL_TITLE, exact: true })
      .or(page.getByText(DETAIL_TITLE, { exact: true }))
      .first(),
    "Contact Detail must open",
  ).toBeVisible();
  return name;
}

type Layout = {
  headings: string[]; // heading level and text, in page order
  labels: string[]; // field labels, sorted
  buttons: string[]; // button names, sorted
};

// Layout of the visible Contact Detail, with the contact name, the Edit control and the Comment card left out.
async function detailLayout(page: Page, contactName: string): Promise<Layout> {
  const headingItems = await page.getByRole("heading").evaluateAll((els) =>
    els.map((e) => ({
      level: e.getAttribute("aria-level") ?? e.tagName,
      text: (e.textContent ?? "").replace(/\s+/g, " ").trim(),
    })),
  );
  const headings = headingItems
    .filter((h) => h.text !== "" && h.text !== contactName && h.text !== DETAIL_TITLE && !COMMENT_TEXT.test(h.text))
    .map((h) => `${h.level} ${h.text}`);

  const labelTexts = await page.locator("label, dt, th").evaluateAll((els) =>
    els.map((e) => (e.textContent ?? "").replace(/\s+/g, " ").trim()),
  );
  const labels = labelTexts
    .filter((t) => t !== "" && t !== contactName && !COMMENT_TEXT.test(t))
    .sort();

  const buttonItems = await page.getByRole("button").evaluateAll((els) =>
    els.map((e) => (e.getAttribute("aria-label") ?? e.textContent ?? "").replace(/\s+/g, " ").trim()),
  );
  const buttons = buttonItems
    .filter((t) => t !== "" && !EDIT.test(t) && !COMMENT_TEXT.test(t))
    .sort();

  return { headings, labels, buttons };
}

test.beforeAll(async ({ browser }) => {
  if (!process.env.BASE_URL) return;
  // Fixture check: the dataset must supply both contact types before any test runs.
  const context = await browser.newContext({ baseURL: process.env.BASE_URL });
  try {
    const page = await context.newPage();
    await openByContactView(page);
    const types = await contactTypes(page);
    for (const prefix of ["Grantor", "Recipient"]) {
      if (!types.some((t) => t.startsWith(prefix))) {
        throw new Error(
          `fixture missing: the By Contact grid has no contact whose Contact Type starts with "${prefix}". ` +
            "Seed the dataset with one Grantor and one Recipient contact before this run.",
        );
      }
    }
  } finally {
    await context.close();
  }
});

test.describe("ST-006 grantor contact detail", () => {
  test("AC-1: the By Contact grid holds at least one Grantor and one Recipient contact before the detail tests run", async ({ page }) => {
    // Fixture check. beforeAll already fails the run when a type is missing; this test states it in the report.
    await openByContactView(page);
    const types = await contactTypes(page);
    expect(types.some((t) => t.startsWith("Grantor")), "a Grantor contact must exist in the dataset").toBe(true);
    expect(types.some((t) => t.startsWith("Recipient")), "a Recipient contact must exist in the dataset").toBe(true);
  });

  test("AC-1: an ALL_USERS member with no session opens a grantor contact's Contact Detail with no sign-in prompt and no 401 or 403 response", async ({ page }) => {
    // Assumption: ALL_USERS with testLogin "none" means the detail needs no login,
    // so a 401 or 403 from the app for this screen is a failure.
    const origin = new URL(process.env.BASE_URL as string).origin;
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openDetailByType(page, "Grantor");

    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: the grantor contact detail has no Edit button or link", async ({ page }) => {
    // Negative case: the Edit control must be absent on the grantor detail.
    await openDetailByType(page, "Grantor");

    const edit = page
      .getByRole("button", { name: EDIT })
      .or(page.getByRole("link", { name: EDIT }));
    await expect(edit, "the grantor Contact Detail must not show an Edit control").toHaveCount(0);
  });

  test("AC-1: the grantor contact detail has no Comment card", async ({ page }) => {
    // Negative case: the Comment card must be absent on the grantor detail.
    await openDetailByType(page, "Grantor");

    await expect(
      page.getByRole("heading", { name: COMMENT_TEXT })
        .or(page.getByText("Comment", { exact: true })),
      "the grantor Contact Detail must not show a Comment card",
    ).toHaveCount(0);
  });

  test("AC-1: the grantor contact detail has the same layout as the recipient detail (heading levels and texts, field labels, buttons), without Edit and Comment", async ({ page }) => {
    // Control: the recipient detail shows the Edit control and the Comment card (FR-CON-04).
    const recipientName = await openDetailByType(page, "Recipient");
    await expect(
      page.getByRole("button", { name: EDIT }).or(page.getByRole("link", { name: EDIT })).first(),
      "control: the recipient Contact Detail must show an Edit control",
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: COMMENT_TEXT }).or(page.getByText("Comment", { exact: true })).first(),
      "control: the recipient Contact Detail must show the Comment card",
    ).toBeVisible();
    const recipient = await detailLayout(page, recipientName);
    expect(recipient.headings.length, "control: the recipient Contact Detail must have headings").toBeGreaterThan(0);

    const grantorName = await openDetailByType(page, "Grantor");
    const grantor = await detailLayout(page, grantorName);

    expect(grantor.headings, "grantor headings (level and text, in order) must match the recipient detail").toEqual(
      recipient.headings,
    );
    expect(grantor.labels, "grantor field labels must match the recipient detail").toEqual(recipient.labels);
    expect(grantor.buttons, "grantor buttons must match the recipient buttons, without Edit").toEqual(recipient.buttons);
    await expect(
      page.getByRole("button", { name: EDIT }).or(page.getByRole("link", { name: EDIT })),
      "the grantor Contact Detail must not show an Edit control",
    ).toHaveCount(0);
  });
});
