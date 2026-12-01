import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("Hall of Fame navigation, units, activity links, and responsive layout", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto("/");
  const navigation = page.getByRole("complementary", { name: "Main navigation" });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  const link = navigation.getByRole("link", { name: "Hall of Fame" });
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Hall of Fame", exact: true })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(5);
  const first = page.getByRole("article", { name: "1K personal best", exact: true });
  await expect(first).toContainText("1.00 km");
  const time = await first.locator(".record-time").innerText();
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(first).toContainText("0.62 mi");
  await expect(first.locator(".record-time")).toHaveText(time);
  await expect(page.getByRole("article", { name: "Marathon personal best", exact: true })).toContainText("No record yet");
  await page.screenshot({ path: "test-results/hall-of-fame-desktop.png", fullPage: true });
  await first.getByRole("link").click();
  await expect(page).toHaveURL(/\/activities\/run-/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Hall of Fame", exact: true })).toBeVisible();
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await navigation.getByRole("link", { name: "Activities", exact: true }).click();
  await page.getByRole("button", { name: "Open menu" }).click();
  await link.click();
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  await expect(navigation).toHaveCSS("transform", "matrix(1, 0, 0, 1, -250, 0)");
  await page.screenshot({ path: "test-results/hall-of-fame-mobile.png", fullPage: true });
});
