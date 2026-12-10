// ST-019: Allow Send Email for all users (PERM-13) - who may do what.
// Focus: the server allows the Send Email action for ALL_USERS on Grant Detail and Recipient Detail,
// and the test mode indicator applies outside Production.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The story names no path for Grant Detail or Recipient Detail. The paths come from
//   ST019_GRANT_DETAIL_PATH and ST019_RECIPIENT_DETAIL_PATH. Each test is skipped when the path it needs is not set.
//   Each path must open an existing record that the test can see. The test does not create or change records.
// - "Send Email" is a button, link or menu item with that exact name on each detail page.
// - Opening the Send Email screen does not send anything. No test clicks a send or submit control, so no real email
//   is sent and no outside service is called.
// - ST019_ENVIRONMENT names the environment, for example "Production" or "Test". When it is not set, the AC-2 tests skip,
//   because the environment is unknown.
// - AC-2 (unclear): the story says the Send Email response shows a test mode indicator. This file does not send, so it
//   reads the indicator on the Send Email screen before any send. The indicator text is assumed to be "Test mode"
//   (matched case-insensitively).
// - The story names only the ALL_USERS role and testLogin is "none". So there is no wrong-role or other-user test here.
//   A refusal message would be invented, and the story gives no status for a refused member. Missing login is allowed
//   for ALL_USERS, which AC-1 checks.
// - The story names no free-text field on Send Email, so there is no injection-shaped input test in this file.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const SEND_EMAIL = "Send Email";
const SIGN_IN = /^(log ?in|sign ?in)$/i;
const TEST_MODE = /test mode/i;
const ENVIRONMENT = (process.env.ST019_ENVIRONMENT || "").trim();
const IS_PRODUCTION = ENVIRONMENT.toLowerCase() === "production";

const TARGETS = [
  { name: "Grant Detail", path: process.env.ST019_GRANT_DETAIL_PATH || "" },
  { name: "Recipient Detail", path: process.env.ST019_RECIPIENT_DETAIL_PATH || "" },
];

function appOrigin(): string {
  return new URL(process.env.BASE_URL as string).origin;
}

// Records 401 and 403 responses from the app origin. ALL_USERS must never be refused.
function trackRefusals(page: Page): string[] {
  const origin = appOrigin();
  const refused: string[] = [];
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && [401, 403].includes(response.status())) {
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

function signInPrompt(page: Page): Locator {
  return page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN }));
}

for (const target of TARGETS) {
  test.describe(`ST-019 Send Email on ${target.name} - who may do what`, () => {
    test(`AC-1: an ALL_USERS member with no session opens ${target.name} with no sign-in prompt and no 401 or 403, and Send Email is shown and enabled`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      const refused = trackRefusals(page);

      const response = await page.goto(target.path);
      expect(response?.status(), `${target.name} must load`).toBeLessThan(400);
      await expect(signInPrompt(page), "no sign-in prompt must be shown to an ALL_USERS member").toHaveCount(0);

      const control = sendEmailControl(page);
      await expect(control, `"${SEND_EMAIL}" must be shown on ${target.name}`).toBeVisible();
      await expect(control, `"${SEND_EMAIL}" must be enabled on ${target.name}`).toBeEnabled();
      expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    });

    test(`AC-1: opening Send Email from ${target.name} is allowed by the server: no 401 or 403, no sign-in prompt`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      const refused = trackRefusals(page);
      const origin = appOrigin();
      const serverErrors: string[] = [];
      page.on("response", (response) => {
        if (response.url().startsWith(origin) && response.status() >= 500) {
          serverErrors.push(`${response.status()} ${response.url()}`);
        }
      });

      await page.goto(target.path);
      const control = sendEmailControl(page);
      await expect(control, `"${SEND_EMAIL}" must be shown on ${target.name}`).toBeVisible();

      // Opening the screen only. Nothing is submitted, so no email is sent.
      await control.click();

      await expect(signInPrompt(page), "no sign-in prompt must be shown after opening Send Email").toHaveCount(0);
      expect(refused, "the server must allow Send Email for an ALL_USERS member: no 401 or 403").toEqual([]);
      expect(serverErrors, "no 5xx response expected when opening Send Email").toEqual([]);
    });

    // AC-2 tests. The environment is set by ST019_ENVIRONMENT (see header).
    test(`AC-2: outside Production, the Send Email screen on ${target.name} shows the test mode indicator`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      test.skip(!ENVIRONMENT, "ST019_ENVIRONMENT is not set, so the environment is unknown");
      test.skip(IS_PRODUCTION, "the environment is Production: the test mode rule does not apply");

      await page.goto(target.path);
      await sendEmailControl(page).click();

      await expect(
        page.getByText(TEST_MODE).first(),
        `outside Production the Send Email screen on ${target.name} must show "Test mode"`,
      ).toBeVisible();
    });

    test(`AC-2: in Production, the Send Email screen on ${target.name} shows no test mode indicator`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      test.skip(!IS_PRODUCTION, "ST019_ENVIRONMENT is not Production: this negative case does not apply");

      await page.goto(target.path);
      await sendEmailControl(page).click();

      await expect(
        page.getByText(TEST_MODE),
        `in Production the Send Email screen on ${target.name} must not show "Test mode"`,
      ).toHaveCount(0);
    });
  });
}

// ---- Round 2: server-enforced action by an ALL_USERS member, and the indicator in the Send Email response. ----
// Assumptions (the story does not name these, so they are stated here):
// - Identity: testLogin is "none" and the app needs no login, so no test identity is logged in and no credentials
//   are read. The anonymous session is the ALL_USERS member these tests use.
// - The Send Email screen has a submit control named "Send" (exact, case-insensitive). The story does not name it.
// - Submitting sends only in test mode. These tests run only when ST019_SEND_ENABLED=1 and ST019_ENVIRONMENT is set
//   and is not Production. Production is never sent to, so no Production send response is exercised here.
// - "The Send Email response" is the response to the first non-GET request to the app origin after Send is clicked.
// - The test mode indicator is the text "Test mode" (case-insensitive), anywhere in that response body (HTML or JSON).
// - The story names no record created by a send, so the tests remove nothing. If the app stores a record, the BA must
//   name the cleanup step.

const SEND_CONFIRM = /^send$/i;
const SEND_ENABLED = process.env.ST019_SEND_ENABLED === "1";
const SEND_GATE_MSG =
  "ST019_SEND_ENABLED is not 1, or ST019_ENVIRONMENT is not set or is Production: the send test does not run";

function sendAllowed(): boolean {
  return SEND_ENABLED && ENVIRONMENT !== "" && !IS_PRODUCTION;
}

function sendConfirmControl(page: Page): Locator {
  return page.getByRole("button", { name: SEND_CONFIRM }).first();
}

for (const target of TARGETS) {
  test.describe(`ST-019 server-enforced Send Email on ${target.name}`, () => {
    test(`AC-1: an ALL_USERS member sends Email from ${target.name} and the server allows it: the send response is not 401 or 403 and is below 400`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      test.skip(!sendAllowed(), SEND_GATE_MSG);
      const refused = trackRefusals(page);
      const origin = appOrigin();

      await page.goto(target.path);
      await sendEmailControl(page).click();
      const [sendResponse] = await Promise.all([
        page.waitForResponse((r) => r.url().startsWith(origin) && r.request().method() !== "GET"),
        sendConfirmControl(page).click(),
      ]);

      expect(
        [401, 403],
        `the send from ${target.name} must not be refused for an ALL_USERS member`,
      ).not.toContain(sendResponse.status());
      expect(sendResponse.status(), `the send from ${target.name} must succeed`).toBeLessThan(400);
      expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    });

    test(`AC-2: outside Production, the Send Email response from ${target.name} shows "Test mode"`, async ({ page }) => {
      test.skip(!target.path, `ST019 path for ${target.name} is not set`);
      test.skip(!sendAllowed(), SEND_GATE_MSG);
      const origin = appOrigin();

      await page.goto(target.path);
      await sendEmailControl(page).click();
      const [sendResponse] = await Promise.all([
        page.waitForResponse((r) => r.url().startsWith(origin) && r.request().method() !== "GET"),
        sendConfirmControl(page).click(),
      ]);

      expect(sendResponse.status(), `the send from ${target.name} must succeed`).toBeLessThan(400);
      const body = await sendResponse.text();
      expect(
        body,
        `outside Production the Send Email response from ${target.name} must show "Test mode"`,
      ).toMatch(TEST_MODE);
    });
  });
}
