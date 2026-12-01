import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("Pace Calculator navigation, race times, unit conversion, validation and responsive splits", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto("/performance/pace-calculator");
  await expect(page.getByRole("heading", { name: "Running Pace Calculator", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Performance", exact: true })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Pace Calculator", exact: true })).toHaveAttribute("aria-current", "page");
  await page.locator(".topbar").getByRole("button", { name: "Close AI chat" }).click();
  await page.getByLabel("Minutes", { exact: true }).fill("5");
  await page.getByLabel("Seconds", { exact: true }).fill("00");
  await page.getByRole("button", { name: "Calculate finish times" }).click();
  const marathon = page.getByRole("article", { name: "Marathon finish time", exact: true });
  await expect(marathon).toContainText("3:30:59");
  await expect(page.getByRole("article", { name: "5K finish time", exact: true })).toContainText("25:00");
  await expect(page.getByRole("columnheader", { name: /Your pace 5:00/ })).toBeVisible();
  await page.screenshot({ path: "test-results/pace-calculator-desktop.png", fullPage: true });

  await page.getByRole("radio", { name: "min /mi" }).check();
  await expect(page.getByLabel("Minutes", { exact: true })).toHaveValue("8");
  await expect(page.getByLabel("Seconds", { exact: true })).toHaveValue("03");
  await page.getByRole("button", { name: "Calculate finish times" }).click();
  await expect(marathon).toContainText("3:30:59");
  await page.getByRole("button", { name: "km", exact: true }).click();
  await expect(page.getByLabel("Minutes", { exact: true })).toHaveValue("5");
  await expect(page.getByLabel("Seconds", { exact: true })).toHaveValue("00");
  await page.getByLabel("Seconds", { exact: true }).fill("60");
  await page.getByRole("button", { name: "Calculate finish times" }).click();
  await expect(page.getByRole("alert")).toContainText("0–59 seconds");
  await expect(marathon).toContainText("3:30:59");
  await page.getByLabel("Seconds", { exact: true }).fill("00");
  await page.getByRole("button", { name: "Calculate finish times" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await page.getByRole("checkbox", { name: "Show all splits" }).check();
  await expect(page.getByRole("rowheader", { name: "1 km", exact: true })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "50K", exact: true })).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Show all splits" }).uncheck();
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Main navigation" })).not.toBeInViewport();
  const comparison = page.getByRole("region", { name: "Finish time comparison table" });
  await comparison.scrollIntoViewIfNeeded();
  await comparison.focus();
  await page.keyboard.press("ArrowRight");
  await expect(comparison).toBeFocused();
  await page.screenshot({ path: "test-results/pace-calculator-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("link", { name: "Pace Calculator", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Race Prediction", exact: true }).click();
  await expect(page).toHaveURL(/performance\/race-prediction$/);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Pace Calculator", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Running Pace Calculator", exact: true })).toBeVisible();
});
