// ST-016: Handle upstream writeback failure (AC-1) - round 3.
//
// Replaces st016-upstream-writeback-failure.e2e.ts (round 1) and st016-upstream-writeback-failure-r2.e2e.ts (round 2).
// Those files are left unchanged because the repo rule forbids changing existing lines. Delete them by hand once this
// file is accepted. Round 2's seeded-grant saves, shared counter, exact-line-count assertion, and the access and
// injection tests are not carried over: AC-1 does not require them.
//
// Assumptions (the story names none of these, so they are stated here and the operator must confirm them):
// - BASE_URL is the PAM application. Paths below are relative to it.
// - The tests run only when ST016_WRITEBACK_ON=1 (the Upstream writeback switch is ON in this environment). In
//   production the switch is OFF and open decision D-011 applies, so this file does not decide it. Unset means the
//   AC-1 tests skip with a message.
// - ST016_UPSTREAM_FAILING=1 declares that the operator has arranged the upstream writeback call to fail in this
//   environment. The tests never call the upstream system themselves.
// - ST016_OWN_GRANT is the exact name shown for an MGM grant that the operator created for this run. Its name must start
//   with "ST016-QA-<run tag>-". Only this grant is used. No seeded grant is changed. The tests delete nothing.
// - ST016_GRANT_PATH is the path of that grant's Grant Detail page.
// - ST016_ASSIGNEE is the exact name of an existing grantor contact, used as the Change assignee.
// - ST016_ATTEMPTS_PATH is a path on BASE_URL that returns JSON {"attempts": <number>}: the number of upstream writeback
//   calls made for ST016_OWN_GRANT so far. The story names no such endpoint. Without it the attempt count cannot be
//   observed from outside the app, so the operator must provide it.
// - ST016_ERROR_LOG_PATH is the path of the writeback error log page. Lines that show ST016_OWN_GRANT and the word
//   fail or error are counted as logged failures.
// - AC-1 is read as: the initial call counts as one of the three attempts (the AC-1 assumption). So with a failing
//   upstream the total is exactly 3: one initial call and two retries.
// - AC-1 requires only that the failure is logged. It does not say how many lines, so the tests check that the count
//   of failure lines goes up, not that it equals 3.
// - "Does not report success" is checked as: no text matching "success" or "was/were/has been saved" on the page after
//   the save. The story names no success message, so this wording is an assumption.
// - The story gives no button or control names for the grant-detail flow beyond "Edit Grantor Assignment", "Change",
//   "Save", "Edit GMS Assignment". The assumptions below are made here: the action starts from the Grant Detail page
//   (Step 1 is skipped); the GMS role is a table row with a Change choice and an assignee type-ahead; "Next" or
//   "Continue" moves to the Confirmation page; "Save" is on the Confirmation page.
// - Tests run in serial order. They use the same grant, so they must not overlap. Counts are read as before and after
//   deltas, and nothing depends on the time, on order across files, or on sleeps. expect.poll waits on a condition
//   up to its timeout; it is not a sleep.

import { test, expect, Page } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const RUN = process.env.ST016_RUN_TAG || "r3";
const PREFIX = `ST016-QA-${RUN}-`;
const WRITEBACK_ON = process.env.ST016_WRITEBACK_ON === "1";
const UPSTREAM_FAILING = process.env.ST016_UPSTREAM_FAILING === "1";
const OWN_GRANT = process.env.ST016_OWN_GRANT ?? "";
const GRANT_PATH = process.env.ST016_GRANT_PATH ?? "";
const ASSIGNEE = process.env.ST016_ASSIGNEE ?? "";
const ATTEMPTS_PATH = process.env.ST016_ATTEMPTS_PATH ?? "";
const ERROR_LOG_PATH = process.env.ST016_ERROR_LOG_PATH ?? "";

const ACTION = "Edit Grantor Assignment";
const NEXT = /^(next|continue)$/i;
const SAVE = /^save$/i;
const SUCCESS = /success|(was|were|has been|have been) saved/i;
const EXPECTED_ATTEMPTS = 3;

test.beforeAll(() => {
  if (!process.env.BASE_URL || !WRITEBACK_ON) return;
  const missing: string[] = [];
  if (!OWN_GRANT) missing.push("ST016_OWN_GRANT");
  if (!GRANT_PATH) missing.push("ST016_GRANT_PATH");
  if (!ASSIGNEE) missing.push("ST016_ASSIGNEE");
  if (!ATTEMPTS_PATH) missing.push("ST016_ATTEMPTS_PATH");
  if (!ERROR_LOG_PATH) missing.push("ST016_ERROR_LOG_PATH");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} before this run.`);
  }
  if (!UPSTREAM_FAILING) {
    throw new Error("ST016_UPSTREAM_FAILING must be 1: the operator must arrange the upstream call to fail in this environment.");
  }
  if (!OWN_GRANT.startsWith(PREFIX)) {
    throw new Error(`ST016_OWN_GRANT must start with "${PREFIX}" so that only the test-owned grant is changed.`);
  }
});

// Reads the upstream writeback attempt count for the test-owned grant.
async function readAttempts(page: Page): Promise<number> {
  const response = await page.request.get(ATTEMPTS_PATH);
  expect(response.status(), "the attempts endpoint must answer 200").toBe(200);
  const body = (await response.json()) as { attempts?: unknown };
  expect(typeof body.attempts, 'the attempts body must have a numeric "attempts" field').toBe("number");
  return body.attempts as number;
}

// Reads the writeback error log and returns the lines that show the test-owned grant and a failure.
async function readFailureLines(page: Page): Promise<string[]> {
  const response = await page.goto(ERROR_LOG_PATH);
  expect(response, "the writeback error log must respond").not.toBeNull();
  expect(response!.status(), "the writeback error log must load").toBeLessThan(400);
  const text = await page.locator("body").innerText();
  return text.split("\n").filter((line) => line.includes(OWN_GRANT) && /fail|error/i.test(line));
}

// Starts Edit Grantor Assignment from the test-owned grant, sets GMS to Change with the assignee, and moves to the
// Confirmation page. Step 1 is skipped because the action starts from one grant.
async function startGmsChange(page: Page): Promise<void> {
  const response = await page.goto(GRANT_PATH);
  expect(response, "the grant page must respond").not.toBeNull();
  expect(response!.status(), "the grant page must load").toBeLessThan(400);

  await page
    .getByRole("button", { name: ACTION, exact: true })
    .or(page.getByRole("link", { name: ACTION, exact: true }))
    .first()
    .click();

  const gmsRow = page.getByRole("row").filter({ hasText: /\bGMS\b/ }).first();
  await gmsRow
    .getByRole("radio", { name: "Change", exact: true })
    .or(gmsRow.getByRole("button", { name: "Change", exact: true }))
    .first()
    .click();

  const assignee = gmsRow.getByRole("combobox").or(gmsRow.getByRole("textbox")).first();
  await assignee.fill(ASSIGNEE);
  const option = page.getByRole("option", { name: ASSIGNEE, exact: true }).first();
  await expect(option, "the assignee must be offered by the type-ahead").toBeVisible();
  await option.click();

  await page.getByRole("button", { name: NEXT }).first().click();
  await expect(
    page.getByRole("button", { name: SAVE }).first(),
    "the Confirmation page must offer Save",
  ).toBeVisible();
}

// Clicks Save on the Confirmation page and waits for the page to settle before any check.
async function saveAssignment(page: Page): Promise<void> {
  await page.getByRole("button", { name: SAVE }).first().click();
  await page.waitForLoadState("networkidle");
}

test.describe("ST-016 upstream writeback failure (AC-1)", () => {
  test.describe.configure({ mode: "serial" });

  // AC-1 (unclear, assume: Count the initial call as one of the maximum three attempts.): with the switch on and the
  // upstream call failing, a save makes exactly three upstream attempts in total (one initial call and two retries),
  // then reports no success.
  test("AC-1: with the writeback switch on and the upstream call failing, saving an assignment makes exactly 3 upstream attempts and reports no success", async ({ page }) => {
    test.skip(!WRITEBACK_ON, "ST016_WRITEBACK_ON is not 1: the switch is off in this environment, so the switched-on criterion does not apply");

    const before = await readAttempts(page);
    await startGmsChange(page);
    await saveAssignment(page);

    // Wait until the attempts have reached the expected count, then check that they did not go past it.
    await expect
      .poll(async () => readAttempts(page), {
        message: "the upstream writeback must be attempted until the attempt limit is reached",
        timeout: 30_000,
      })
      .toBeGreaterThanOrEqual(before + EXPECTED_ATTEMPTS);
    expect(await readAttempts(page), "the upstream writeback must make exactly 3 attempts in total (retries up to 3)").toBe(
      before + EXPECTED_ATTEMPTS,
    );

    await expect(page.getByText(SUCCESS), "the save must not report success after the upstream failure").toHaveCount(0);
  });

  // AC-1 (unclear, assume: Count the initial call as one of the maximum three attempts.): the failure is written to the
  // writeback error log, and the save does not report success.
  test("AC-1: with the writeback switch on and the upstream call failing, the failure is logged to the writeback error log and the save does not report success", async ({ page }) => {
    test.skip(!WRITEBACK_ON, "ST016_WRITEBACK_ON is not 1: the switch is off in this environment, so the switched-on criterion does not apply");

    const before = (await readFailureLines(page)).length;
    await startGmsChange(page);
    await saveAssignment(page);

    await expect(page.getByText(SUCCESS), "the save must not report success after the upstream failure").toHaveCount(0);

    await expect
      .poll(async () => (await readFailureLines(page)).length, {
        message: "the upstream failure must be logged to the writeback error log",
        timeout: 30_000,
      })
      .toBeGreaterThan(before);
  });
});
