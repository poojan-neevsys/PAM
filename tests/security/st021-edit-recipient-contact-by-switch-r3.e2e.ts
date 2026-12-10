// ST-021: Permit edit recipient contact by switch (PERM-15) - who may do what. Revision 3.
//
// This file supersedes st021-edit-recipient-contact-by-switch.e2e.ts and st021-edit-recipient-contact-by-switch-r2.e2e.ts.
// Those two files cannot be edited or removed under the append-only rule, so they still hold the flagged tests and
// should be removed from tests/security/. Changes in this revision:
// - Non-PAM tampered changes (Full Name, Organization, Email) are not left behind: every non-PAM field is read before
//   the change, and a finally block restores any field that changed and then checks the restore.
// - AC-3 never skips. It fails unless the run is the flag-off run (ST021_CONTACT_EDIT_OFF=1).
// - AC-3 asserts the server's 4xx response to a write request, not a UI state.
// - Injection-shaped and POP copy checks are removed: no listed criterion asks for them.
// - Run tag defaults to a fixed value ("r3"), not the process id.
//
// How the runs are split (Playwright --grep, no config change):
// - Flag-on run (default, pam.feature.contactEdit on): npx playwright test --grep-invert "AC-3:"
// - Flag-off run (pam.feature.contactEdit off):        ST021_CONTACT_EDIT_OFF=1 npx playwright test --grep "AC-3:"
// The flag-on run without --grep-invert also runs AC-3, which then fails, because the flag-off run has not been
// performed. That is intended: AC-3 is not counted as covered until the flag-off run passes.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The Contacts page is reached from "/" through a link named "Contacts".
// - The story gives no paths, no controls and no refusal status code. A write request is the first POST, PUT, PATCH
//   or DELETE response from the app origin after Save is clicked. "The server rejects" is a 4xx status (400-499).
//   "The server allows" is a 2xx status, and the stored value reads back after reopening the contact.
// - The story names no endpoint, so AC-3 cannot call the server action without the UI. If Edit Recipient Contact or
//   Save cannot be reached in the flag-off run, the test fails (it does not skip). The server endpoint must be
//   named before AC-3 can be exercised without the UI (open decision D-011 must also be answered).
// - "Add Recipient Contact" is a button or link on the Contacts page. Step 1 has a search box and a "New Contact"
//   control. Step 2 has "Full Name", "Organization", "Email" and "Comment" fields. Step 3 lists grants as rows with a
//   checkbox each. Step 4 has a Save control. This mirrors the ST-007 flow; the story does not name these controls.
// - ST021_GRANT is the exact name of an existing grant. It is used only to create PAM contacts for these tests.
// - ST021_NON_PAM_CONTACT is the exact name of a controlled, disposable contact whose source is not PAM. The operator
//   provides it. The story gives no way to create a non-PAM contact, so it cannot be created here. Tampered changes to
//   its fields are restored in a finally block, so the stored values match the values read before the test.
// - Roles: testLogin is "none" and the story names only ALL_USERS. There is no login, no wrong-role account and no
//   other-user account to test. The "another user's data" case is the source rule: a contact not created in PAM may
//   change only its Comment.
// - Cleanup: the story names no delete path, so contacts created by these tests are not removed. Each created name
//   carries the run tag and the worker index, so it cannot match a contact from another run or worker.

import { test, expect, Page, Locator, TestInfo } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const CANCEL = /^cancel$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;
const WRITE_METHODS = ["POST", "PUT", "PATCH", "DELETE"];
const NON_PAM_FIELDS = ["Full Name", "Organization", "Email", "Comment"];

// Fixtures from the environment. Names are not written in this file.
const GRANT = process.env.ST021_GRANT ?? "";
const NON_PAM_CONTACT = process.env.ST021_NON_PAM_CONTACT ?? "";
const FLAG_OFF = process.env.ST021_CONTACT_EDIT_OFF === "1";

// Run tag: fixed for the run, no time or random value.
const RUN = process.env.ST021_RUN_TAG || "r3";
const PREFIX = `ST021-QA-${RUN}-`;

let seq = 0;
// Names include the worker index and a per-process sequence, so two workers never produce the same name.
function uniqueName(testInfo: TestInfo, label: string): string {
  seq += 1;
  return `${PREFIX}${label}-w${testInfo.workerIndex}-${seq}`;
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

function signInControl(page: Page): Locator {
  return page
    .getByRole("button", { name: /^(log ?in|sign ?in)$/i })
    .or(page.getByRole("link", { name: /^(log ?in|sign ?in)$/i }));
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

function expectStatusRange(status: number, min: number, max: number, message: string): void {
  expect(status, message).toBeGreaterThanOrEqual(min);
  expect(status, message).toBeLessThanOrEqual(max);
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

// Removes the readonly and disabled markers from a field, then types the value. This submits a field the UI has
// locked, so the server's check (not the UI) decides whether the change is stored.
async function forceFill(page: Page, label: string, value: string): Promise<void> {
  const el = field(page, label);
  await el.evaluate((node) => {
    node.removeAttribute("readonly");
    node.removeAttribute("disabled");
  });
  await el.fill(value);
}

// Clicks Save and returns the status of the first write request (POST, PUT, PATCH or DELETE) the app returns.
// If no write request is sent, the wait times out and the test fails.
async function saveAndGetWriteStatus(page: Page): Promise<number> {
  const origin = new URL(process.env.BASE_URL as string).origin;
  const pending = page.waitForResponse(
    (r) => r.url().startsWith(origin) && WRITE_METHODS.includes(r.request().method()),
  );
  await saveButton(page).click();
  const response = await pending;
  return response.status();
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

// Reads the stored value of every non-PAM field from the open edit form.
async function readNonPamFields(page: Page): Promise<Record<string, string>> {
  const values: Record<string, string> = {};
  for (const label of NON_PAM_FIELDS) {
    values[label] = await field(page, label).inputValue();
  }
  return values;
}

// Guaranteed restoration of the non-PAM fixture. Reopens it, finds every field that differs from the snapshot, writes
// the snapshot values back, and checks the result. If the server refused every tampered change, nothing differs and no
// write is sent.
async function restoreNonPam(page: Page, before: Record<string, string>): Promise<void> {
  await openEdit(page, NON_PAM_CONTACT);
  const now = await readNonPamFields(page);
  const changed = NON_PAM_FIELDS.filter((label) => now[label] !== before[label]);
  if (changed.length === 0) {
    await cancelButton(page).click();
    return;
  }
  for (const label of changed) {
    await forceFill(page, label, before[label]);
  }
  await saveAndGetWriteStatus(page);

  await openEdit(page, NON_PAM_CONTACT);
  for (const label of changed) {
    await expect(field(page, label), `restore of "${label}" on the non-PAM fixture must be stored`).toHaveValue(before[label]);
  }
  await cancelButton(page).click();
}

// Submits a tampered change to one non-PAM field, asserts the server refuses it (4xx), and asserts the stored value of
// that field is unchanged. Whatever happens, the finally block restores every non-PAM field to its snapshot value.
async function expectNonPamFieldRefused(page: Page, label: string, value: string): Promise<void> {
  expect(NON_PAM_CONTACT, "ST021_NON_PAM_CONTACT must be configured").not.toBe("");
  await openEdit(page, NON_PAM_CONTACT);
  const before = await readNonPamFields(page);

  try {
    await forceFill(page, label, value);
    const status = await saveAndGetWriteStatus(page);
    expectStatusRange(status, 400, 499, `the server must refuse a change to "${label}" on a non-PAM contact with a 4xx status`);

    await openEdit(page, NON_PAM_CONTACT);
    await expect(field(page, label), `"${label}" must keep its stored value after the refused change`).toHaveValue(before[label]);
    await cancelButton(page).click();
  } finally {
    await restoreNonPam(page, before);
  }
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
  // ---------- AC-1: allowed role (ALL_USERS) on a contact created in PAM, switch on ----------

  test("AC-1: an ALL_USERS member with no session opens the edit form of a PAM-created contact with no sign-in prompt and no 401 or 403", async ({ page }, testInfo) => {
    // testLogin is "none": the no-session case is the only access state. The login and wrong-role negatives do not
    // apply, because the story names no login and no other role.
    const name = uniqueName(testInfo, "edit-open");
    await createPamContact(page, name, "initial comment");

    const refused = trackRefusals(page);
    await openEdit(page, name);

    await expect(signInControl(page), "no sign-in prompt must be shown to an ALL_USERS member").toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    await cancelButton(page).click();
  });

  test("AC-1: the server allows a Comment change on a PAM-created contact (2xx) and stores it", async ({ page }, testInfo) => {
    const name = uniqueName(testInfo, "edit-comment");
    await createPamContact(page, name, "initial comment");

    const changed = `${name}-comment-changed`;
    await openEdit(page, name);
    await field(page, "Comment").fill(changed);
    const status = await saveAndGetWriteStatus(page);
    expectStatusRange(status, 200, 299, "the server must allow the edit with a 2xx status");

    await openEdit(page, name);
    await expect(field(page, "Comment"), "the allowed Comment change must be stored").toHaveValue(changed);
    await cancelButton(page).click();
  });

  test("AC-1: the server allows a Full Name change on a PAM-created contact (2xx) and stores it", async ({ page }, testInfo) => {
    // Assumption: Full Name is editable on a PAM-created contact (the story allows all fields for PAM contacts).
    const name = uniqueName(testInfo, "edit-name");
    await createPamContact(page, name, "initial comment");

    const renamed = `${name}-renamed`;
    await openEdit(page, name);
    await field(page, "Full Name").fill(renamed);
    const status = await saveAndGetWriteStatus(page);
    expectStatusRange(status, 200, 299, "the server must allow the edit with a 2xx status");

    await openEdit(page, renamed);
    await expect(field(page, "Full Name"), "the allowed Full Name change must be stored").toHaveValue(renamed);
    await cancelButton(page).click();
  });

  // ---------- AC-2: contact from another source (another source's data: only Comment may change) ----------

  test("AC-2: an ALL_USERS member with no session opens the edit form of a non-PAM contact with no sign-in prompt and no 401 or 403", async ({ page }) => {
    // Opened and cancelled only. The non-PAM fixture is not changed.
    expect(NON_PAM_CONTACT, "ST021_NON_PAM_CONTACT must be configured").not.toBe("");
    const refused = trackRefusals(page);
    await openEdit(page, NON_PAM_CONTACT);

    await expect(signInControl(page), "no sign-in prompt must be shown to an ALL_USERS member").toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    await cancelButton(page).click();
  });

  test("AC-2: the server allows a Comment change on a non-PAM contact (2xx) and stores it, then restores the fixture", async ({ page }, testInfo) => {
    // The Comment is the only field a non-PAM contact may change. The fixture is restored in the finally block.
    expect(NON_PAM_CONTACT, "ST021_NON_PAM_CONTACT must be configured").not.toBe("");
    await openEdit(page, NON_PAM_CONTACT);
    const before = await readNonPamFields(page);
    const changed = uniqueName(testInfo, "nonpam-comment");

    try {
      await field(page, "Comment").fill(changed);
      const status = await saveAndGetWriteStatus(page);
      expectStatusRange(status, 200, 299, "the server must allow a Comment change on a non-PAM contact with a 2xx status");

      await openEdit(page, NON_PAM_CONTACT);
      await expect(field(page, "Comment"), "the allowed Comment change must be stored").toHaveValue(changed);
      await cancelButton(page).click();
    } finally {
      await restoreNonPam(page, before);
    }
  });

  test("AC-2: a tampered Full Name change on a non-PAM contact is refused by the server (4xx) and the stored Full Name is unchanged", async ({ page }, testInfo) => {
    // Negative case (another source's data): a non-Comment field must not change.
    await expectNonPamFieldRefused(page, "Full Name", uniqueName(testInfo, "nonpam-name"));
  });

  test("AC-2: a tampered Organization change on a non-PAM contact is refused by the server (4xx) and the stored Organization is unchanged", async ({ page }, testInfo) => {
    // Negative case (another source's data): a non-Comment field must not change.
    await expectNonPamFieldRefused(page, "Organization", uniqueName(testInfo, "nonpam-org"));
  });

  test("AC-2: a tampered Email change on a non-PAM contact is refused by the server (4xx) and the stored Email is unchanged", async ({ page }, testInfo) => {
    // Negative case (another source's data): Email is not a Comment field and must not change.
    const tag = uniqueName(testInfo, "nonpam-email").toLowerCase();
    await expectNonPamFieldRefused(page, "Email", `${tag}@example.com`);
  });

  // ---------- AC-3: switch off, Edit Recipient Contact must be refused by the server ----------

  test("AC-3: with pam.feature.contactEdit off, a Comment change sent through Edit Recipient Contact gets a 4xx server response and the Comment keeps its old value", async ({ page }, testInfo) => {
    // Mandatory flag-off run: this test fails unless the run declares the switch off with ST021_CONTACT_EDIT_OFF=1.
    // It does not skip, so a run without the flag cannot count as covering AC-3.
    // Assumption: a PAM contact can still be created with the switch off (creation is the ST-007 path, not this story).
    // The Comment is unlocked and Save is clicked, so the write request reaches the server. The server's 4xx response
    // is asserted. If Edit Recipient Contact or Save cannot be reached, the test fails: the refusal must come from the
    // server, and the story gives no endpoint to call directly.
    expect(
      FLAG_OFF,
      "AC-3 was not run: set ST021_CONTACT_EDIT_OFF=1 in the flag-off run (pam.feature.contactEdit must be off)",
    ).toBe(true);

    const name = uniqueName(testInfo, "flag-off");
    const original = `${name}-original`;
    const attempted = `${name}-attempted`;
    await createPamContact(page, name, original);

    await openEdit(page, name);
    await forceFill(page, "Comment", attempted);
    const status = await saveAndGetWriteStatus(page);
    expectStatusRange(status, 400, 499, "with the switch off the server must refuse the edit with a 4xx status");

    await openEdit(page, name);
    await expect(field(page, "Comment"), "the refused Comment must keep its old value").toHaveValue(original);
    await cancelButton(page).click();
  });
});
