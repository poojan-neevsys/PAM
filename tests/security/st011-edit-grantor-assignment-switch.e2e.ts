// ST-011: Hide Edit Grantor Assignment behind switch (FR-ASG-00, D-011) - who may do what.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The story names no page path for the assignment actions. The page is taken from
//   ST011_ASSIGNMENT_PATH (default "/"). The Contacts page is reached from "/" through a link named "Contacts", as in
//   the other security tests in this folder.
// - The action is named "Edit Grantor Assignment". It is a button, link or menu item.
// - pam.feature.assignmentEdit is a server-side switch. This file cannot turn it on or off. The run states the setting:
//   - ST011_FLAG_ON unset (default): the switch is off, matching Production. The AC-1 tests run.
//   - ST011_FLAG_ON=1: the switch is on in this environment. The AC-2 tests run and the AC-1 tests are skipped.
// - The story gives only the ALL_USERS role and testLogin is "none", so there is no login and no session. A 401 or 403
//   from the app for an ALL_USERS member is a failure. The story gives no refused role, no other-user rule and no
//   message for refusal: the proposed GMO restriction is unresolved and the Role context is marked "verify against
//   07 / PERM items". So no wrong-role or other-user test is written; asserting a message would invent one.
// - The story accepts no named input on this screen. So no injection-shaped value test is written; inventing a field
//   would break the "use only fields the story names" rule.
// - AC-2 says the action "saves to the PAM database". The story names no field, no save control and no path for the
//   save, so the save-and-reload check is not written here. It needs those names first.
// - Open decision D-011 (contact/assignment edits and upstream writeback are off in production) is not decided here.
//   If the switch is on in an environment where D-011 is open, that is a question for the BA, not a decision for this file.
// - These tests only read. They create, change and delete no data, so there is nothing to clean up.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const ACTION = "Edit Grantor Assignment";
const SIGN_IN = /^(log ?in|sign ?in)$/i;
const ASSIGNMENT_PATH = process.env.ST011_ASSIGNMENT_PATH || "/";
const FLAG_ON = process.env.ST011_FLAG_ON === "1";

function actionControl(page: Page): Locator {
  return page
    .getByRole("button", { name: ACTION, exact: true })
    .or(page.getByRole("link", { name: ACTION, exact: true }))
    .or(page.getByRole("menuitem", { name: ACTION, exact: true }))
    .first();
}

function actionControls(page: Page): Locator {
  return page
    .getByRole("button", { name: ACTION, exact: true })
    .or(page.getByRole("link", { name: ACTION, exact: true }))
    .or(page.getByRole("menuitem", { name: ACTION, exact: true }));
}

function actionText(page: Page): Locator {
  return page.getByText(ACTION, { exact: true });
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

test.describe("ST-011 hide Edit Grantor Assignment behind switch - who may do what", () => {
  // ---------- AC-1: switch off (default, matching Production) ----------

  test("AC-1: with the switch off, an ALL_USERS member with no session opens the assignment page with no sign-in prompt and no 401 or 403, and the Edit Grantor Assignment action is not displayed", async ({ page }) => {
    test.skip(FLAG_ON, "ST011_FLAG_ON=1: the switch is on here, so this off-state test does not apply");
    const refused = trackRefusals(page);

    const response = await page.goto(ASSIGNMENT_PATH);
    expect(response?.status(), "the assignment page must load").toBeLessThan(400);

    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);

    // Negative case: the action must not be shown as a control or as text.
    await expect(actionControls(page), `"${ACTION}" must not be shown as a button, link or menu item`).toHaveCount(0);
    await expect(actionText(page), `"${ACTION}" must not be shown as text`).toHaveCount(0);
  });

  test("AC-1: with the switch off, the Contacts page does not show the Edit Grantor Assignment action to an ALL_USERS member with no session", async ({ page }) => {
    test.skip(FLAG_ON, "ST011_FLAG_ON=1: the switch is on here, so this off-state test does not apply");
    const refused = trackRefusals(page);

    await page.goto("/");
    await page.getByRole("link", { name: "Contacts", exact: true }).first().click();
    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);

    await expect(actionControls(page), `"${ACTION}" must not be shown on the Contacts page`).toHaveCount(0);
    await expect(actionText(page), `"${ACTION}" must not be shown as text on the Contacts page`).toHaveCount(0);
  });

  // ---------- AC-2: switch on ----------

  test("AC-2: with the switch on, an ALL_USERS member with no session sees the Edit Grantor Assignment action on the assignment page with no sign-in prompt and no 401 or 403", async ({ page }) => {
    test.skip(!FLAG_ON, "ST011_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");
    // Assumption: ST011_FLAG_ON=1 is set by the operator to say pam.feature.assignmentEdit is on in this environment.
    const refused = trackRefusals(page);

    const response = await page.goto(ASSIGNMENT_PATH);
    expect(response?.status(), "the assignment page must load").toBeLessThan(400);

    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);

    await expect(actionControl(page), `"${ACTION}" must be shown when the switch is on`).toBeVisible();
  });
});
