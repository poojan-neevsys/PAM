// ST-019: Allow Send Email for all users (PERM-13) - who may do what. Round 3.
// Focus: the server allows the Send Email action for ALL_USERS on Grant Detail and Recipient Detail, and the
// test mode indicator applies outside Production.
//
// This file supersedes the round-1/round-2 checks in st019-send-email-all-users.e2e.ts. That file is kept unchanged
// because the repo rule allows existing files to gain lines only. Its open-only checks and its unvalidated
// page.goto paths still exist, so do not count it as evidence.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The story names no path for Grant Detail or Recipient Detail. The paths come
//   from ST019_GRANT_DETAIL_PATH and ST019_RECIPIENT_DETAIL_PATH as root-relative paths (for example "/grants/1").
//   Each path is resolved against BASE_URL, and it is refused before navigation if its origin differs.
//   Each path must be an existing record that the run can see. The tests do not create, change or delete records.
// - ST019_ALL_USERS_FIXTURE=1: the nValidate runner sets this only after it has confirmed that the session it
//   provides is a member of ALL_USERS. The app needs no login (testLogin is "none"), so this file logs in as nobody
//   and reads no credentials. The test cannot verify membership itself. The runner's confirmation is the gate.
//   Without it, no test submits Send Email.
// - ST019_MAIL_SINK=1: the nValidate runner sets this only after it has confirmed that the mail transport in the
//   test-mode runner configuration is a test sink, so no real email leaves. Without it, no test submits Send Email.
// - ST019_ENVIRONMENT names the environment, for example "Test". Submission runs only when it is set and is not
//   "Production" (case-insensitive). Production is never submitted to.
// - "Send Email" is a button, link or menu item with that exact name on each detail page.
// - The submit control on the Send Email screen is named "Send" (exact). The story does not name it.
// - "The Send Email response" is the first non-GET response from BASE_URL's origin after Send is clicked.
// - AC-2 (unclear): the story says the Send Email response shows a test mode indicator. The indicator is assumed to be
//   the text "Test mode" (case-insensitive), anywhere in that response body (HTML or JSON).
// - No wrong-role or other-user test: the story names only ALL_USERS and gives no refusal status or message.
//   A refusal message would be invented, so none is asserted.
// - No missing-login refusal test: the story gives no refusal for an anonymous session. The ALL_USERS fixture is
//   the anonymous session (see ST019_ALL_USERS_FIXTURE above).
// - No injection-shaped input test: the story names no free-text field on Send Email.
// - No AC-2 Production negative test: nothing is submitted in Production, so the test-mode rule is checked only
//   outside Production.

import { test, expect, Page, Locator, Response as PwResponse } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const BASE_URL = process.env.BASE_URL ?? "";
const SEND_EMAIL = "Send Email";
const SEND_CONFIRM = "Send";
const TEST_MODE = /test mode/i;
const ENVIRONMENT = (process.env.ST019_ENVIRONMENT || "").trim();
const IS_PRODUCTION = ENVIRONMENT.toLowerCase() === "production";
const FIXTURE_CONFIRMED = process.env.ST019_ALL_USERS_FIXTURE === "1";
const SINK_CONFIRMED = process.env.ST019_MAIL_SINK === "1";

const TARGETS = [
  { name: "Grant Detail", path: process.env.ST019_GRANT_DETAIL_PATH || "" },
  { name: "Recipient Detail", path: process.env.ST019_RECIPIENT_DETAIL_PATH || "" },
];

function appOrigin(): string {
  return new URL(BASE_URL).origin;
}

// Resolves a configured path against BASE_URL. Refuses any URL whose origin differs, before navigation.
function resolveInApp(path: string): string {
  const base = new URL(BASE_URL);
  const target = new URL(path, base);
  if (target.origin !== base.origin) {
    throw new Error(
      `ST019 path "${path}" resolves to origin ${target.origin}, which is outside the BASE_URL origin ${base.origin}; refused before navigation`,
    );
  }
  return target.href;
}

// Returns the reason the send test must be skipped, or null when it may run.
function sendGate(): string | null {
  if (!FIXTURE_CONFIRMED) {
    return "ST019_ALL_USERS_FIXTURE is not 1: the runner has not confirmed an ALL_USERS session";
  }
  if (!SINK_CONFIRMED) {
    return "ST019_MAIL_SINK is not 1: the runner has not confirmed that the mail transport is a test sink";
  }
  if (!ENVIRONMENT) {
    return "ST019_ENVIRONMENT is not set, so the environment is unknown";
  }
  if (IS_PRODUCTION) {
    return "ST019_ENVIRONMENT is Production: nothing is submitted in Production";
  }
  return null;
}

// Records 401 and 403 responses from the app origin. An ALL_USERS member must never be refused.
function trackRefusals(page: Page): string[] {
  const origin = appOrigin();
  const refused: string[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).origin === origin && [401, 403].includes(response.status())) {
      refused.push(`${response.status()} ${response.url()}`);
    }
  });
  return refused;
}

function sendEmailControl(page: Page): Locator {
  return page
    .getByRole("button", { name: SEND_EMAIL, exact: true })
    .or(page.getByRole("link", { name: SEND_EMAIL, exact: true }))
    .or(page.getByRole("menuitem", { name: SEND_EMAIL, exact: true }))
    .first();
}

// Opens Send Email, clicks Send, and returns the first non-GET response from the app origin.
async function submitSendEmail(page: Page, targetName: string, path: string): Promise<PwResponse> {
  const origin = appOrigin();
  const loaded = await page.goto(resolveInApp(path));
  expect(loaded?.status(), `${targetName} must load`).toBeLessThan(400);

  const control = sendEmailControl(page);
  await expect(control, `"${SEND_EMAIL}" must be shown on ${targetName}`).toBeVisible();
  await control.click();

  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).origin === origin && r.request().method() !== "GET"),
    page.getByRole("button", { name: SEND_CONFIRM, exact: true }).first().click(),
  ]);
  await page.waitForLoadState("networkidle");
  return response;
}

// Guard check: no navigation happens here. It confirms the path resolver refuses other origins.
test("AC-1: a Send Email path that resolves outside the BASE_URL origin is refused before navigation", () => {
  expect(() => resolveInApp("https://other.invalid/grants/1")).toThrow(/outside the BASE_URL origin/);
  expect(() => resolveInApp("//other.invalid/grants/1")).toThrow(/outside the BASE_URL origin/);
  expect(new URL(resolveInApp("/grants/1")).origin).toBe(appOrigin());
});

for (const target of TARGETS) {
  test.describe(`ST-019 Send Email on ${target.name} - who may do what`, () => {
    test(`AC-1: an ALL_USERS member sends Email from ${target.name} and the server allows it: the send response is below 400 and is not 401 or 403, and no 401 or 403 occurs on the app origin`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      const gate = sendGate();
      test.skip(gate !== null, gate ?? "");
      const refused = trackRefusals(page);

      const response = await submitSendEmail(page, target.name, target.path);

      expect(response.status(), `the send from ${target.name} must not be refused with 401 for an ALL_USERS member`).not.toBe(401);
      expect(response.status(), `the send from ${target.name} must not be refused with 403 for an ALL_USERS member`).not.toBe(403);
      expect(response.status(), `the send from ${target.name} must succeed`).toBeLessThan(400);
      expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    });

    // AC-2 (unclear): the indicator is checked in the send response, as assumed in the header.
    test(`AC-2: outside Production, the Send Email response from ${target.name} shows "Test mode"`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      const gate = sendGate();
      test.skip(gate !== null, gate ?? "");

      const response = await submitSendEmail(page, target.name, target.path);

      expect(response.status(), `the send from ${target.name} must succeed`).toBeLessThan(400);
      const body = await response.text();
      expect(body, `outside Production the Send Email response from ${target.name} must show "Test mode"`).toMatch(TEST_MODE);
    });
  });
}
