// ST-006: View grantor contact detail (FR-CON-04b) - who may do what.
// Focus: ALL_USERS access with no session, and the Edit / Comment rules that separate the grantor detail
// from the recipient detail.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The By Contact grid is reached through a button, tab or link named "By Contact"; it lists contacts
//   with a "Name" column and a "Contact Type" column (values such as "Grantor ..." and "Recipient ...").
// - The contact name in a grid row is a link in that row. Clicking it opens Contact Detail.
// - Contact Detail is shown as a heading or text named "Contact Detail".
// - The grantor detail has no Edit button or link, and no card headed "Comment" (FR-CON-04b).
// - The recipient detail (FR-CON-04) is the control: it has an Edit button and a "Comment" card.
//   Layout parity is checked by comparing the headings of the two detail screens, ignoring the contact name
//   and the "Comment" card.
// - The dataset holds at least one grantor contact and at least one recipient contact.
// - The story gives no role other than ALL_USERS and no login (testLogin "none"). So there is no
//   refused-role case, no other-user case and no input on this screen to test for injection.
// - These tests read data only. They create, change and delete nothing, so there is nothing to clean up.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here.
//   The Edit-absence test is the rule from FR-CON-04b and does not depend on D-011.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const SIGN_IN = /^(log ?in|sign ?in)$/i;
const EDIT = /^edit$/i;
const COMMENT = "Comment";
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

// The first data row whose Contact Type cell starts with the given prefix.
async function rowWithContactType(page: Page, prefix: string): Promise<{ row: Locator; name: string }> {
  const index = (await headerTexts(page)).findIndex((h) => headerIs(h, "Contact Type"));
  expect(index, 'column "Contact Type" must be in the grid header').toBeGreaterThanOrEqual(0);
  const nameIndex = (await headerTexts(page)).findIndex((h) => headerIs(h, "Name"));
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

// Visible heading texts on the detail screen, without the contact name and without the Comment card.
async function detailHeadings(page: Page, contactName: string): Promise<string[]> {
  const texts = (await page.getByRole("heading").allInnerTexts()).map(norm);
  return texts
    .filter((t) => t !== "" && t !== contactName && t !== COMMENT && t !== DETAIL_TITLE)
    .sort();
}

test.describe("ST-006 grantor contact detail", () => {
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
      page.getByRole("heading", { name: COMMENT, exact: true })
        .or(page.getByText(COMMENT, { exact: true })),
      "the grantor Contact Detail must not show a Comment card",
    ).toHaveCount(0);
  });

  test("AC-1: the grantor contact detail has the same layout as the recipient detail, without Edit and Comment", async ({ page }) => {
    // Control: the recipient detail shows the Edit control and the Comment card (FR-CON-04).
    // The grantor detail must show the same headings, without the Comment card and without Edit.
    const recipientName = await openDetailByType(page, "Recipient");
    const recipientEdit = page
      .getByRole("button", { name: EDIT })
      .or(page.getByRole("link", { name: EDIT }))
      .first();
    await expect(recipientEdit, "control: the recipient Contact Detail must show an Edit control").toBeVisible();
    const recipientHeadings = await detailHeadings(page, recipientName);

    const grantorName = await openDetailByType(page, "Grantor");
    const grantorHeadings = await detailHeadings(page, grantorName);

    expect(grantorHeadings, "grantor Contact Detail must have the same headings as the recipient detail").toEqual(
      recipientHeadings,
    );
    await expect(
      page.getByRole("button", { name: EDIT }).or(page.getByRole("link", { name: EDIT })),
      "the grantor Contact Detail must not show an Edit control",
    ).toHaveCount(0);
  });
});
