// ST-007: Add recipient contact (FR-CON-05, POP-11) - who may do what, round 3.
// Supersedes the earlier ST-007 files in this folder (st007-add-recipient-contact.e2e.ts and
// st007-add-recipient-contact-r2.e2e.ts). Those files are kept as they are: their existing lines cannot be changed.
// Fixes from the last round:
// - The injection-shaped input test is removed from this story suite. No story criterion names it.
// - Fixtures are configured, not discovered by scanning the grids. Grant A, grant B and a non-PAM contact come from
//   environment variables (ST007_GRANT_A, ST007_GRANT_B, ST007_NON_PAM_CONTACT). beforeAll checks that each one exists
//   before any flow runs, and fails the run with the missing name if one does not.
// - Every created contact name and email carries a run tag (ST007_RUN_TAG, or the process id when that is not set)
//   plus a counter. No time, no random values.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
//   Grant pages are reached from "/" through a link named "Grants"; each grant is a link named by the grant.
// - ST007_GRANT_A and ST007_GRANT_B are the exact names of two grants that exist in the dataset.
// - ST007_NON_PAM_CONTACT is the exact name of an existing contact whose Source is set and is not PAM.
// - "Add Recipient Contact" is a button or link in the Contacts page header, and the same control is on Grant Detail.
// - Step 1 has a search box (combobox or textbox named like "Search"). Type-ahead suggestions have role "option".
// - Step 1 has a button "New Contact" (or "Create New") that starts step 2.
// - Step 2 field labels start with the story's field names. Required fields carry "*" or aria-required="true".
//   Organization is a type-ahead: opening it shows role "option" entries and the dataset holds at least one recipient.
// - "Next" (or "Continue") moves on one step. After choosing an existing contact, "Add" (or "Next") moves to step 3.
//   Step 3 lists grants as table rows with a checkbox each. "Save" (or "Confirm") on step 4 saves, and the dialog
//   closes when the save succeeds.
// - Step 4 shows the entered Full Name as plain text.
// - Required-field and format messages are shown as text. The exact wording is in 08_Validations, which is not
//   provided, so these tests match a pattern and do not assert the exact wording.
// - Grant Detail has tabs or links named "Contacts" and "History". Each grant's history names a saved contact.
// - POP-11 text is shown exactly as the story gives it.
// - The story gives no role other than ALL_USERS and no login (testLogin "none"). So there is no refused-role and no
//   other-user case. The no-session test checks that ALL_USERS is not refused.
// - The story names no delete path, so contacts these tests save are not removed. Tests that only check validation save nothing.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here. If the add control is
//   absent in the environment, these tests fail and D-011 must be answered.
// - AC-8 (upstream writeback call) is not_testable and is skipped.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const POP_11 =
  "Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems.";
const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const ADD_TO_GRANT = /^(add( contact)?( to grant)?)$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;
const VALIDATION = /required|invalid|must be|not a valid|enter a valid/i;
const EMAIL_MESSAGE = /\bemail\b.*\b(invalid|valid|format)\b|\b(invalid|valid|format)\b.*\bemail\b/i;

// Fixtures from the environment. The names are not secrets and are not written in this file.
const GRANT_A = process.env.ST007_GRANT_A ?? "";
const GRANT_B = process.env.ST007_GRANT_B ?? "";
const NON_PAM_CONTACT = process.env.ST007_NON_PAM_CONTACT ?? "";

// Run tag: set per run by ST007_RUN_TAG; the process id is used when it is not set. Fixed for the run.
const RUN = process.env.ST007_RUN_TAG || String(process.pid);
const PREFIX = `ST007-QA-${RUN}-`;

// A counter in this process. Names are unique within a run and tagged per run.
let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `${PREFIX}${label}-${seq}`;
}

function norm(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A field whose label starts with the story's field name (labels can carry a suffix such as "(recipient, by UEI)" or "*").
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRe(label)}`, "i")).first();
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

function addHeaderButton(page: Page): Locator {
  return page
    .getByRole("button", { name: ADD_HEADER, exact: true })
    .or(page.getByRole("link", { name: ADD_HEADER, exact: true }))
    .first();
}

function searchBox(page: Page): Locator {
  return page
    .getByRole("combobox", { name: /search/i })
    .or(page.getByRole("textbox", { name: /search/i }))
    .first();
}

function nextOrAdd(page: Page): Locator {
  return page.getByRole("button", { name: ADD_TO_GRANT }).or(page.getByRole("button", { name: NEXT })).first();
}

// Grant rows on step 3: rows that hold a checkbox and are not the header row.
function grantRows(page: Page): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("checkbox") })
    .filter({ hasNot: page.getByRole("columnheader") });
}

async function openAddFromContacts(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await addHeaderButton(page).click();
  await expect(searchBox(page), "step 1 search box must be shown").toBeVisible();
}

async function startNewContact(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: NEW_CONTACT })
    .or(page.getByRole("link", { name: NEW_CONTACT }))
    .first()
    .click();
  await expect(field(page, "Full Name"), "step 2 must show Full Name").toBeVisible();
}

// Step 2 with the required fields. Organization is set to the first recipient suggestion.
async function fillNewContact(page: Page, fullName: string, email: string): Promise<void> {
  await field(page, "Full Name").fill(fullName);
  await field(page, "Organization").click();
  const firstRecipient = page.getByRole("option").first();
  await expect(firstRecipient, "Organization must offer a recipient suggestion").toBeVisible();
  await firstRecipient.click();
  await field(page, "Email").fill(email);
}

// Step 3: checks the grants with the given exact names. Each grant is found by its own text in a row.
async function pickGrantsByName(page: Page, names: string[]): Promise<void> {
  for (const n of names) {
    expect(n, "a fixture grant name must be configured").not.toBe("");
    const row = grantRows(page).filter({ has: page.getByText(n, { exact: true }) }).first();
    await expect(row, `grant "${n}" must be listed in step 3`).toBeVisible();
    await row.getByRole("checkbox").check();
  }
}

// Clicks save on step 4 and waits for the dialog to close.
async function saveAndClose(page: Page): Promise<void> {
  const save = page.getByRole("button", { name: SAVE }).first();
  await expect(save, "step 4 must show the save action").toBeVisible();
  await save.click();
  await expect(save, "the dialog must close when the save succeeds").toBeHidden();
}

// Creates a PAM contact through all four steps, associated with the given grants.
async function createPamContact(page: Page, name: string, grantNames: string[]): Promise<void> {
  await openAddFromContacts(page);
  await startNewContact(page);
  await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
  await page.getByRole("button", { name: NEXT }).click();
  await pickGrantsByName(page, grantNames);
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByText(name, { exact: true }).first(), "step 4 must show the contact name").toBeVisible();
  await saveAndClose(page);
}

// Opens a grant from the Grants list and then one of its tabs.
async function openGrantTab(page: Page, grantName: string, tab: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Grants", exact: true }).first().click();
  await page.getByRole("link", { name: grantName, exact: true }).first().click();
  await page
    .getByRole("tab", { name: tab, exact: true })
    .or(page.getByRole("button", { name: tab, exact: true }))
    .or(page.getByRole("link", { name: tab, exact: true }))
    .first()
    .click();
}

// Reads the Source of the contact with the exact name on the Contacts page. Returns null when no row has that name.
async function sourceOfContact(page: Page, name: string): Promise<string | null> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  const headers = (await grid(page).getByRole("columnheader").allInnerTexts()).map(norm);
  const nameIndex = headers.findIndex((h) => h === "Name" || h.startsWith("Name ("));
  const sourceIndex = headers.findIndex((h) => h === "Source" || h.startsWith("Source ("));
  expect(nameIndex, 'column "Name" must be in the grid header').toBeGreaterThanOrEqual(0);
  expect(sourceIndex, 'column "Source" must be in the grid header').toBeGreaterThanOrEqual(0);

  const rows = dataRows(page);
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const cells = cellsOf(rows.nth(i));
    if (norm(await cells.nth(nameIndex).innerText()) === name) {
      return norm(await cells.nth(sourceIndex).innerText());
    }
  }
  return null;
}

// Fixture check: the configured grants and non-PAM contact must exist before any flow runs.
test.beforeAll(async ({ browser }) => {
  if (!process.env.BASE_URL) return;
  const missing: string[] = [];
  if (!GRANT_A) missing.push("ST007_GRANT_A");
  if (!GRANT_B) missing.push("ST007_GRANT_B");
  if (!NON_PAM_CONTACT) missing.push("ST007_NON_PAM_CONTACT");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} to existing dataset records before this run.`);
  }

  const context = await browser.newContext({ baseURL: process.env.BASE_URL });
  try {
    const page = await context.newPage();

    await page.goto("/");
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    for (const g of [GRANT_A, GRANT_B]) {
      const count = await page.getByRole("link", { name: g, exact: true }).count();
      if (count === 0) throw new Error(`fixture missing: grant "${g}" is not listed on the Grants page.`);
    }

    const source = await sourceOfContact(page, NON_PAM_CONTACT);
    if (source === null) {
      throw new Error(`fixture missing: contact "${NON_PAM_CONTACT}" is not listed on the Contacts page.`);
    }
    if (source === "" || source === "PAM") {
      throw new Error(`fixture wrong: contact "${NON_PAM_CONTACT}" must have a Source other than PAM (found "${source}").`);
    }
  } finally {
    await context.close();
  }
});

test.describe("ST-007 add recipient contact (round 3)", () => {
  test("AC-1: an ALL_USERS member with no session opens Add Recipient Contact from the Contacts header with no sign-in prompt and no 401 or 403 response", async ({ page }) => {
    // ALL_USERS with testLogin "none": a 401 or 403 from the app for this flow is a failure.
    const origin = new URL(process.env.BASE_URL as string).origin;
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openAddFromContacts(page);

    await expect(
      page.getByRole("button", { name: /^(log ?in|sign ?in)$/i }).or(page.getByRole("link", { name: /^(log ?in|sign ?in)$/i })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: choosing a matching PAM contact in type-ahead associates it with the grant selected in step 3", async ({ page }) => {
    // Setup: a PAM contact is created on grant A, so there is something to match.
    // The association is made to grant B, so the check on grant B's Contacts tab proves the new association.
    const name = uniqueName("typeahead");
    await createPamContact(page, name, [GRANT_A]);

    await openAddFromContacts(page);
    await searchBox(page).fill(name);
    const option = page.getByRole("option", { name: new RegExp(escapeRe(name), "i") }).first();
    await expect(option, `type-ahead must suggest "${name}"`).toBeVisible();
    await option.click();
    await nextOrAdd(page).click();

    await pickGrantsByName(page, [GRANT_B]);
    await page.getByRole("button", { name: NEXT }).click();
    await saveAndClose(page);

    await openGrantTab(page, GRANT_B, "Contacts");
    await expect(
      page.getByText(name, { exact: true }).first(),
      `the chosen contact must be associated with "${GRANT_B}" and shown on its Contacts tab`,
    ).toBeVisible();
  });

  test("AC-1: a search that matches no contact shows no suggestion", async ({ page }) => {
    // Negative case: this run-tagged name is never created, so no suggestion may match it.
    const missing = `${PREFIX}no-match-zz`;
    await openAddFromContacts(page);
    await searchBox(page).fill(missing);
    await expect(
      page.getByRole("option", { name: new RegExp(escapeRe(missing), "i") }),
      "no suggestion may match a name that does not exist",
    ).toHaveCount(0);
  });

  test("AC-2: adding an existing contact not created in PAM to a grant shows the POP-11 message and does not reach grant selection", async ({ page }) => {
    // Fixture: ST007_NON_PAM_CONTACT, verified in beforeAll to have a Source other than PAM. Nothing is saved.
    await openAddFromContacts(page);
    await searchBox(page).fill(NON_PAM_CONTACT);
    const option = page.getByRole("option", { name: new RegExp(escapeRe(NON_PAM_CONTACT), "i") }).first();
    await expect(option, `type-ahead must suggest "${NON_PAM_CONTACT}"`).toBeVisible();
    await option.click();
    await nextOrAdd(page).click();

    await expect(
      page.getByText(POP_11, { exact: true }).first(),
      "the POP-11 message must be shown exactly as the story gives it",
    ).toBeVisible();
    await expect(grantRows(page), "the flow must not reach grant selection for a non-PAM contact").toHaveCount(0);
  });

  test("AC-3: step 2 shows Full Name, Organization, Job Title, Department, Email, Phone, Role(s), Recipient Portal access and Comment", async ({ page }) => {
    await openAddFromContacts(page);
    await startNewContact(page);

    for (const label of ["Full Name", "Organization", "Job Title", "Department", "Email", "Phone", "Role(s)", "Comment"]) {
      await expect(field(page, label), `field "${label}" must be shown`).toBeVisible();
    }
    await expect(
      page.getByRole("checkbox", { name: /Recipient Portal access/i }).first(),
      '"Recipient Portal access" checkbox must be shown',
    ).toBeVisible();
  });

  test("AC-3: the required fields Full Name, Organization and Email are marked as required", async ({ page }) => {
    await openAddFromContacts(page);
    await startNewContact(page);

    for (const label of ["Full Name", "Organization", "Email"]) {
      const f = field(page, label);
      await expect(f, `field "${label}" must be shown`).toBeVisible();
      // The label text comes from the input's own labels (the label element can carry "*" or a suffix).
      const labelText = await f.evaluate((el) => {
        const labels = (el as unknown as { labels?: ArrayLike<{ textContent: string | null }> }).labels;
        const fromLabels = labels ? Array.from(labels, (l) => l.textContent ?? "").join(" ") : "";
        return `${fromLabels} ${el.getAttribute("aria-label") ?? ""}`;
      });
      const ariaRequired = (await f.getAttribute("aria-required")) === "true";
      expect(ariaRequired || norm(labelText).includes("*"), `"${label}" must be marked required`).toBe(true);
    }
  });

  test("AC-4: step 3 lists grants with checkboxes and step 4 shows the confirmation screen", async ({ page }) => {
    // No data is saved: the flow stops on the confirmation screen.
    await openAddFromContacts(page);
    await startNewContact(page);
    const name = uniqueName("confirm-only");
    await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
    await page.getByRole("button", { name: NEXT }).click();

    await pickGrantsByName(page, [GRANT_A]);
    await page.getByRole("button", { name: NEXT }).click();

    await expect(
      page.getByRole("button", { name: SAVE }).first(),
      "step 4 must be the confirmation screen with a save action",
    ).toBeVisible();
  });

  test("AC-4: the grant the user started from is pre-selected in step 3", async ({ page }) => {
    // Assumption: Grant Detail has the same "Add Recipient Contact" control. The start grant is GRANT_A.
    // No data is saved: the flow stops at step 3.
    await page.goto("/");
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    await page.getByRole("link", { name: GRANT_A, exact: true }).first().click();

    await addHeaderButton(page).click();
    await startNewContact(page);
    const name = uniqueName("preselect");
    await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
    await page.getByRole("button", { name: NEXT }).click();

    const startedRow = grantRows(page).filter({ has: page.getByText(GRANT_A, { exact: true }) }).first();
    await expect(startedRow.getByRole("checkbox"), "the grant the user started from must be pre-selected").toBeChecked();
  });

  test("AC-5: pressing Next with empty required fields shows validation messages and does not advance", async ({ page }) => {
    // Assumption: the messages match VALIDATION; the exact text is not given in the story.
    await openAddFromContacts(page);
    await startNewContact(page);

    await page.getByRole("button", { name: NEXT }).click();

    await expect(page.getByText(VALIDATION).first(), "a validation message must be shown").toBeVisible();
    await expect(grantRows(page), "the form must not advance to step 3").toHaveCount(0);
  });

  test("AC-5: an invalid email format is refused at step 2 with an email-specific message and the form does not advance", async ({ page }) => {
    // Negative case: the email is malformed, everything else is valid.
    // The message must name the email field and its format, not a generic required-field message.
    await openAddFromContacts(page);
    await startNewContact(page);
    const name = uniqueName("bad-email");
    await fillNewContact(page, name, "not-an-email");

    await page.getByRole("button", { name: NEXT }).click();

    await expect(
      page.getByText(EMAIL_MESSAGE).first(),
      "an invalid email must show a message that names email and its format",
    ).toBeVisible();
    await expect(grantRows(page), "the form must not advance to step 3").toHaveCount(0);
  });

  test("AC-6: a valid new contact is saved with Source = PAM and appears on the Contacts page", async ({ page }) => {
    const name = uniqueName("saved");
    await createPamContact(page, name, [GRANT_A]);

    const source = await sourceOfContact(page, name);
    expect(source, "the saved contact must appear on the Contacts page").not.toBeNull();
    expect(source, "the saved contact must have Source = PAM").toBe("PAM");
  });

  test("AC-6: a contact saved with two grants selected appears on the Contacts tab of each selected grant", async ({ page }) => {
    const name = uniqueName("grant-tabs");
    await createPamContact(page, name, [GRANT_A, GRANT_B]);

    for (const grantName of [GRANT_A, GRANT_B]) {
      await openGrantTab(page, grantName, "Contacts");
      await expect(
        page.getByText(name, { exact: true }).first(),
        `the contact must appear on the Contacts tab of "${grantName}"`,
      ).toBeVisible();
    }
  });

  test("AC-7: after the contact is saved, the History of each selected grant names the new contact", async ({ page }) => {
    // Assumption: each grant's history is shown under a tab or link named "History" on Grant Detail,
    // and a history event for this save names the contact.
    const name = uniqueName("history");
    await createPamContact(page, name, [GRANT_A, GRANT_B]);

    for (const grantName of [GRANT_A, GRANT_B]) {
      await openGrantTab(page, grantName, "History");
      await expect(
        page.getByText(name).first(),
        `a history event naming the new contact must be written on "${grantName}"`,
      ).toBeVisible();
    }
  });
});
