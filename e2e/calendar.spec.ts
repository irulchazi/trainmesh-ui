import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("Calendar sidebar opens demo months and activity details", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("complementary", { name: "Main navigation" }).getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Training Calendar", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "This month", exact: true }).click();
  await page.getByRole("link", { name: "Morning tempo run, Running" }).click();
  await expect(page).toHaveURL(/\/activities\/run-01/);
  await expect(page.getByRole("heading", { name: "Morning tempo run", exact: true })).toBeVisible();
});
