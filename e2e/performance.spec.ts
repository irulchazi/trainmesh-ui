import { expect, test } from "@playwright/test";
import { stubMapTiles } from "./map-tiles";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("Performance navigation, weekly inspection, settings, exertion and responsive layout", async ({ page }) => {
  await stubMapTiles(page);
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto("/performance");
  await expect(page.getByRole("heading", { name: "Relative Effort", exact: true })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Main navigation" }).getByRole("link", { name: "Relative Effort" })).toHaveAttribute("aria-current", "page");
  await page.locator(".topbar").getByRole("button", { name: "Close AI chat" }).click();
  await expect(page.getByRole("img", { name: /Six-week relative effort/ })).toBeVisible();
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(page).toHaveURL(/week=/);
  await page.reload();
  await expect(page.getByText("SELECTED WEEK", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Back to this week/ }).click();
  await page.getByRole("spinbutton", { name: "Maximum heart rate" }).fill("185");
  await page.getByRole("button", { name: "Save heart rate" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Heart-rate setting saved");
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Maximum heart rate" })).toHaveValue("185");
  await page.screenshot({ path: "test-results/performance-desktop.png", fullPage: true });
  const activity = page.locator(".effort-activity").first();
  const href = await activity.getAttribute("href");
  if (href) {
    await activity.click();
    await page.getByRole("combobox", { name: "How did this activity feel?" }).selectOption("8");
    await page.getByRole("button", { name: "Save exertion" }).click();
    await expect(page.locator(".activity-effort").getByRole("status")).toContainText("Effort updated");
    await expect(page.locator(".activity-effort-overview")).toContainText("Perceived exertion");
    await page.getByRole("link", { name: "View weekly effort" }).click();
    await expect(page.locator(`.effort-activity[href='${href}']`)).toContainText("Perceived exertion");
  }
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page.evaluate(() => ({ width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth,
      elements: [...document.querySelectorAll("main *")].filter((element) => element.getBoundingClientRect().right > window.innerWidth).map((element) => ({ tag: element.tagName, className: element.getAttribute("class"), right: element.getBoundingClientRect().right })).slice(-12) }));
    expect(overflow.scrollWidth, JSON.stringify(overflow)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("complementary", { name: "Main navigation" }).getByRole("link", { name: "Relative Effort" }).click();
  await expect(page.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "false");
  await page.screenshot({ path: "test-results/performance-mobile.png", fullPage: true });
});
