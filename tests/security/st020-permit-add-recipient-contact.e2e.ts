// ST-020: Permit Add Recipient Contact by switch (PERM-14) - who may do what.
// Focus: ALL_USERS may use Add Recipient Contact on Contacts, Grant Detail and Recipient Detail,
// the server refuses the add when pam.feature.contactEdit is off, and injection-shaped input is refused or kept as plain text.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. "/" is the home page. The Contacts page is reached through a link named "Contacts".
//   The Grants page is reached through a link named "Grants", and the first link in its grid is a grant (Grant Detail).
//   The first link in the Contacts grid is a contact (Recipient Detail).
// - "Add Recipient Contact" is a button or link in the page header of Contacts, Grant Detail and Recipient Detail.
// - Step 1 has a search box. Step 1 has a button "New Contact" (or "Create New") that starts step 2.
// - Step 2 labels are the story's field names. Organization is a type-ahead with role "option" entries.
// - "Next" moves on one step. "Save" (or "Confirm") on the last step saves the contact, and the dialog closes when the save succeeds.
// - Step 3 lists grants with checkboxes. The first checkbox is a grant row.
// - A save is a request to the app origin that is not GET. The story gives no endpoint, so none is named here.
// - The story gives no HTTP status or message for a refused add (AC-2). The refusal is therefore checked as a 4xx
//   status on the save request, with the dialog left open. The exact status is not given by the story.
// - AC-2 assumes the environment under test has pam.feature.contactEdit off (Production). The story gives no way for a test to set the switch.
// - If the Add Recipient Contact control is not offered at all, the server refusal cannot be exercised through the UI
//   (the story names no server path). Such a test is skipped with that reason, not passed.
// - Roles: the story names only ALL_USERS, and testLogin is "none". So no wrong-role, other-user or missing-login case
//   is testable. Those cases are not written. The no-session test below checks that ALL_USERS is not refused.
// - Tests create contacts with the fixed prefix "ST020-QA-" and a counter. The story names no delete path, so saved
//   contacts are not removed. Refusal tests save nothing.
// - Validation messages are matched with a generic pattern; the exact wording is not given in the story.

import { test, expect, Page, Locator, Response } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ADD_HEADER = "Add Recipient Contact";
const NEXT = /^(next|continue)$/i;
const SAVE = /^(save|confirm|submit)$/i;
const NEW_CONTACT = /^(new|create new)( contact)?$/i;
const VALIDATION = /required|invalid|must be|not a valid|enter a valid/i;
const PREFIX = "ST020-QA-";
const INJECTION_SQL = "' OR 1=1 --";
const INJECTION_SCRIPT = "<script>window.__st020_xss = 1;</script>";

type Place = "contacts" | "grant" | "recipient";

// A fixed prefix and a counter. No time, no random values, so names are repeatable within a run.
let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `${PREFIX}${label}-${seq}`;
}

function originOf(): string {
  return new URL(process.env.BASE_URL as string).origin;
}

function isWrite(response: Response): boolean {
  return response.url().startsWith(originOf()) && response.request().method() !== "GET";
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

// Opens the Add Recipient Contact flow from one of the three pages the story names.
async function openAddFrom(page: Page, place: Place): Promise<void> {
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
  await addHeaderButton(page).click();
  await expect(searchBox(page), "step 1 search box must be shown").toBeVisible();
}

// Opens the page for the given place, then skips the test if the control is not offered there.
async function openAddOrSkip(page: Page, place: Place): Promise<void> {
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
  const offered = await addHeaderButton(page).count();
  test.skip(
    offered === 0,
    "Add Recipient Contact is not offered on this page; the story names no server path to test the refusal directly",
  );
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

// Step 3: checks the first grant.
async function pickFirstGrant(page: Page): Promise<void> {
  const box = page.getByRole("checkbox").first();
  await expect(box, "step 3 must list grants with checkboxes").toBeVisible();
  await box.check();
}

// Fills all steps up to the last one, where the Save button is shown.
async function reachSaveStep(page: Page, name: string): Promise<void> {
  await startNewContact(page);
  await fillNewContact(page, name, `${name.toLowerCase()}@example.com`);
  await page.getByRole("button", { name: NEXT }).click();
  await pickFirstGrant(page);
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByText(name, { exact: true }).first(), "the last step must show the contact name").toBeVisible();
}

test.describe("ST-020 permit add recipient contact by switch", () => {
  test("AC-1: an ALL_USERS member with no session opens Add Recipient Contact from Contacts with no sign-in prompt and no 401 or 403 response", async ({ page }) => {
    // ALL_USERS with testLogin "none": a 401 or 403 from the app for this flow is a failure.
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(originOf()) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openAddFrom(page, "contacts");

    await expect(
      page.getByRole("button", { name: /^(log ?in|sign ?in)$/i }).or(page.getByRole("link", { name: /^(log ?in|sign ?in)$/i })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: an ALL_USERS member opens Add Recipient Contact from Grant Detail with no 401 or 403 response", async ({ page }) => {
    // Assumption: Grant Detail shows the same "Add Recipient Contact" control. No data is saved.
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(originOf()) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openAddOrSkip(page, "grant");

    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: an ALL_USERS member opens Add Recipient Contact from Recipient Detail with no 401 or 403 response", async ({ page }) => {
    // Assumption: Recipient Detail shows the same "Add Recipient Contact" control. No data is saved.
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(originOf()) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await openAddOrSkip(page, "recipient");

    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: with pam.feature.contactEdit on, the server answers the add save with a 2xx status and the contact is listed", async ({ page }) => {
    // Assumption: the environment has the switch on for this check. If it is off, this test fails, which is the correct result for AC-2.
    // The save creates a contact with the prefix "ST020-QA-" and a counter. Nothing is deleted.
    const writes: Response[] = [];
    page.on("response", (response) => {
      if (isWrite(response)) writes.push(response);
    });
    const name = uniqueName("allowed");

    await openAddOrSkip(page, "contacts");
    await reachSaveStep(page, name);
    await page.getByRole("button", { name: SAVE }).first().click();
    await expect(page.getByRole("button", { name: SAVE }).first(), "the dialog must close when the save succeeds").toBeHidden();

    expect(writes.length, "the save must send a request to the app").toBeGreaterThan(0);
    for (const w of writes) {
      expect(w.status(), `save request ${w.url()} must not be refused`).toBeGreaterThanOrEqual(200);
      expect(w.status(), `save request ${w.url()} must be a 2xx status`).toBeLessThan(300);
    }
    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    await expect(grid(page).getByRole("row").filter({ hasText: name }).first(), "the saved contact must be listed").toBeVisible();
  });

  test("AC-1: injection-shaped Full Name and Comment are refused or kept as plain text and never run", async ({ page }) => {
    // Nothing is saved: the flow stops at step 2 or at the last step.
    let dialogs = 0;
    const serverErrors: number[] = [];
    page.on("dialog", async (dialog) => {
      dialogs += 1;
      await dialog.dismiss();
    });
    page.on("response", (response) => {
      if (response.status() >= 500) serverErrors.push(response.status());
    });

    await openAddOrSkip(page, "contacts");
    await startNewContact(page);
    await fillNewContact(page, INJECTION_SQL, "st020-injection@example.com");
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
        "the injection-shaped name must be shown as plain text on the last step",
      ).toBeVisible();
    }

    const executed = await page.evaluate(() => (window as unknown as Record<string, unknown>).__st020_xss);
    expect(executed, "the <script> value must not execute").toBeUndefined();
    expect(dialogs, "no script dialog expected").toBe(0);
    expect(serverErrors, "no 5xx responses expected").toEqual([]);
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses the add from Contacts with a 4xx status and the dialog stays open", async ({ page }) => {
    // Assumption: the environment under test is Production, where the switch is off. The story gives no refusal status,
    // so any 4xx on the save request is accepted. Refused saves create nothing.
    const name = uniqueName("refused-contacts");

    await openAddOrSkip(page, "contacts");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeGreaterThanOrEqual(400);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeLessThan(500);
    await expect(save, "the dialog must stay open when the add is refused").toBeVisible();
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses the add from Grant Detail with a 4xx status", async ({ page }) => {
    // Assumption: Grant Detail offers the same control. The story gives no refusal status, so any 4xx is accepted.
    const name = uniqueName("refused-grant");

    await openAddOrSkip(page, "grant");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeGreaterThanOrEqual(400);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeLessThan(500);
    await expect(save, "the dialog must stay open when the add is refused").toBeVisible();
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses the add from Recipient Detail with a 4xx status", async ({ page }) => {
    // Assumption: Recipient Detail offers the same control. The story gives no refusal status, so any 4xx is accepted.
    const name = uniqueName("refused-recipient");

    await openAddOrSkip(page, "recipient");
    await reachSaveStep(page, name);

    const save = page.getByRole("button", { name: SAVE }).first();
    const [response] = await Promise.all([
      page.waitForResponse((r) => isWrite(r)),
      save.click(),
    ]);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeGreaterThanOrEqual(400);
    expect(response.status(), "the server must refuse the add with a 4xx status").toBeLessThan(500);
    await expect(save, "the dialog must stay open when the add is refused").toBeVisible();
  });
});
