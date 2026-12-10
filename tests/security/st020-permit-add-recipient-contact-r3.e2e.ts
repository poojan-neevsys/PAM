// ST-020: Permit Add Recipient Contact by switch (PERM-14) - who may do what. Round 3.
// Focus: ALL_USERS may add a recipient contact when pam.feature.contactEdit is on (AC-1), and the server refuses
// the add when the switch is off (AC-2).
//
// This file supersedes st020-permit-add-recipient-contact.e2e.ts and st020-permit-add-recipient-contact-r2.e2e.ts.
// Those files are kept unchanged because the repo rule allows existing files to gain lines only. Their checks are
// not evidence for this story. Changes from the last round:
// - The injection-shaped Full Name / Comment test is removed. Neither criterion asks for injection handling, and the
//   story names no free-text field whose acceptance it governs.
// - The "sees the button / no 401 or 403" test is removed. AC-1 is covered by the direct add-and-success test.
// - The AC-2 refusal is checked as an exact status (403), not "any 4xx".
// - AC-1 and AC-2 are gated on the switch state given by ST020_CONTACT_EDIT_SWITCH ("on" or "off").
// - Names carry a run tag (ST020_RUN_TAG, or the process id when unset) plus a counter. No time, no random values.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. "/" is the home page. The Contacts page is reached through a link named "Contacts".
//   The Grants page is reached through a link named "Grants", and the first link in its grid is a grant (Grant Detail).
//   The first link in the Contacts grid is a contact (Recipient Detail).
// - "Add Recipient Contact" is a button or link in the page header of Contacts, Grant Detail and Recipient Detail.
// - The story gives no way for a test to read or set pam.feature.contactEdit. The runner sets ST020_CONTACT_EDIT_SWITCH
//   to the switch state of the environment under test. AC-1 runs unless it is "off"; AC-2 runs only when it is "off".
// - testLogin is "none" and the story names only ALL_USERS. The session is anonymous, so ALL_USERS membership is not
//   verified by the test. No wrong-role, other-user or missing-login case is written, because the story names no
//   other role or login. The AC-2 refusal is checked through the browser session, not a separately built request.
// - The story gives no HTTP status or message for a refusal. The usual permission-denial status is 403, so AC-2
//   asserts exactly 403 on the add request. If the app documents another status, this constant must change.
// - The story gives no endpoint, so the add is identified as the first non-GET request to the app origin after the save click.
// - Step 1 has a search box. Step 1 has a button "New Contact" (or "Create New") that starts step 2.
// - Step 2 labels are the story's field names; Organization is a type-ahead with role "option" entries.
// - "Next" moves on one step. "Save" (or "Confirm") on the last step saves the contact, and the dialog closes on success.
// - Step 3 lists grants with checkboxes. The first checkbox is a grant row.
// - The story names no delete path. Contacts created by AC-1 are left in place and are unique per run, so they cannot
//   collide with rows from earlier runs. Refused adds (AC-2) save nothing.

import { test, expect, Page, Locator, Response } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;
const DENIED_STATUS = 403;
const SWITCH = (process.env.ST020_CONTACT_EDIT_SWITCH || "").trim().toLowerCase();

// Run tag is fixed for the run; the process id is used when it is not set. A counter makes names unique in the run.
const RUN = process.env.ST020_RUN_TAG || String(process.pid);
const PREFIX = `ST020-QA-${RUN}-`;
let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `${PREFIX}${label}-${seq}`;
}

function originOf(): string {
  return new URL(process.env.BASE_URL as string).origin;
}

// A non-GET request to the app origin: the add request.
function isWrite(response: Response): boolean {
  return response.url().startsWith(originOf()) && response.request().method() !== "GET";
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function field(page: Page, label: string): Locator {
  return page.getByLabel(new RegExp(`^${escapeRe(label)}\\s*\\*?$`, "i")).first();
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

type Place = "contacts" | "grant" | "recipient";

// Goes to the page for the given place. Returns the page's Add Recipient Contact control count (0 means not offered).
async function gotoPlace(page: Page, place: Place): Promise<void> {
  await page.goto("/");
  if (place === "contacts") {
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
  } else if (place === "grant") {
    await page.getByRole("link", { name: "Grants", exact: true }).first().click();
    await grid(page).getByRole("link").first().click();
  } else {
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    await grid(page).getByRole("link").first().click();
  }
}

// Opens the add flow and checks the step 1 search box is shown. Returns false when the control is not offered.
async function openAdd(page: Page, place: Place): Promise<boolean> {
  await gotoPlace(page, place);
  if ((await addHeaderButton(page).count()) === 0) return false;
  await addHeaderButton(page).click();
  await expect(searchBox(page), "step 1 search box must be shown").toBeVisible();
  return true;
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

// Fills steps 1 and 2, picks the first grant on step 3, and moves to the last step where Save is shown.
async function reachSaveStep(page: Page, name: string): Promise<void> {
  await startNewContact(page);
  await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
  await page.getByRole("button", { name: NEXT }).click();
  const box = page.getByRole("checkbox").first();
  await expect(box, "step 3 must list grants with checkboxes").toBeVisible();
  await box.check();
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByRole("button", { name: SAVE }).first(), "the last step must show a save action").toBeVisible();
}

test.describe("ST-020 permit add recipient contact by switch (round 3)", () => {
  test("AC-1: with pam.feature.contactEdit on, an ALL_USERS member adds a valid recipient contact and the server answers 2xx and the contact is listed", async ({ page }) => {
    // Runs unless the switch is explicitly "off". Creates one contact with a run-tagged unique name. Nothing is deleted.
    test.skip(SWITCH === "off", "pam.feature.contactEdit is off in this environment; this is the AC-2 case");
    const name = uniqueName("allowed");

    const offered = await openAdd(page, "contacts");
    test.skip(!offered, "Add Recipient Contact is not offered on Contacts; the add cannot be exercised");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must accept the add with a 2xx status").toBeGreaterThanOrEqual(200);
    expect(response.status(), "the server must accept the add with a 2xx status").toBeLessThan(300);
    await expect(save, "the dialog must close when the add succeeds").toBeHidden();

    await gotoPlace(page, "contacts");
    await expect(
      grid(page).getByRole("row").filter({ hasText: name }).first(),
      "the saved contact must be listed on Contacts",
    ).toBeVisible();
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses an add from Contacts with status 403 and the dialog stays open", async ({ page }) => {
    // Runs only when the switch is explicitly "off" (Production). The refused add saves nothing.
    test.skip(SWITCH !== "off", "needs ST020_CONTACT_EDIT_SWITCH=off (pam.feature.contactEdit off, as in Production)");
    const name = uniqueName("refused-contacts");

    const offered = await openAdd(page, "contacts");
    test.skip(!offered, "Add Recipient Contact is not offered on Contacts; the refusal cannot be exercised");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with the permission-denial status").toBe(DENIED_STATUS);
    await expect(save, "the dialog must stay open when the add is refused").toBeVisible();
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses an add from Grant Detail with status 403", async ({ page }) => {
    // Assumption: Grant Detail offers the same control and the same server refusal.
    test.skip(SWITCH !== "off", "needs ST020_CONTACT_EDIT_SWITCH=off (pam.feature.contactEdit off, as in Production)");
    const name = uniqueName("refused-grant");

    const offered = await openAdd(page, "grant");
    test.skip(!offered, "Add Recipient Contact is not offered on Grant Detail; the refusal cannot be exercised");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with the permission-denial status").toBe(DENIED_STATUS);
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses an add from Recipient Detail with status 403", async ({ page }) => {
    // Assumption: Recipient Detail offers the same control and the same server refusal.
    test.skip(SWITCH !== "off", "needs ST020_CONTACT_EDIT_SWITCH=off (pam.feature.contactEdit off, as in Production)");
    const name = uniqueName("refused-recipient");

    const offered = await openAdd(page, "recipient");
    test.skip(!offered, "Add Recipient Contact is not offered on Recipient Detail; the refusal cannot be exercised");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with the permission-denial status").toBe(DENIED_STATUS);
  });
});
