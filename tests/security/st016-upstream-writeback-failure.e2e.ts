// ST-016: Handle upstream writeback failure (AC-1) - who may do what, and injection-shaped input.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. The story names no path for the assignment flow or the writeback error log.
//   The flow starts at ST016_ASSIGNMENT_PATH (default "/"). The writeback error log is read from
//   ST016_WRITEBACK_ERROR_LOG_PATH, which has no default: the test is skipped when it is not set.
// - The entry point is the action "Edit Grantor Assignment" (button, link or menu item), as in FR-ASG-01.
// - Step 1 lists MGM grants in a table (tbody rows with row checkboxes). The first row is ticked, then the button
//   matching "View <n> Selected MGM Grants" is clicked. The "#" in the story is read as a count.
// - Step 2: the GMS row has a "Change" control (radio or button), an assignee input (combobox or labelled
//   "assignee") with type-ahead options, and a Next button (/^(next|continue)$/i). Step 3 is the Confirmation page,
//   whose Save button is named "Save". These names are not in the story and must be checked against the app.
// - ST016_WRITEBACK_ON=1 states that, in this environment, assignment edits and the Upstream writeback switch are on.
//   The default (unset) is the Production state: D-011 is open and the switch is Off. Every test here skips in that
//   state. This file does not decide D-011 and does not switch anything on.
// - ST016_GRANT_ID is a disposable MGM grant id set aside for testing. The error log line for each failed attempt is
//   assumed to contain this id. The id must be distinctive enough not to match other log lines.
// - ST016_ASSIGNEE_NAME is a grantor contact name the type-ahead returns. It is needed only for the retry test.
// - The upstream call fails in this environment. That is set up by the operator, not by this file. This file does not
//   call any outside service and does not try to make the upstream fail.
// - AC-1 counts the initial call as one of the maximum three attempts. So the upstream is called 3 times in total: the
//   initial call and 2 retries. Each failed attempt writes one error log line, so the error log gains exactly 3 lines
//   for the grant. Note: src/upstreamWriteback.test.js expects 4 calls (3 retries after the initial call). That
//   conflicts with this assumption and must be resolved by the BA.
// - "Does not report success": after Save, the page shows no text matching /success|saved|complete/i. The story gives
//   no exact success or failure message, so an exact message is not asserted.
// - The story gives only the ALL_USERS role and testLogin is "none". So there is no login and no wrong-role or
//   other-user test. The proposed GMO restriction is unresolved, and the Role context is marked "verify against 07 /
//   PERM items". Asserting a refusal message would invent one.
// - Injection-shaped input: the story names no free-text field of its own. The assignee type-ahead comes from
//   FR-ASG-01, which this story links to. The injection tests type into that type-ahead and do not click Save, so no
//   data is created.
// - Data: the retry test's Save creates PAM-sourced assignments on ST016_GRANT_ID. This file does not remove them,
//   because the story names no cleanup step here (Remove is named in the story but its UI is not). Use a disposable
//   grant and ask the BA how the test assignments are to be cleaned up.

import { test, expect, Page, Locator } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const GATE_ON = process.env.ST016_WRITEBACK_ON === "1";
const GATE_MSG =
  "ST016_WRITEBACK_ON is not 1: assignment edits and the Upstream writeback switch are off in Production (D-011 open), so these tests do not apply";
const ASSIGNMENT_PATH = process.env.ST016_ASSIGNMENT_PATH || "/";
const ERROR_LOG_PATH = process.env.ST016_WRITEBACK_ERROR_LOG_PATH || "";
const GRANT_ID = process.env.ST016_GRANT_ID || "";
const ASSIGNEE = process.env.ST016_ASSIGNEE_NAME || "";
const ACTION = "Edit Grantor Assignment";
const SIGN_IN = /^(log ?in|sign ?in)$/i;
const SUCCESS_TEXT = /success|saved|complete/i;
const MAX_ATTEMPTS = 3; // initial call + 2 retries (assumption, see header)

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

function actionControl(page: Page): Locator {
  return page
    .getByRole("button", { name: ACTION, exact: true })
    .or(page.getByRole("link", { name: ACTION, exact: true }))
    .or(page.getByRole("menuitem", { name: ACTION, exact: true }))
    .first();
}

// Step 1 -> Step 2: starts from the assignment page, ticks the first MGM grant and opens Step 2.
async function reachStepTwo(page: Page): Promise<void> {
  await page.goto(ASSIGNMENT_PATH);
  await actionControl(page).click();
  await page.locator("tbody tr").first().getByRole("checkbox").check();
  await page.getByRole("button", { name: /^View \d+ Selected MGM Grants$/ }).click();
}

// Chooses Change for the GMS role and returns that role's row.
async function chooseChangeForGms(page: Page): Promise<Locator> {
  const gmsRow = page.locator("tr", { hasText: /\bGMS\b/ }).first();
  await gmsRow
    .getByRole("radio", { name: "Change", exact: true })
    .or(gmsRow.getByRole("button", { name: "Change", exact: true }))
    .first()
    .click();
  return gmsRow;
}

function assigneeInput(page: Page, gmsRow: Locator): Locator {
  return gmsRow
    .getByRole("combobox")
    .or(page.getByLabel(/assignee/i))
    .first();
}

// Counts error log lines that name the test grant. Only reads the log.
async function countLogLines(page: Page): Promise<number> {
  const response = await page.goto(ERROR_LOG_PATH);
  expect(response?.status(), "the writeback error log must load").toBeLessThan(400);
  const text = await page.locator("body").innerText();
  return text.split("\n").filter((line) => line.includes(GRANT_ID)).length;
}

test.describe("ST-016 upstream writeback failure - who may do what and injection-shaped input", () => {
  // ---------- AC-1: retry, log and no success report ----------

  test("AC-1: with the writeback switch on and the upstream call failing, saving an assignment makes 3 attempts in total, logs 3 failures to the writeback error log, and reports no success", async ({ page }) => {
    test.skip(!GATE_ON, GATE_MSG);
    test.skip(
      !ERROR_LOG_PATH || !GRANT_ID || !ASSIGNEE,
      "ST016_WRITEBACK_ERROR_LOG_PATH, ST016_GRANT_ID and ST016_ASSIGNEE_NAME must be set for the retry test",
    );
    const refused = trackRefusals(page);

    // Count the log lines for the grant before the save, so older runs do not affect the result.
    const before = await countLogLines(page);

    await reachStepTwo(page);
    const gmsRow = await chooseChangeForGms(page);
    const input = assigneeInput(page, gmsRow);
    await input.fill(ASSIGNEE);
    await page.getByRole("option", { name: ASSIGNEE, exact: true }).first().click();
    await page.getByRole("button", { name: /^(next|continue)$/i }).click();

    // Step 3: the Confirmation page lists the GMS change. Save is the next action.
    await expect(page.getByText(/\bGMS\b/).first()).toBeVisible();
    const origin = appOrigin();
    const [saveResponse] = await Promise.all([
      page.waitForResponse((r) => r.url().startsWith(origin) && r.request().method() !== "GET"),
      page.getByRole("button", { name: "Save", exact: true }).click(),
    ]);
    expect([401, 403], "an ALL_USERS member's save must not be refused").not.toContain(saveResponse.status());
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);

    // The save must not report success when the writeback failed.
    await expect(
      page.getByText(SUCCESS_TEXT),
      "the page must not report success when the upstream writeback failed",
    ).toHaveCount(0);

    // Exactly 3 attempts: 3 failure lines in the error log for this grant.
    const after = await countLogLines(page);
    expect(after - before, `the writeback must make ${MAX_ATTEMPTS} attempts in total and log each failure`).toBe(MAX_ATTEMPTS);
  });

  test("AC-1: an ALL_USERS member with no session can open the assignment flow with no sign-in prompt and no 401 or 403", async ({ page }) => {
    test.skip(!GATE_ON, GATE_MSG);
    const refused = trackRefusals(page);

    const response = await page.goto(ASSIGNMENT_PATH);
    expect(response?.status(), "the assignment page must load").toBeLessThan(400);
    await expect(
      page.getByRole("button", { name: SIGN_IN }).or(page.getByRole("link", { name: SIGN_IN })),
      "no sign-in prompt must be shown to an ALL_USERS member",
    ).toHaveCount(0);
    await expect(actionControl(page), `"${ACTION}" must be shown when assignment edits are on`).toBeVisible();
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
  });

  test("AC-1: the assignee type-ahead keeps the value ' OR 1=1 -- as plain text and runs no SQL-shaped input", async ({ page }) => {
    test.skip(!GATE_ON, GATE_MSG);
    const refused = trackRefusals(page);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });
    const serverErrors: string[] = [];
    const origin = appOrigin();
    page.on("response", (response) => {
      if (response.url().startsWith(origin) && response.status() >= 500) {
        serverErrors.push(`${response.status()} ${response.url()}`);
      }
    });

    const value = "' OR 1=1 --";
    await reachStepTwo(page);
    const gmsRow = await chooseChangeForGms(page);
    const input = assigneeInput(page, gmsRow);
    await input.fill(value);

    // Rejected (empty) or stored as plain text (unchanged). Any other value is a failure.
    expect([value, ""], "the value must be kept as plain text or rejected").toContain(await input.inputValue());
    expect(serverErrors, "no 5xx response expected for SQL-shaped input").toEqual([]);
    expect(dialogs, "no dialog expected from SQL-shaped input").toEqual([]);
    expect(refused, "no 401 or 403 response expected for an ALL_USERS member").toEqual([]);
    // Save is not clicked, so no data is created.
  });

  test("AC-1: the assignee type-ahead keeps the value <script>alert(1)</script> as plain text and does not run it", async ({ page }) => {
    test.skip(!GATE_ON, GATE_MSG);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      void dialog.dismiss();
    });

    const value = "<script>alert(1)</script>";
    await reachStepTwo(page);
    const gmsRow = await chooseChangeForGms(page);
    const input = assigneeInput(page, gmsRow);
    await input.fill(value);

    // Rejected (empty) or stored as plain text (unchanged). Any other value is a failure.
    expect([value, ""], "the value must be kept as plain text or rejected").toContain(await input.inputValue());
    expect(dialogs, "the script must not run: no dialog expected").toEqual([]);
    await expect(
      page.locator("script", { hasText: "alert(1)" }),
      "the typed value must not be added to the page as a script element",
    ).toHaveCount(0);
    // Save is not clicked, so no data is created.
  });
});
