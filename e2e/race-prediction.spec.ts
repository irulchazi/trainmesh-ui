import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("Race Prediction navigation, saved inputs, units, comparison, reset and responsive layout", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto("/performance");
  await page.locator(".topbar").getByRole("button", { name: "Close AI chat" }).click();
  await page.getByRole("link", { name: "Race Prediction", exact: true }).click();
  await expect(page).toHaveURL(/performance\/race-prediction$/);
  await expect(page.getByRole("link", { name: "Race Prediction", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Race predictions", exact: true }).getByRole("article")).toHaveCount(4);
  await expect(page.getByText("Demo estimates are illustrative.", { exact: false })).toBeVisible();
  await page.getByRole("checkbox", { name: "Use a known race result" }).check();
  await page.getByLabel("Finish time").fill("50:00");
  await page.getByLabel("Typical weekly distance (km/week)").fill("40");
  await page.getByRole("button", { name: "Save prediction inputs" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Prediction inputs saved");
  const marathon = page.getByRole("article", { name: "Marathon prediction", exact: true });
  await expect(marathon).toContainText("4:09:04");
  await marathon.getByText("Compare Riegel baseline").click();
  await expect(marathon.getByText("3:53:21", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Finish time")).toHaveValue("50:00");
  await expect(page.getByLabel("Typical weekly distance (km/week)")).toHaveValue("40");
  await page.screenshot({ path: "test-results/race-prediction-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(page.getByRole("article", { name: "10K prediction", exact: true })).toContainText("8:03 /mi");
  await expect(page.getByLabel("Typical weekly distance (mi/week)")).toHaveValue("24.854848");
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Main navigation" })).not.toBeInViewport();
  await page.screenshot({ path: "test-results/race-prediction-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "Use automatic", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Automatic selection restored");
  await expect(page.getByRole("checkbox", { name: "Use a known race result" })).not.toBeChecked();
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Use a known race result" })).not.toBeChecked();
  await expect(page.getByLabel("Typical weekly distance (mi/week)")).toBeEmpty();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Relative Effort", exact: true }).click();
  await expect(page.getByRole("img", { name: /Six-week relative effort/ })).toBeVisible();
});
