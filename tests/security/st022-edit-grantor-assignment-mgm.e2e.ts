// ST-022: Permit Edit Grantor Assignment for MGM grants by switch (postman-pam-04). Source requirement PERM-16.
// Focus: who may do what. The server enforces the action permission, not the UI.
//
// Assumptions (the story does not name these, so they are stated here):
// - BASE_URL is the PAM application. Requests go only to BASE_URL, through the Playwright request fixture.
// - The endpoint is /grants/:id/edit-assignment (named in the implementation notes). The story gives no HTTP method.
//   These tests send GET, which is a read and changes no data. Each test reads the status the server answers.
// - The story gives ALL_USERS as the only role and testLogin is "none". So requests carry no session. Anonymous access
//   to this endpoint for an ALL_USERS member is assumed to be allowed when the switch is on and the grant is MGM.
// - "Refused" means an HTTP 4xx answer. The story gives no exact refusal status and no exact message. So AC-2 and AC-3
//   assert a 4xx answer, not a specific code. A 2xx answer is a failure, and so is a 5xx answer.
// - The story says non-MGM refusal gives "a clear message". The message text is not given, so the test checks only that
//   the refusal has a non-empty body. It does not guess the wording.
// - Grant ids come from the environment. The story does not name grant ids. ST022_MGM_GRANT_ID is an open grant with
//   gs_module = "MGM". ST022_GMM_GRANT_ID is an open grant with gs_module = "GMM". The tests read the grants only.
// - ST022_FLAG_ON=1 declares that pam.feature.assignmentEdit is ON in this environment. Unset means OFF (the Production
//   default). The story names no way to set the switch, so these tests cannot set it.
//   - AC-1 and AC-3 run only when the switch is on. With the switch off, a refusal would be caused by the switch and
//     would prove nothing about the MGM rule.
//   - AC-2 runs only when the switch is off.
// - The story gives no missing-login, wrong-role or other-user rule for this action, and no name for any role other than
//   ALL_USERS. So no such test is written. Asserting one would invent a rule.
// - The story accepts no named input on this action. So no injection-shaped value test is written. Inventing a field
//   would break the "use only fields the story names" rule.
// - Open decision: the GMO / Portfolio Director limit is not applied (per the implementation notes). No test asserts it.
// - Only GET requests are sent. Nothing is created, changed or deleted, so there is nothing to clean up.

import { test, expect } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

const MGM_ID = process.env.ST022_MGM_GRANT_ID ?? "";
const GMM_ID = process.env.ST022_GMM_GRANT_ID ?? "";
const FLAG_ON = process.env.ST022_FLAG_ON === "1";

test.beforeAll(() => {
  if (!process.env.BASE_URL) return;
  const missing: string[] = [];
  if (!MGM_ID) missing.push("ST022_MGM_GRANT_ID");
  if (!GMM_ID) missing.push("ST022_GMM_GRANT_ID");
  if (missing.length > 0) {
    throw new Error(`fixture missing: set ${missing.join(", ")} before this run.`);
  }
});

function editAssignmentPath(grantId: string): string {
  return `/grants/${encodeURIComponent(grantId)}/edit-assignment`;
}

test.describe("ST-022 Edit Grantor Assignment for MGM grants by switch - who may do what", () => {
  // ---------- AC-1: switch on and MGM grant -> allowed ----------

  test("AC-1: with pam.feature.assignmentEdit on, an ALL_USERS member with no session is allowed (2xx, not 401 or 403) to edit the grantor assignment of an MGM grant", async ({ request }) => {
    test.skip(!FLAG_ON, "ST022_FLAG_ON is not 1: the switch is off in this environment, so the on-state test does not apply");

    const response = await request.get(editAssignmentPath(MGM_ID), { maxRedirects: 0 });
    const status = response.status();

    expect(status, `the server answered the MGM grant request with ${status}; expected an allowed 2xx answer`).toBeGreaterThanOrEqual(200);
    expect(status, `the server answered the MGM grant request with ${status}; expected an allowed 2xx answer`).toBeLessThan(300);
    expect([401, 403], "an ALL_USERS member must not be refused for an MGM grant").not.toContain(status);
  });

  // ---------- AC-2: switch off -> rejected ----------

  test("AC-2: with pam.feature.assignmentEdit off, the server rejects (4xx) an Edit Grantor Assignment request for an MGM grant, so the switch is the reason for the refusal", async ({ request }) => {
    test.skip(FLAG_ON, "ST022_FLAG_ON=1: the switch is on here, so this off-state test does not apply");

    // Assumption: an MGM grant is used so that the refusal comes from the switch, not from the MGM rule.
    const response = await request.get(editAssignmentPath(MGM_ID), { maxRedirects: 0 });
    const status = response.status();

    expect(status, `the server answered an Edit Grantor Assignment request with the switch off with ${status}; expected a refusal (4xx)`).toBeGreaterThanOrEqual(400);
    expect(status, `the server answered an Edit Grantor Assignment request with the switch off with ${status}; expected a refusal (4xx)`).toBeLessThan(500);
  });

  // ---------- AC-3: switch on and non-MGM grant -> rejected ----------

  test("AC-3: with pam.feature.assignmentEdit on, the server rejects (4xx) an Edit Grantor Assignment request for a GMM grant with a non-empty message, while the same request for an MGM grant is allowed", async ({ request }) => {
    test.skip(!FLAG_ON, "ST022_FLAG_ON is not 1: the switch is off in this environment, so the non-MGM test does not apply");

    // Control: the MGM grant is allowed in the same run. So the refusal below is caused by the grant not being MGM.
    const control = await request.get(editAssignmentPath(MGM_ID), { maxRedirects: 0 });
    expect(control.status(), "the control MGM grant request must be allowed so the refusal can be attributed to the GMM grant").toBeGreaterThanOrEqual(200);
    expect(control.status(), "the control MGM grant request must be allowed so the refusal can be attributed to the GMM grant").toBeLessThan(300);

    const response = await request.get(editAssignmentPath(GMM_ID), { maxRedirects: 0 });
    const status = response.status();
    expect(status, `the server answered an Edit Grantor Assignment request for a GMM grant with ${status}; expected a refusal (4xx)`).toBeGreaterThanOrEqual(400);
    expect(status, `the server answered an Edit Grantor Assignment request for a GMM grant with ${status}; expected a refusal (4xx)`).toBeLessThan(500);

    // "A clear message": the story gives no wording, so only a non-empty body is checked here.
    const body = (await response.text()).trim();
    expect(body, "the refusal for a GMM grant must carry a message, not an empty body").not.toBe("");
  });
});
