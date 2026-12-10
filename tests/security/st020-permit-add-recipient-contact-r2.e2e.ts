// ST-020: Permit Add Recipient Contact by switch (PERM-14) - who may do what. Round 2.
// Focus: the server allows Add Recipient Contact for ALL_USERS when pam.feature.contactEdit is on, and refuses it
// when the switch is off. The AC-2 check goes straight to the server, so it does not depend on whether the UI shows the control.
//
// This file supersedes st020-permit-add-recipient-contact.e2e.ts. That file is kept unchanged because the repo rule
// allows existing files to gain lines only. Do not count its checks as evidence. The injection-shaped test was removed
// from this story's suite, because neither criterion asks for injection handling.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. "/" is the home page. Contacts is reached through a link named "Contacts".
// - ST020_ALL_USERS_FIXTURE=1: the nValidate runner sets this only after it has confirmed that the session is an
//   ALL_USERS member. testLogin is "none", so this file logs in as nobody and reads no credentials. Without it, every test skips.
// - ST020_SWITCH_STATE is "on" or "off": the runner sets it to the state of pam.feature.contactEdit in the environment
//   under test. The story gives no way for a test to read or set the switch. AC-1 tests need "on"; AC-2 tests need "off".
// - ST020_ADD_CONTACT_PATH: root-relative path of the server action that adds a recipient contact. The story names no
//   endpoint. It is sent as a POST, is resolved against BASE_URL, and is refused before sending if its origin differs.
//   One endpoint is assumed to serve Contacts, Grant Detail and Recipient Detail, since the story names no per-page endpoint.
// - ST020_ADD_CONTACT_JSON: a JSON object for an otherwise valid recipient contact. The text "__NAME__" is replaced by a
//   unique test name. The story names no request fields, so the runner supplies the fields.
// - ST020_DENIED_STATUS: the status of a permission denial. The story gives no status or message for a refusal.
//   The default is 403 (the usual permission-denial status). The runner may set another value if the app uses one.
// - Denial is checked as that exact status on the add request, for the same otherwise valid contact body.
// - The request uses the page's session cookies (page.request). The app needs no login, so none are sent.
// - Contacts created by the AC-1 test use the prefix "ST020-QA-" and a counter. The story names no delete path,
//   so nothing is deleted. Refused adds save nothing.
// - No wrong-role, other-user or missing-login cases: the story names only ALL_USERS and testLogin is "none".
//   A refusal message would be invented, so none is asserted.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ADD_HEADER = "Add Recipient Contact";
const PREFIX = "ST020-QA-";
const DENIED_STATUS = Number(process.env.ST020_DENIED_STATUS || "403");
const SWITCH_STATE = (process.env.ST020_SWITCH_STATE || "").trim().toLowerCase();

// A fixed prefix and a counter. No time, no random values, so names are repeatable within a run.
let seq = 0;
function uniqueName(label: string): string {
  seq += 1;
  return `${PREFIX}${label}-${seq}`;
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

// Returns the reason the test must skip, or null when it may run.
function gate(wanted: "on" | "off", needsServer: boolean): string | null {
  if (process.env.ST020_ALL_USERS_FIXTURE !== "1") {
    return "ST020_ALL_USERS_FIXTURE is not 1: the runner has not confirmed an ALL_USERS session";
  }
  if (SWITCH_STATE !== "on" && SWITCH_STATE !== "off") {
    return "ST020_SWITCH_STATE must be on or off: the runner has not confirmed the state of pam.feature.contactEdit";
  }
  if (SWITCH_STATE !== wanted) {
    return `ST020_SWITCH_STATE is ${SWITCH_STATE}; this test needs the switch ${wanted}`;
  }
  if (needsServer && !(process.env.ST020_ADD_CONTACT_PATH || "").trim()) {
    return "ST020_ADD_CONTACT_PATH is not set: the add endpoint is not named in the story";
  }
  if (needsServer && !(process.env.ST020_ADD_CONTACT_JSON || "").trim()) {
    return "ST020_ADD_CONTACT_JSON is not set: the valid contact body is not named in the story";
  }
  return null;
}

// Resolves the add endpoint against BASE_URL. Refuses any other origin before the request is sent.
function addUrl(): string {
  const base = new URL(process.env.BASE_URL as string);
  const target = new URL((process.env.ST020_ADD_CONTACT_PATH || "").trim(), base);
  if (target.origin !== base.origin) {
    throw new Error(
      `ST020_ADD_CONTACT_PATH resolves to origin ${target.origin}, outside the BASE_URL origin ${base.origin}; refused before sending`,
    );
  }
  return target.href;
}

// Builds the valid contact body from the runner's template, with this test's unique name in place of "__NAME__".
function contactBody(name: string): string {
  const template = process.env.ST020_ADD_CONTACT_JSON || "";
  const body = template.split("__NAME__").join(name);
  JSON.parse(body); // fails the test early if the template is not valid JSON
  return body;
}

// Sends the add request directly to the server, as an ALL_USERS member would. The UI control is not needed.
async function postAdd(page: Page, name: string) {
  return page.request.post(addUrl(), {
    headers: { "Content-Type": "application/json" },
    data: contactBody(name),
  });
}

test.describe("ST-020 permit add recipient contact by switch - who may do what", () => {
  test("AC-1: with pam.feature.contactEdit on, an ALL_USERS member sees Add Recipient Contact on Contacts and gets no 401 or 403 from the app", async ({ page }) => {
    // Assumption: the runner sets ST020_SWITCH_STATE=on. This test saves nothing.
    const reason = gate("on", false);
    test.skip(reason !== null, reason ?? "");

    const origin = new URL(process.env.BASE_URL as string).origin;
    const refused: string[] = [];
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
        refused.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();

    await expect(addHeaderButton(page), `"${ADD_HEADER}" must be shown to an ALL_USERS member with the switch on`).toBeVisible();
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: with pam.feature.contactEdit on, the server accepts an ALL_USERS member's add of a valid recipient contact with a 2xx status, and the contact is listed", async ({ page }) => {
    // Assumption: the runner sets ST020_SWITCH_STATE=on and supplies a valid contact body.
    // The contact uses the prefix "ST020-QA-" and a counter. Nothing is deleted.
    const reason = gate("on", true);
    test.skip(reason !== null, reason ?? "");

    const name = uniqueName("allowed");
    const response = await postAdd(page, name);

    expect(response.status(), "an ALL_USERS member must not be refused with 401 when the switch is on").not.toBe(401);
    expect(response.status(), "an ALL_USERS member must not be refused with 403 when the switch is on").not.toBe(403);
    expect(response.status(), "the server must accept the valid add with a 2xx status").toBeGreaterThanOrEqual(200);
    expect(response.status(), "the server must accept the valid add with a 2xx status").toBeLessThan(300);

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    await expect(grid(page), "the Contacts grid must be shown").toBeVisible();
    await expect(
      grid(page).getByRole("row").filter({ hasText: name }).first(),
      "the accepted contact must be listed on Contacts",
    ).toBeVisible();
  });

  test("AC-2: with pam.feature.contactEdit off, the server refuses an ALL_USERS member's add of a valid recipient contact with the permission-denial status, even with no UI control", async ({ page }) => {
    // Assumption: the runner sets ST020_SWITCH_STATE=off (the Production state). The story gives no refusal status,
    // so the status is ST020_DENIED_STATUS, which defaults to 403. The UI is not used, so a hidden control cannot pass this test.
    const reason = gate("off", true);
    test.skip(reason !== null, reason ?? "");

    const name = uniqueName("refused");
    const response = await postAdd(page, name);

    expect(
      response.status(),
      `the server must refuse the add with the permission-denial status ${DENIED_STATUS} when the switch is off`,
    ).toBe(DENIED_STATUS);
  });

  test("AC-2: with pam.feature.contactEdit off, a refused add creates nothing: the refused contact is not listed on Contacts", async ({ page }) => {
    // Assumption: the same permission-denial status as the test above. Only a read of the Contacts grid follows the refusal.
    const reason = gate("off", true);
    test.skip(reason !== null, reason ?? "");

    const name = uniqueName("refused-unlisted");
    const response = await postAdd(page, name);
    expect(
      response.status(),
      `the server must refuse the add with the permission-denial status ${DENIED_STATUS} when the switch is off`,
    ).toBe(DENIED_STATUS);

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    await expect(grid(page), "the Contacts grid must be shown").toBeVisible();
    await expect(
      grid(page).getByRole("row").filter({ hasText: name }),
      "a refused contact must not be listed on Contacts",
    ).toHaveCount(0);
  });
});
