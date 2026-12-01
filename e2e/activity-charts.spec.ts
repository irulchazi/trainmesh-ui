import { expect, test } from "@playwright/test";
import { stubMapTiles } from "./map-tiles";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses sample activity data.");

test("activity charts share keyboard inspection, expand, and fit mobile screens", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await stubMapTiles(page);
  await page.goto("/activities/run-01");
  for (const name of ["Elevation m", "Pace /km", "Heart rate bpm", "Stride length m", "Run cadence spm"]) {
    await expect(page.getByRole("region", { name, exact: true })).toBeVisible();
  }
  const elevation = page.getByRole("region", { name: "Elevation m", exact: true });
  const slider = page.getByRole("slider", { name: /Inspect readings/ });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await expect(page.locator(".sensor-cursor")).toHaveCount(5);
  await elevation.getByRole("button", { name: "Expand elevation chart" }).click();
  await expect(elevation.getByRole("img")).toHaveCSS("height", "320px");
  await elevation.getByRole("button", { name: "Collapse elevation chart" }).click();
  await page.locator(".leg-stack").screenshot({ path: "test-results/activity-charts-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Main navigation", exact: true })).not.toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator(".leg-stack").screenshot({ path: "test-results/activity-charts-mobile.png" });
  expect(errors).toEqual([]);
});
