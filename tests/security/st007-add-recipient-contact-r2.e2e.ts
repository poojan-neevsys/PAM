// ST-007: Add recipient contact (FR-CON-05, POP-11) - who may do what, round 2.
// Supersedes tests/security/st007-add-recipient-contact.e2e.ts. That file is kept as it was (its lines cannot be edited).
// Fixes from the last round:
// - AC-1 association: choosing an existing PAM contact now runs through grant selection and save, then the
//   chosen grant's Contacts tab is checked for the contact.
// - AC-6: a contact created with two grants selected is checked on the Contacts tab of both grants.
// - AC-5 email: the invalid-email test asserts a message that names the email field and its format.
// - AC-5 injection: kept, tied to the explicit security requirement of this test brief (injection-shaped input is
//   refused or stored as plain text and never runs). It is not a story criterion, and the test name says so.
// - Data: every created contact name and email carries a run tag (process id) plus a counter. No time, no random values.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
//   Grant pages are reached from "/" through a link named "Grants"; each grant is a link named by the grant.
// - "Add Recipient Contact" is a button or link in the Contacts page header, and the same control is on Grant Detail.
// - Step 1 has a search box (combobox or textbox named like "Search"). Type-ahead suggestions have role "option".
// - Step 1 has a button "New Contact" (or "Create New") that starts step 2.
// - Step 2 field labels start with the story's field names. Required fields carry "*" in the label or aria-required.
//   Organization is a type-ahead: opening it shows role "option" entries and the dataset holds at least one recipient.
// - "Next" (or "Continue") moves on one step. After choosing an existing contact, "Add" (or "Next") moves to step 3.
//   "Save" (or "Confirm") on step 4 saves, and the dialog closes when the save succeeds.
// - Step 3 lists grants as table rows (or list items) with a checkbox each. The dataset holds at least two grants.
// - Step 4 shows the entered Full Name as plain text.
// - Required-field and format messages are shown as text. The exact wording is in 08_Validations, which is not
//   provided, so the email message is matched by a pattern that names "email" and a format word.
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
const INJECTION_SQL = "' OR 1=1 --";
const INJECTION_SCRIPT = "<script>window.__st007_xss = 1;</script>";

// Run tag: the process id is fixed for a run and differs between runs. No time, no random values.
const RUN = String(process.pid);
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

// Step 3: checks grants from the given offset and returns their names (the first text line of each row).
async function pickGrants(page: Page, offset: number, count: number): Promise<string[]> {
  const rows = grantRows(page);
  await expect(rows.nth(offset + count - 1), `step 3 must list at least ${offset + count} grants`).toBeVisible();
  const names: string[] = [];
  for (let i = offset; i < offset + count; i++) {
    const row = rows.nth(i);
    await row.getByRole("checkbox").check();
    const lines = (await row.innerText()).split("\n").map(norm).filter((t) => t !== "");
    names.push(lines[0] ?? "");
  }
  for (const n of names) {
    expect(n, "a grant name must be read from step 3").not.toBe("");
  }
  return names;
}

// Clicks save on step 4 and waits for the dialog to close.
async function saveAndClose(page: Page): Promise<void> {
  const save = page.getByRole("button", { name: SAVE }).first();
  await expect(save, "step 4 must show the save action").toBeVisible();
  await save.click();
  await expect(save, "the dialog must close when the save succeeds").toBeHidden();
}

// Creates a PAM contact through all four steps, associated with the first grantCount grants.
// Returns the grant names it was added to.
async function createPamContact(page: Page, name: string, grantCount: number): Promise<string[]> {
  await openAddFromContacts(page);
  await startNewContact(page);
  await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
  await page.getByRole("button", { name: NEXT }).click();
  const grantNames = await pickGrants(page, 0, grantCount);
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByText(name, { exact: true }).first(), "step 4 must show the contact name").toBeVisible();
  await saveAndClose(page);
  return grantNames;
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

// Finds a contact on the Contacts page whose Source is set and is not PAM. Read only.
async function findNonPamContactName(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  const headers = (await grid(page).getByRole("columnheader").allInnerTexts()).map(norm);
  const nameIndex = headers.findIndex((h) => h === "Name" || h.startsWith("Name ("));
  const sourceIndex = headers.findIndex((h) => h === "Source" || h.startsWith("Source ("));
  expect(nameIndex, 'column "Name" must be in the grid header').toBeGreaterThanOrEqual(0);
  expect(sourceIndex, 'column "Source" must be in the grid header').toBeGreaterThanOrEqual(0);

  const rows = grid(page).getByRole("row").filter({ has: page.locator('td, [role="cell"], [role="gridcell"]') });
  const count = await rows.count();
  for (let i = 0; i < count; i++) {
    const cells = rows.nth(i).locator('td, [role="cell"], [role="gridcell"]');
    const source = norm(await cells.nth(sourceIndex).innerText());
    if (source !== "" && source !== "PAM") {
      return norm(await cells.nth(nameIndex).innerText());
    }
  }
  throw new Error("no contact with a Source other than PAM is listed on the Contacts page");
}

test.describe("ST-007 add recipient contact (round 2)", () => {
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
    // Setup: a PAM contact is created first on grant 0, so there is something to match.
    // The association is made to grant 1, so the check on grant 1's Contacts tab proves the new association.
    const name = uniqueName("typeahead");
    await createPamContact(page, name, 1);

    await openAddFromContacts(page);
    await searchBox(page).fill(name);
    const option = page.getByRole("option", { name: new RegExp(escapeRe(name), "i") }).first();
    await expect(option, `type-ahead must suggest "${name}"`).toBeVisible();
    await option.click();
    await nextOrAdd(page).click();

    const [grantName] = await pickGrants(page, 1, 1);
    await page.getByRole("button", { name: NEXT }).click();
    await saveAndClose(page);

    await openGrantTab(page, grantName, "Contacts");
    await expect(
      page.getByText(name, { exact: true }).first(),
      `the chosen contact must be associated with "${grantName}" and shown on its Contacts tab`,
    ).toBeVisible();
  });

  test("AC-1: a search that matches no contact shows no suggestion", async ({ page }) => {
    // Negative case: this name is never created by these tests, so no suggestion may match it.
    const missing = `ST007-QA-${RUN}-no-match-zz`;
    await openAddFromContacts(page);
    await searchBox(page).fill(missing);
    await expect(
      page.getByRole("option", { name: new RegExp(escapeRe(missing), "i") }),
      "no suggestion may match a name that does not exist",
    ).toHaveCount(0);
  });

  test("AC-2: adding an existing contact not created in PAM to a grant shows the POP-11 message", async ({ page }) => {
    // Assumption: the dataset holds a contact whose Source is not PAM (read from the Contacts grid, not changed).
    const nonPam = await findNonPamContactName(page);
    expect(nonPam, "a non-PAM contact name must be read from the grid").not.toBe("");

    await openAddFromContacts(page);
    await searchBox(page).fill(nonPam);
    const option = page.getByRole("option", { name: new RegExp(escapeRe(nonPam), "i") }).first();
    await expect(option, `type-ahead must suggest "${nonPam}"`).toBeVisible();
    await option.click();
    await nextOrAdd(page).click();

    await expect(
      page.getByText(POP_11, { exact: true }).first(),
      "the POP-11 message must be shown exactly as the story gives it",
    ).toBeVisible();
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
    await fillNewContact(page, uniqueName("confirm-only"), `st007.confirm.${RUN}.${seq}@example.com`);
    await page.getByRole("button", { name: NEXT }).click();

    const [grantName] = await pickGrants(page, 0, 1);
    expect(grantName, "a grant name must be read from step 3").not.toBe("");
    await page.getByRole("button", { name: NEXT }).click();

    await expect(
      page.getByRole("button", { name: SAVE }).first(),
      "step 4 must be the confirmation screen with a save action",
    ).toBeVisible();
  });

  test("AC-4: the grant the user started from is pre-selected in step 3", async ({ page }) => {
    // Assumption: Grant Detail has the same "Add Recipient Contact" control, and the first grant link on "/Grants" is a grant.
    // No data is saved: the flow stops at step 3.
    await page.goto("/");
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    const grantLink = grid(page).getByRole("link").first();
    const grantName = norm(await grantLink.innerText());
    expect(grantName, "a grant link must be read from the Grants list").not.toBe("");
    await grantLink.click();

    await addHeaderButton(page).click();
    await startNewContact(page);
    await fillNewContact(page, uniqueName("preselect"), `st007.preselect.${RUN}.${seq}@example.com`);
    await page.getByRole("button", { name: NEXT }).click();

    const startedRow = page.getByRole("row").filter({ hasText: grantName }).first();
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
    await fillNewContact(page, uniqueName("bad-email"), "not-an-email");

    await page.getByRole("button", { name: NEXT }).click();

    await expect(
      page.getByText(EMAIL_MESSAGE).first(),
      "an invalid email must show a message that names email and its format",
    ).toBeVisible();
    await expect(grantRows(page), "the form must not advance to step 3").toHaveCount(0);
  });

  test("AC-5: injection-shaped Full Name and Comment are refused or kept as plain text and never run (security requirement of this test brief, not a story criterion)", async ({ page }) => {
    // Explicit security requirement of this brief: injection-shaped input is refused, or stored and shown as plain text,
    // and never executes. Nothing is saved: the flow stops at step 2 or step 4.
    let dialogs = 0;
    const serverErrors: number[] = [];
    page.on("dialog", async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });
    page.on("response", (response) => {
      if (response.status() >= 500) serverErrors.push(response.status());
    });

    await openAddFromContacts(page);
    await startNewContact(page);
    await fillNewContact(page, INJECTION_SQL, `st007.injection.${RUN}.${seq}@example.com`);
    await field(page, "Comment").fill(INJECTION_SCRIPT);

    await page.getByRole("button", { name: NEXT }).click();

    // Either a validation message is shown, or the form advances. Anything else is a failure.
    const advanced = grantRows(page);
    await expect(
      advanced.or(page.getByText(VALIDATION).first()).first(),
      "the value must be refused with a message or accepted and shown as plain text",
    ).toBeVisible();

    if (await advanced.first().isVisible()) {
      await pickGrants(page, 0, 1);
      await page.getByRole("button", { name: NEXT }).click();
      await expect(
        page.getByText(INJECTION_SQL, { exact: true }).first(),
        "the injection-shaped name must be shown as plain text on step 4",
      ).toBeVisible();
    }

    const executed = await page.evaluate(() => (window as unknown as Record<string, unknown>).__st007_xss);
    expect(executed, "the <script> value must not execute").toBeUndefined();
    expect(dialogs, "no script dialog expected").toBe(0);
    expect(serverErrors, "no 5xx responses expected").toEqual([]);
  });

  test("AC-6: a valid new contact is saved with Source = PAM and appears on the Contacts page", async ({ page }) => {
    const name = uniqueName("saved");
    await createPamContact(page, name, 1);

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    const row = grid(page).getByRole("row").filter({ hasText: name }).first();
    await expect(row, "the saved contact must appear on the Contacts page").toBeVisible();
    await expect(row.getByText("PAM", { exact: true }), "the saved contact must have Source = PAM").toBeVisible();
  });

  test("AC-6: a contact saved with two grants selected appears on the Contacts tab of each selected grant", async ({ page }) => {
    // Assumption: the dataset holds at least two grants, and "/Grants" lists each as a link.
    const name = uniqueName("grant-tabs");
    const grantNames = await createPamContact(page, name, 2);
    expect(grantNames.length, "two grants must be selected in step 3").toBe(2);

    for (const grantName of grantNames) {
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
    const grantNames = await createPamContact(page, name, 2);

    for (const grantName of grantNames) {
      await openGrantTab(page, grantName, "History");
      await expect(
        page.getByText(name).first(),
        `a history event naming the new contact must be written on "${grantName}"`,
      ).toBeVisible();
    }
  });
});
