import { test, expect, Page } from "@playwright/test";

test.skip(!process.env.BASE_URL, "BASE_URL is not set; these tests run for real in nValidate");

// Focus: who may do what for Home "My Assigned Grants" saved filters (PAM-14 / U-06.1).
//
// Assumptions (the story does not name these exactly):
// - The app needs no login (testLogin none), so missing-login and wrong-role cases do not apply.
//   Ownership is checked by grid scope: Home filters must not show Contacts - By Grant filters.
// - Home is served at the root path "/".
// - The Home funnel button is the button whose accessible name contains "Saved filters"
//   (the caret is part of that button). Its menu items are exposed as role "menuitem".
// - "Manage My Filters" from Home opens the existing route "/saved-filters" (routes are unchanged).
// - The back link from that page reads "Back to My Assigned Grants" (analogous to the
//   "Back to Contacts - By Grant" text the story names for the Contacts page).
// - No test creates or deletes saved filters, so no cleanup is needed.

const HOME = "/";
const SAVED_FILTERS = "/saved-filters";

async function openHomeFunnel(page: Page) {
  await page.goto(HOME);
  const funnel = page.getByRole("button", { name: /saved filters/i });
  await expect(funnel).toBeVisible();
  await funnel.click();
}

// AC-6: the Home funnel menu offers Clear Filters, Save Filters As…, Manage My Filters.
test("AC-6: Home funnel menu offers Clear Filters, Save Filters As…, Manage My Filters", async ({ page }) => {
  await openHomeFunnel(page);
  await expect(page.getByRole("menuitem", { name: "Clear Filters" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Save Filters As…" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Manage My Filters" })).toBeVisible();
});

// AC-6 (negative): G-HOME-12 says no separate saved-filters link may sit on the Home page;
// the old plain link to /saved-filters must be gone, so a user cannot reach it outside the funnel.
test("AC-6: Home has no separate saved-filters link outside the funnel menu", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.locator('a[href="/saved-filters"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: /saved filters/i })).toHaveCount(0);
});

// AC-7: saved filters opened from Home belong to the "My Assigned Grants" grid, not Contacts.
test("AC-7: Manage My Filters from Home is scoped to My Assigned Grants, not Contacts", async ({ page }) => {
  await openHomeFunnel(page);
  await page.getByRole("menuitem", { name: "Manage My Filters" }).click();
  await expect(page).toHaveURL(new RegExp(`${SAVED_FILTERS}$|${SAVED_FILTERS}[/?#]`));

  const body = await page.locator("body").innerText();
  expect(body).toContain("My Assigned Grants");
  expect(body).not.toContain("Contacts - By Grant");
});

// AC-7 (negative): a Contacts grid label must not appear for a Home-originated request.
test("AC-7: Home saved filters page does not show the Contacts - By Grant heading or back link", async ({ page }) => {
  await openHomeFunnel(page);
  await page.getByRole("menuitem", { name: "Manage My Filters" }).click();
  await expect(page.getByText("My saved filters for Contacts - By Grant")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Back to Contacts - By Grant/ })).toHaveCount(0);
});

// AC-8: Manage My Filters from Home lists Home filters and links back to Home.
test("AC-8: Manage My Filters from Home links back to Home", async ({ page }) => {
  await openHomeFunnel(page);
  await page.getByRole("menuitem", { name: "Manage My Filters" }).click();

  const back = page.getByRole("link", { name: /Back to My Assigned Grants/ });
  await expect(back).toBeVisible();
  await expect(page.getByRole("link", { name: /Back to Contacts - By Grant/ })).toHaveCount(0);

  await back.click();
  expect(new URL(page.url()).pathname).toBe(HOME);
  await expect(page.getByRole("button", { name: /saved filters/i })).toBeVisible();
});

// AC-8 (negative): with no Home-created filters the list must not fall back to Contacts filters.
test("AC-8: Manage My Filters from Home does not list Contacts - By Grant filters", async ({ page }) => {
  await openHomeFunnel(page);
  await page.getByRole("menuitem", { name: "Manage My Filters" }).click();
  const body = await page.locator("body").innerText();
  expect(body).not.toContain("Contacts - By Grant");
});
