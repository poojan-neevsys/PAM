// ST-008: Edit recipient contact (FR-CON-06, POP-12, POP-13) - who may do what (round 2).
//
// Scope: the role and ownership rules in the story, plus the history rule (AC-3).
// Removed from round 1: injection-shaped input checks and no-session / 401 / 403 checks.
// The criteria do not require them, so they are not asserted here.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - "Add Recipient Contact" is a button or link on the Contacts page. Step 1 has a search box and a "New Contact"
//   control. Step 2 has "Full Name", "Organization", "Email" and "Comment" fields. Step 3 lists grants as rows with
//   a checkbox each. This mirrors the ST-007 flow; the story does not name these controls.
// - ST008_GRANT is the exact name of an existing grant. It is used only to create a PAM contact for these tests.
// - ST008_NON_PAM_CONTACT is the exact name of an existing contact whose source is not PAM. These tests only open
//   that contact's edit form and press Cancel. They never save a change to it.
// - ST008_RUN_TAG is an optional fixed tag for this run (default "r2"). Names are prefixed with it so that data from
//   earlier runs is not matched. No time or random value is used.
// - Each contact is opened from the Contacts page by its exact name, then through an "Edit" control. The edit form
//   shows its fields as labelled inputs. A read-only field is an input that is readonly or disabled.
// - The story gives the field names Email and Comment. "Full Name" is taken from the ST-007 flow and is checked
//   only as an example of an editable field on a PAM-created contact.
// - Roles: the story names only ALL_USERS and testLogin is "none", so there is no wrong role and no other-user
//   account to test. The ownership rule in the story is the source rule: a contact not created in PAM may change
//   only its Comment. That is the "another user's data" check used here.
// - The POP-12 / POP-13 message is shown on the edit form with Cancel and Save buttons.
// - Save commits the change and closes the form. Cancel discards the change and closes the form.
// - Email's info icon is a button or image named like "info". Hovering it shows text about the upstream key.
//   The exact wording is not given, so it is matched by pattern.
// - The contact history view is a tab, button or link named "History" on the contact page. Each event shows the old
//   and new values as plain text. AC-3 is "unclear" in the story, so the check is that both values appear.
// - Open decision D-011 (contact edits and upstream writeback are off in production) is not decided here. If the
//   edit control is absent in the environment, these tests fail and D-011 must be answered.
// - No delete path is named in the story. Only contacts created by these tests are created, and only run-tagged
//   names are used.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const POP_PAM =
  "Users are able to edit all fields for Recipient Contacts that were originally created in PAM.";
const POP_OTHER =
  "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system.";
const INFO_EMAIL_KEY = /upstream key/i;
const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const CANCEL = /^cancel$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;

// Fixtures from the environment. Names are not written in this file.
const GRANT = process.env.ST008_GRANT ?? "";
const NON_PAM_CONTACT = process.env.ST008_NON_PAM_CONTACT ?? "";

const RUN = process.env.ST008_RUN_TAG || "r2";
const PREFIX = `ST008-QA-${RUN}-`;

let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `${PREFIX}${label}-${seq}`;
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A field whose label starts with the given text (labels can carry "*" or a suffix).
function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRe(label)}`, "i")).first();
}

function saveButton(page: Page): Locator {
  return page.getByRole("button", { name: SAVE }).first();
}

function cancelButton(page: Page): Locator {
  return page.getByRole("button", { name: CANCEL }).first();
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

function grantRows(page: Page): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("checkbox") })
    .filter({ hasNot: page.getByRole("columnheader") });
}

// Opens the edit form of a contact from the Contacts page by its exact name.
async function openEdit(page: Page, name: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await page
    .getByRole("link", { name, exact: true })
    .or(page.getByText(name, { exact: true }))
    .first()
    .click();
  await page
    .getByRole("button", { name: /^edit( recipient contact)?$/i })
    .or(page.getByRole("link", { name: /^edit( recipient contact)?$/i }))
    .first()
    .click();
  await expect(field(page, "Comment"), "the edit form must show the Comment field").toBeVisible();
}

// Opens a tab, button or link named `tab` on the contact page.
async function openContactTab(page: Page, name: string, tab: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await page
    .getByRole("link", { name, exact: true })
    .or(page.getByText(name, { exact: true }))
    .first()
    .click();
  await page
    .getByRole("tab", { name: tab, exact: true })
    .or(page.getByRole("button", { name: tab, exact: true }))
    .or(page.getByRole("link", { name: tab, exact: true }))
    .first()
    .click();
}

// Creates a PAM contact with a comment through the add flow. Only run-tagged names are created.
async function createPamContact(page: Page, name: string, comment: string): Promise<void> {
  expect(GRANT, "ST008_GRANT must be configured").not.toBe("");
  await page.goto("/");
  await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  await addHeaderButton(page).click();
  await expect(searchBox(page), "step 1 search box must be shown").toBeVisible();

  await page
    .getByRole("button", { name: NEW_CONTACT })
    .or(page.getByRole("link", { name: NEW_CONTACT }))
    .first()
    .click();
  await expect(field(page, "Full Name"), "step 2 must show Full Name").toBeVisible();

  await field(page, "Full Name").fill(name);
  await field(page, "Organization").click();
  const firstRecipient = page.getByRole("option").first();
  await expect(firstRecipient, "Organization must offer a recipient suggestion").toBeVisible();
  await firstRecipient.click();
  await field(page, "Email").fill(`${name.toLowerCase()}@example.com`);
  await field(page, "Comment").fill(comment);
  await page.getByRole("button", { name: NEXT }).click();

  const row = grantRows(page).filter({ has: page.getByText(GRANT, { exact: true }) }).first();
  await expect(row, `grant "${GRANT}" must be listed in step 3`).toBeVisible();
  await row.getByRole("checkbox").check();
  await page.getByRole("button", { name: NEXT }).click();

  await expect(page.getByText(name, { exact: true }).first(), "step 4 must show the contact name").toBeVisible();
  await expect(saveButton(page), "step 4 must show the save action").toBeVisible();
  await saveButton(page).click();
  await expect(saveButton(page), "the dialog must close when the save succeeds").toBeHidden();
}

test.beforeAll(async () => {
  if (!process.env.BASE_URL) return;
  const missing: string[] = [];
  if (!GRANT) missing.push("ST008_GRANT");
  if (!NON_PAM_CONTACT) missing.push("ST008_NON_PAM_CONTACT");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} before this run.`);
  }
});

test.describe("ST-008 edit recipient contact - who may do what (round 2)", () => {
  // ---------- AC-1: contact created in PAM (allowed role succeeds; Email is the protected key) ----------

  test("AC-1: a PAM-created contact opens with the editable fields editable and Email read-only", async ({ page }) => {
    // Assumption: "Full Name" is an editable field on the edit form; other fields are not named in the story.
    const name = uniqueName("edit-fields");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    await expect(field(page, "Comment"), "Comment must be editable on a PAM-created contact").toBeEditable();
    await expect(field(page, "Full Name"), "Full Name must be editable on a PAM-created contact").toBeEditable();
    // Negative case: Email is the Upstream key and must be read-only.
    await expect(field(page, "Email"), "Email must be read-only, not editable").not.toBeEditable();
    await cancelButton(page).click();
  });

  test("AC-1: the Email field has an info icon whose text says email is the Upstream key and a new contact must be created", async ({ page }) => {
    const name = uniqueName("edit-info");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    const info = page
      .getByRole("button", { name: /info/i })
      .or(page.getByRole("img", { name: /info/i }))
      .first();
    await expect(info, "an info icon must be shown for Email").toBeVisible();
    await info.hover();
    await expect(page.getByText(INFO_EMAIL_KEY).first(), "the info text must say email is the Upstream key").toBeVisible();
    await expect(page.getByText(/new contact/i).first(), "the info text must say a new contact must be created").toBeVisible();
    await cancelButton(page).click();
  });

  test("AC-1: the edit form shows the POP-13 message exactly, with Cancel and Save buttons", async ({ page }) => {
    const name = uniqueName("edit-pop13");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    await expect(page.getByText(POP_PAM, { exact: true }).first(), "the POP-13 message must be shown exactly").toBeVisible();
    await expect(cancelButton(page), "a Cancel button must be shown").toBeVisible();
    await expect(saveButton(page), "a Save button must be shown").toBeVisible();
    await cancelButton(page).click();
  });

  test("AC-1: a PAM-created contact does not show the POP-12 message for other sources", async ({ page }) => {
    // Wrong-source negative: the other-source message must not appear on a PAM-created contact.
    const name = uniqueName("edit-wrong-msg");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    await expect(page.getByText(POP_OTHER, { exact: true }), "the other-source message must not show for a PAM contact").toHaveCount(0);
    await cancelButton(page).click();
  });

  // ---------- AC-2: contact from another source (other source's data is refused) ----------

  test("AC-2: the edit form of a non-PAM contact shows the POP-12 message exactly, with Cancel and Save buttons", async ({ page }) => {
    // Opened and cancelled only. The non-PAM contact is not changed.
    expect(NON_PAM_CONTACT, "ST008_NON_PAM_CONTACT must be configured").not.toBe("");
    await openEdit(page, NON_PAM_CONTACT);

    await expect(page.getByText(POP_OTHER, { exact: true }).first(), "the POP-12 message must be shown exactly").toBeVisible();
    await expect(cancelButton(page), "a Cancel button must be shown").toBeVisible();
    await expect(saveButton(page), "a Save button must be shown").toBeVisible();
    // Wrong-message negative: the PAM message must not show for a non-PAM contact.
    await expect(page.getByText(POP_PAM, { exact: true }), "the PAM message must not show for a non-PAM contact").toHaveCount(0);
    await cancelButton(page).click();
  });

  test("AC-2: on a non-PAM contact only Comment is editable; Full Name and Email are refused", async ({ page }) => {
    // Negative case (another source's data): every field except Comment must refuse edits.
    // Opened and cancelled only. The non-PAM contact is not changed.
    expect(NON_PAM_CONTACT, "ST008_NON_PAM_CONTACT must be configured").not.toBe("");
    await openEdit(page, NON_PAM_CONTACT);

    await expect(field(page, "Comment"), "Comment must be editable on a non-PAM contact").toBeEditable();
    for (const label of ["Full Name", "Email"]) {
      await expect(field(page, label), `"${label}" must not be editable on a non-PAM contact`).not.toBeEditable();
    }
    await cancelButton(page).click();
  });

  // ---------- AC-3: history event on save ----------

  test("AC-3: saving a changed Comment writes a history event with the old and new values", async ({ page }) => {
    // Assumption: the History tab on the contact page shows each event with its old and new values as plain text.
    const name = uniqueName("hist-save");
    const oldValue = `${PREFIX}old-comment`;
    const newValue = `${PREFIX}new-comment`;
    await createPamContact(page, name, oldValue);

    await openEdit(page, name);
    await field(page, "Comment").fill(newValue);
    await saveButton(page).click();
    await expect(saveButton(page), "the form must close when the save succeeds").toBeHidden();

    await openContactTab(page, name, "History");
    await expect(page.getByText(oldValue, { exact: true }).first(), "the history must show the old value").toBeVisible();
    await expect(page.getByText(newValue, { exact: true }).first(), "the history must show the new value").toBeVisible();
  });

  test("AC-3: cancelling an edit writes no history event and leaves the Comment unchanged", async ({ page }) => {
    // Negative case: a change that is cancelled must not be saved or written to history.
    const name = uniqueName("hist-cancel");
    const oldValue = `${PREFIX}keep-comment`;
    const cancelledValue = `${PREFIX}cancelled-comment`;
    await createPamContact(page, name, oldValue);

    await openEdit(page, name);
    await field(page, "Comment").fill(cancelledValue);
    await cancelButton(page).click();
    await expect(saveButton(page), "the form must close when Cancel is pressed").toBeHidden();

    await openContactTab(page, name, "History");
    await expect(page.getByText(cancelledValue, { exact: true }), "no history event may hold the cancelled value").toHaveCount(0);

    await openEdit(page, name);
    await expect(field(page, "Comment"), "the Comment must keep its old value").toHaveValue(oldValue);
    await cancelButton(page).click();
  });
});
