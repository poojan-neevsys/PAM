// ST-021: Permit edit recipient contact by switch (PERM-15) - who may do what.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The story gives no paths, no controls and no refusal status code. The checks use the UI and the stored value:
//   a refused change is one that is not stored (the value after reopening the contact is the old value).
// - "Add Recipient Contact" is a button or link on the Contacts page. Step 1 has a search box and a "New Contact"
//   control. Step 2 has "Full Name", "Organization", "Email" and "Comment" fields. Step 3 lists grants as rows with a
//   checkbox each. Step 4 has a Save control. This mirrors the ST-007 flow; the story does not name these controls.
// - ST021_GRANT is the exact name of an existing grant. It is used only to create a PAM contact for these tests.
// - ST021_NON_PAM_CONTACT is the exact name of an existing contact whose source is not PAM. It is read from the
//   environment. These tests only open its edit form and press Cancel. They never save a change to it, because that
//   would change data this run did not create.
// - ST021_RUN_TAG is an optional fixed tag for this run (default "r1"). Names are prefixed with it. No time or random
//   value is used.
// - Each contact is opened from the Contacts page by its exact name, then through an "Edit" control. The edit form
//   shows its fields as labelled inputs. A read-only field is an input that is readonly or disabled.
// - Save commits the change and closes the form. Cancel discards the change and closes the form.
// - The POP-12 / POP-13 messages are shown on the edit form with Cancel and Save buttons (the same text as ST-008).
// - "Who may do what": the story names only ALL_USERS and testLogin is "none", so there is no login, no wrong role
//   and no other-user account to test. The ownership rule in the story is the source rule: a contact not created in
//   PAM may change only its Comment. That is the "another user's data" check used here.
// - Server-side refusal of a tampered submit (the field is unlocked in the DOM and then saved) is used for PAM-created
//   contacts only. For a non-PAM contact it is not sent, because an accepted change would alter data this run did
//   not create. So the non-PAM checks are UI-level only; this gap is noted in the summary.
// - AC-1 and AC-2 run with pam.feature.contactEdit on (the default environment).
// - AC-3 runs only when ST021_CONTACT_EDIT_OFF=1 is set. The story does not say how the flag is set, and these tests
//   cannot change it. The operator declares the state of the environment with this variable.
// - No delete path is named in the story, so contacts these tests create are not removed. Only run-tagged names are used.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const POP_PAM =
  "Users are able to edit all fields for Recipient Contacts that were originally created in PAM.";
const POP_OTHER =
  "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system.";
const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const CANCEL = /^cancel$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;

// Fixtures from the environment. Names are not written in this file.
const GRANT = process.env.ST021_GRANT ?? "";
const NON_PAM_CONTACT = process.env.ST021_NON_PAM_CONTACT ?? "";
const FLAG_OFF = process.env.ST021_CONTACT_EDIT_OFF === "1";

const RUN = process.env.ST021_RUN_TAG || "r1";
const PREFIX = `ST021-QA-${RUN}-`;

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

// Records 401 and 403 responses from the app origin during a flow. ALL_USERS must never be refused.
function trackRefusals(page: Page): string[] {
  const origin = new URL(process.env.BASE_URL as string).origin;
  const refused: string[] = [];
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
      refused.push(`${response.status()} ${response.url()}`);
    }
  });
  return refused;
}

// Records native dialogs (alert/confirm/prompt). An injected script that runs would show up here.
function trackDialogs(page: Page): string[] {
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  return dialogs;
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

// Removes the readonly and disabled markers from a field in the page, then types the value. This simulates a submit
// of a field the UI has locked, so the server's check (not the UI) decides whether the change is stored.
async function forceFill(page: Page, label: string, value: string): Promise<void> {
  const el = field(page, label);
  await el.evaluate((node) => {
    node.removeAttribute("readonly");
    node.removeAttribute("disabled");
  });
  await el.fill(value);
}

// Creates a PAM contact with a comment through the add flow. Only run-tagged names are created.
async function createPamContact(page: Page, name: string, comment: string): Promise<void> {
  expect(GRANT, "ST021_GRANT must be configured").not.toBe("");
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
  if (!GRANT) missing.push("ST021_GRANT");
  if (!NON_PAM_CONTACT) missing.push("ST021_NON_PAM_CONTACT");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} before this run.`);
  }
});

test.describe("ST-021 permit edit recipient contact by switch - who may do what", () => {
  // ---------- AC-1: allowed role (ALL_USERS) on a contact created in PAM, flag on ----------

  test("AC-1: an ALL_USERS member opens the edit form of a PAM-created contact with no sign-in prompt and no 401 or 403", async ({ page }) => {
    const name = uniqueName("edit-allowed");
    await createPamContact(page, name, "initial comment");

    const refused = trackRefusals(page);
    await openEdit(page, name);

    await expect(
      page.getByRole("button", { name: /^(log ?in|sign ?in)$/i }).or(page.getByRole("link", { name: /^(log ?in|sign ?in)$/i })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    await cancelButton(page).click();
  });

  test("AC-1: Comment and Full Name are editable on a PAM-created contact", async ({ page }) => {
    const name = uniqueName("edit-fields");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    await expect(field(page, "Comment"), "Comment must be editable on a PAM-created contact").toBeEditable();
    await expect(field(page, "Full Name"), "Full Name must be editable on a PAM-created contact").toBeEditable();
    await cancelButton(page).click();
  });

  test("AC-1: the edit form of a PAM-created contact shows the POP-13 message exactly, with Cancel and Save buttons", async ({ page }) => {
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

  test("AC-1: an allowed Comment change on a PAM-created contact is stored, and SQL-injection-shaped text is kept as plain text", async ({ page }) => {
    const name = uniqueName("edit-sqli");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    const value = `${PREFIX}' OR 1=1 --`;
    const dialogs = trackDialogs(page);
    await field(page, "Comment").fill(value);
    await saveButton(page).click();
    await expect(saveButton(page), "the form must close when the save succeeds").toBeHidden();

    expect(dialogs, "no dialog may open from the input").toEqual([]);
    await openEdit(page, name);
    await expect(field(page, "Comment"), "the Comment must be stored as the exact plain text").toHaveValue(value);
    await cancelButton(page).click();
  });

  test("AC-1: a script-shaped Full Name on a PAM-created contact is stored as plain text and does not run", async ({ page }) => {
    const name = uniqueName("edit-xss");
    await createPamContact(page, name, "initial comment");
    await openEdit(page, name);

    const value = `${PREFIX}<script>alert(1)</script>`;
    const dialogs = trackDialogs(page);
    await field(page, "Full Name").fill(value);
    await saveButton(page).click();
    await expect(saveButton(page), "the form must close when the save succeeds").toBeHidden();

    expect(dialogs, "the script must not run and open a dialog").toEqual([]);
    await expect(page.locator("script", { hasText: "alert(1)" }), "no script element may be injected").toHaveCount(0);
    await openEdit(page, value);
    await expect(field(page, "Full Name"), "the Full Name must be stored as the exact plain text").toHaveValue(value);
    await cancelButton(page).click();
  });

  // ---------- AC-2: contact from another source (other source's data is refused) ----------

  test("AC-2: an ALL_USERS member opens the edit form of a non-PAM contact with the POP-12 message, Cancel and Save, and no 401 or 403", async ({ page }) => {
    // Opened and cancelled only. The non-PAM contact is not changed.
    expect(NON_PAM_CONTACT, "ST021_NON_PAM_CONTACT must be configured").not.toBe("");
    const refused = trackRefusals(page);
    await openEdit(page, NON_PAM_CONTACT);

    await expect(page.getByText(POP_OTHER, { exact: true }).first(), "the POP-12 message must be shown exactly").toBeVisible();
    await expect(cancelButton(page), "a Cancel button must be shown").toBeVisible();
    await expect(saveButton(page), "a Save button must be shown").toBeVisible();
    // Wrong-message negative: the PAM message must not show for a non-PAM contact.
    await expect(page.getByText(POP_PAM, { exact: true }), "the PAM message must not show for a non-PAM contact").toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    await cancelButton(page).click();
  });

  test("AC-2: on a non-PAM contact only Comment is editable; Full Name, Organization and Email are not", async ({ page }) => {
    // Negative case (another source's data): every field except Comment must refuse edits.
    // Opened and cancelled only. The non-PAM contact is not changed. Server-side refusal is not sent here (see header).
    expect(NON_PAM_CONTACT, "ST021_NON_PAM_CONTACT must be configured").not.toBe("");
    await openEdit(page, NON_PAM_CONTACT);

    await expect(field(page, "Comment"), "Comment must be editable on a non-PAM contact").toBeEditable();
    for (const label of ["Full Name", "Organization", "Email"]) {
      await expect(field(page, label), `"${label}" must not be editable on a non-PAM contact`).not.toBeEditable();
    }
    await cancelButton(page).click();
  });

  // ---------- AC-3: flag off, Edit Recipient Contact must be refused ----------

  test("AC-3: with pam.feature.contactEdit off, a Comment change sent through Edit Recipient Contact is refused and not stored", async ({ page }) => {
    // Runs only when the operator declares the flag off with ST021_CONTACT_EDIT_OFF=1. Assumption: a PAM contact can
    // still be created with the flag off (creation is the ST-007 path, not this story). The unlocked field and Save
    // are used so the server's check decides the outcome. If Save is not reachable at all, the test fails: the
    // refusal could then only be UI-side, which the story does not accept (D-011 must be answered).
    test.skip(!FLAG_OFF, "ST021_CONTACT_EDIT_OFF=1 must be set: the environment must have pam.feature.contactEdit off");

    const name = uniqueName("flag-off");
    const original = `${PREFIX}flag-original`;
    const attempted = `${PREFIX}flag-attempted`;
    await createPamContact(page, name, original);

    await openEdit(page, name);
    await forceFill(page, "Comment", attempted);
    await expect(saveButton(page), "Save must be reachable so the server refusal is exercised").toBeVisible();
    await saveButton(page).click();
    await page.waitForLoadState("networkidle");

    await openEdit(page, name);
    await expect(field(page, "Comment"), "the refused Comment must keep its old value").toHaveValue(original);
    await cancelButton(page).click();

    await openContactTab(page, name, "History");
    await expect(page.getByText(attempted, { exact: true }), "no history event may hold the refused value").toHaveCount(0);
  });
});
