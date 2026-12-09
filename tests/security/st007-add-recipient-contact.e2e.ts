// ST-007: Add recipient contact (FR-CON-05, POP-11) - who may do what.
// Focus: ALL_USERS access with no session, the POP-11 refusal for contacts not created in PAM,
// required-field and format validation, injection-shaped input on the form, and the Source = PAM rule.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
//   Grant pages are reached from "/" through a link named "Grants", and the first grant link is a grant.
// - "Add Recipient Contact" is a button or link in the Contacts page header. The same name is used on Grant Detail.
// - Step 1 has a search box (combobox or textbox named like "Search"). Type-ahead suggestions are role "option".
// - Step 1 has a button "New Contact" (or "Create New") that starts step 2.
// - Step 2 labels are the story's field names. Required fields carry "*" in the label or aria-required.
//   Organization is a type-ahead: opening it shows role "option" entries and the dataset holds at least one recipient.
// - "Next" (or "Continue") moves on one step. "Save" (or "Confirm") on step 4 saves the contact, and the dialog
//   closes when the save succeeds.
// - Step 3 lists grants as table rows or list items, each with a checkbox. The first checkbox is a grant row.
// - Step 4 shows the entered Full Name as plain text.
// - Required-field and format messages are shown as text or role "alert". The exact text is in 08_Validations,
//   which is not provided, so these tests match a generic pattern and do not assert the exact wording.
// - Grant Detail has tabs or links named "Contacts" and "History".
// - POP-11 text is shown exactly as the story gives it. The trigger that adds a contact to a grant is a button
//   named "Add", "Add Contact" or "Add Contact to grant" (or "Next" if the flow has no separate Add step).
// - The story gives no role other than ALL_USERS and no login (testLogin "none"). So there is no refused-role or
//   other-user case. The no-session test below checks that ALL_USERS is not refused.
// - Tests create contacts with the fixed prefix "ST007-QA-" and a counter. The story names no delete path, so
//   the contacts these tests save are not removed. Tests that only check validation or the form save nothing.
// - Open decision D-011 (contact/assignment edits off in production) is not decided here. If the add control
//   is absent in the environment, these tests fail and D-011 must be answered.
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
const PREFIX = "ST007-QA-";
const INJECTION_SQL = "' OR 1=1 --";
const INJECTION_SCRIPT = "<script>window.__st007_xss = 1;</script>";

// A fixed prefix and a counter. No time, no random values, so names are repeatable within a run.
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

// Label text, optionally followed by "*".
function labelRe(text: string): RegExp {
  return new RegExp(`^${escapeRe(text)}\\s*\\*?$`, "i");
}

function field(page: Page, label: string): Locator {
  return page.getByLabel(labelRe(label)).first();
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

// Step 2 with the required fields. Organization is the first recipient suggestion.
async function fillNewContact(page: Page, fullName: string, email: string): Promise<void> {
  await field(page, "Full Name").fill(fullName);
  await field(page, "Organization").click();
  const firstRecipient = page.getByRole("option").first();
  await expect(firstRecipient, "Organization must offer a recipient suggestion").toBeVisible();
  await firstRecipient.click();
  await field(page, "Email").fill(email);
}

// Step 3: checks the first grant and returns its name (the first text line of its row).
async function pickFirstGrant(page: Page): Promise<string> {
  const box = page.getByRole("checkbox").first();
  await expect(box, "step 3 must list grants with checkboxes").toBeVisible();
  await box.check();
  const row = box.locator("xpath=ancestor::*[self::tr or self::li or @role='row'][1]");
  const lines = (await row.innerText()).split("\n").map(norm).filter((t) => t !== "");
  return lines[0] ?? "";
}

// Creates a contact in PAM through all four steps and saves it. Returns the grant name it was added to.
async function createPamContact(page: Page, name: string): Promise<string> {
  await openAddFromContacts(page);
  await startNewContact(page);
  await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
  await page.getByRole("button", { name: NEXT }).click();
  const grantName = await pickFirstGrant(page);
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByText(name, { exact: true }).first(), "step 4 must show the contact name").toBeVisible();
  const save = page.getByRole("button", { name: SAVE }).first();
  await save.click();
  await expect(save, "the dialog must close when the save succeeds").toBeHidden();
  return grantName;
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

test.describe("ST-007 add recipient contact", () => {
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

  test("AC-1: step 1 type-ahead suggests a matching PAM contact, and choosing it moves on to the grant step", async ({ page }) => {
    // Setup: a PAM contact is created first, so there is something to match.
    const name = uniqueName("typeahead");
    await createPamContact(page, name);

    await openAddFromContacts(page);
    await searchBox(page).fill(name);
    const option = page.getByRole("option", { name: new RegExp(escapeRe(name), "i") }).first();
    await expect(option, `type-ahead must suggest "${name}"`).toBeVisible();
    await option.click();
    await page.getByRole("button", { name: ADD_TO_GRANT }).or(page.getByRole("button", { name: NEXT })).first().click();

    await expect(page.getByRole("checkbox").first(), "choosing the contact must move on to the grant step").toBeVisible();
  });

  test("AC-1: a search that matches no contact shows no suggestion", async ({ page }) => {
    // Negative case: this name is never created by these tests, so no suggestion may match it.
    const missing = `${PREFIX}no-match-${seq + 1}-zz`;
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
    await page.getByRole("button", { name: ADD_TO_GRANT }).or(page.getByRole("button", { name: NEXT })).first().click();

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
      const marked = page
        .getByText(new RegExp(`^${escapeRe(label)}\\s*\\*$`))
        .or(field(page, label).and(page.locator('[aria-required="true"]')));
      await expect(marked.first(), `"${label}" must be marked required`).toBeVisible();
    }
  });

  test("AC-4: step 3 lists grants with checkboxes and step 4 shows the confirmation screen", async ({ page }) => {
    // No data is saved: the flow stops on the confirmation screen.
    await openAddFromContacts(page);
    await startNewContact(page);
    await fillNewContact(page, uniqueName("confirm-only"), "st007-confirm-only@example.com");
    await page.getByRole("button", { name: NEXT }).click();

    const grantName = await pickFirstGrant(page);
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
    await fillNewContact(page, uniqueName("preselect"), "st007-preselect@example.com");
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
    await expect(page.getByRole("checkbox").first(), "the form must not advance to step 3").toHaveCount(0);
  });

  test("AC-5: an invalid email format is refused at step 2 and the form does not advance", async ({ page }) => {
    // Negative case: the email is malformed, everything else is valid.
    await openAddFromContacts(page);
    await startNewContact(page);
    await fillNewContact(page, uniqueName("bad-email"), "not-an-email");

    await page.getByRole("button", { name: NEXT }).click();

    await expect(page.getByText(VALIDATION).first(), "an invalid email must show a validation message").toBeVisible();
    await expect(page.getByRole("checkbox").first(), "the form must not advance to step 3").toHaveCount(0);
  });

  test("AC-5: an injection-shaped Full Name and Comment are refused or kept as plain text and never run", async ({ page }) => {
    // Nothing is saved: the flow stops at step 2 or step 4.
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
    await fillNewContact(page, INJECTION_SQL, "st007-injection@example.com");
    await field(page, "Comment").fill(INJECTION_SCRIPT);

    await page.getByRole("button", { name: NEXT }).click();

    // Either a validation message is shown, or the form advances. Anything else is a failure.
    const advanced = page.getByRole("checkbox").first();
    await expect(
      advanced.or(page.getByText(VALIDATION).first()),
      "the value must be refused with a message or accepted and shown as plain text",
    ).toBeVisible();

    if (await advanced.isVisible()) {
      await pickFirstGrant(page);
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
    await createPamContact(page, name);

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    const row = grid(page).getByRole("row").filter({ hasText: name }).first();
    await expect(row, "the saved contact must appear on the Contacts page").toBeVisible();
    await expect(row.getByText("PAM", { exact: true }), "the saved contact must have Source = PAM").toBeVisible();
  });

  test("AC-6: the saved contact appears on the Contacts tab of the grant it was added to", async ({ page }) => {
    // Assumption: "/Grants" lists the grant as a link, and Grant Detail has a tab named "Contacts".
    const name = uniqueName("grant-tab");
    const grantName = await createPamContact(page, name);
    expect(grantName, "the grant name must be read in step 3").not.toBe("");

    await page.goto("/");
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    await page.getByRole("link", { name: grantName, exact: true }).first().click();
    await page
      .getByRole("tab", { name: "Contacts", exact: true })
      .or(page.getByRole("button", { name: "Contacts", exact: true }))
      .or(page.getByRole("link", { name: "Contacts", exact: true }))
      .first()
      .click();

    await expect(page.getByText(name, { exact: true }).first(), "the contact must appear on the grant's Contacts tab").toBeVisible();
  });

  test("AC-7: after the contact is saved, the grant's history shows an event that names the contact", async ({ page }) => {
    // Assumption: each grant's history is shown under a tab or link named "History" on Grant Detail,
    // and a history event for this save names the contact.
    const name = uniqueName("history");
    const grantName = await createPamContact(page, name);
    expect(grantName, "the grant name must be read in step 3").not.toBe("");

    await page.goto("/");
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    await page.getByRole("link", { name: grantName, exact: true }).first().click();
    await page
      .getByRole("tab", { name: "History", exact: true })
      .or(page.getByRole("button", { name: "History", exact: true }))
      .or(page.getByRole("link", { name: "History", exact: true }))
      .first()
      .click();

    await expect(
      page.getByText(name).first(),
      "a history event naming the new contact must be written on the grant",
    ).toBeVisible();
  });
});
