import { expect, test } from "@playwright/test";
import { stubMapTiles } from "./map-tiles";

test.beforeEach(async ({ page }) => { await stubMapTiles(page); });

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo-only browser checks.");
const dashboardTest = test.extend({ timezoneId: "Asia/Jakarta" });

test("overview, activity library, detail and direct route", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your training, in focus." })).toBeVisible();
  await expect(page.getByText("Demo data")).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard-desktop.png", fullPage: true });
  await page.getByRole("link", { name: "All activities" }).click();
  await expect(page.getByRole("heading", { name: "Every effort, accounted for." })).toBeVisible();
  await page.getByRole("link", { name: /Morning tempo run/ }).click();
  await expect(page.getByRole("heading", { name: "Morning tempo run" })).toBeVisible();
  await expect(page.getByText("No Garmin account is connected to this preview.")).toBeVisible();
  await page.goto("/activities/ride-01");
  await expect(page.getByRole("heading", { name: "Coastal endurance ride" })).toBeVisible();
  await expect(page.getByText("Average power")).toBeVisible();
  await page.goto("/activities/unknown");
  await expect(page.getByText("We couldn't find that page or activity.")).toBeVisible();
});

test("activity filters show a useful empty state", async ({ page }) => {
  await page.goto("/activities");
  await page.getByRole("searchbox", { name: "Search activities" }).fill("swimming");
  await expect(page.getByRole("heading", { name: "No activities match" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search activities" }).fill("");
  await page.getByRole("combobox", { name: "Sport" }).selectOption("cycling");
  await expect(page.getByRole("link", { name: /Coastal endurance ride/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Morning tempo run/ })).toHaveCount(0);
});

dashboardTest("overview month, week, year, and custom ranges work on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-10-09T12:00:00Z"));
  await page.goto("/");
  const period = page.getByRole("combobox", { name: "Overview date range" });
  const sport = page.getByRole("combobox", { name: "Overview sport" });
  const sessions = page.locator(".metric-card").filter({ has: page.getByText("Sessions", { exact: true }) });
  await expect(period).toHaveValue("month");
  await expect(sport).toHaveValue("all");
  await expect(sessions.locator("strong")).toHaveText("5");
  await expect(page.getByRole("img", { name: /Daily distance, Oct 1, 2026 – Oct 31, 2026/ })).toBeVisible();
  await expect(page.locator(".weekly-bar-group")).toHaveCount(31);
  await expect(page.locator(".weekly-bar-label").first()).toHaveText("1");
  await expect(page.locator(".weekly-bar-label").last()).toHaveText("31");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/dashboard-month-mobile.png", fullPage: true });
  await sport.selectOption("cycling");
  await expect(sessions.locator("strong")).toHaveText("2");
  await expect(page.locator(".weekly-bar-value")).toHaveText(["33 km", "58 km"]);
  await expect(page.getByRole("link", { name: /Morning tempo run/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Coastal endurance ride/ })).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard-cycling-mobile.png", fullPage: true });
  await period.selectOption("week");
  await expect(sport).toHaveValue("cycling");
  await expect(sessions.locator("strong")).toHaveText("1");
  await sport.selectOption("all");
  await period.selectOption("week");
  await expect(page.getByRole("heading", { name: "This week", exact: true })).toBeVisible();
  await expect(sessions.locator("strong")).toHaveText("3");
  await expect(page.locator(".weekly-bar-label")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  await expect(page.locator(".weekly-bar-group").filter({ has: page.locator(".weekly-bar--current") }).locator(".weekly-bar-label")).toHaveText("Fri");
  expect(await page.locator(".training-chart-scroll").evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: "test-results/dashboard-week-mobile.png", fullPage: true });
  await period.selectOption("month");
  await expect(sessions.locator("strong")).toHaveText("5");
  await period.selectOption("year");
  await expect(page.getByRole("heading", { name: "This year", exact: true })).toBeVisible();
  await expect(sessions.locator("strong")).toHaveText("16");
  await expect(page.getByRole("img", { name: /Monthly distance/ })).toBeVisible();
  expect(await page.locator(".training-chart-scroll").evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/dashboard-year-mobile.png", fullPage: true });
  await period.selectOption("custom");
  await page.getByLabel("Start date").fill("2026-10-10");
  await page.getByLabel("End date").fill("2026-10-09");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(page.getByRole("alert")).toHaveText("End date must be on or after start date.");
  await page.getByLabel("Start date").fill("2026-10-07");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(sessions.locator("strong")).toHaveText("2");
  await expect(page.getByRole("link", { name: /Morning tempo run/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Coastal endurance ride/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Easy aerobic miles/ })).toHaveCount(0);
  await page.screenshot({ path: "test-results/dashboard-custom-mobile.png", fullPage: true });
  await page.getByLabel("Start date").fill("2020-01-01");
  await page.getByLabel("End date").fill("2020-01-02");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(page.getByRole("heading", { name: "No activities in this range" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

dashboardTest("daily training volume fits its card on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.clock.setFixedTime(new Date("2026-10-09T12:00:00Z"));
  await page.goto("/");
  await expect(page.locator(".weekly-bar-group")).toHaveCount(31);
  await page.locator(".dashboard-summary").screenshot({ path: "test-results/dashboard-filters-desktop.png" });
  await expect(page.locator(".weekly-bar-value")).toHaveText(["33 km", "22 km", "8 km", "58 km", "10 km"]);
  await expect(page.locator(".weekly-bar-group").nth(1).locator(".weekly-bar-value")).toHaveCount(0);
  await expect(page.locator(".weekly-bar-group").last().locator(".weekly-bar-value")).toHaveCount(0);
  expect(await page.locator(".training-chart-scroll").evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.locator(".chart-card").screenshot({ path: "test-results/dashboard-month-desktop.png" });
  await page.getByRole("combobox", { name: "Overview date range" }).selectOption("week");
  await expect(page.locator(".weekly-bar-label")).toHaveText(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  await expect(page.locator(".weekly-bar-value")).toHaveText(["8 km", "58 km", "10 km"]);
  await page.locator(".chart-card").screenshot({ path: "test-results/dashboard-week-desktop.png" });
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(page.locator(".weekly-bar-value")).toHaveText(["5 mi", "36 mi", "6 mi"]);
});

test("Garmin connection and FIT imports are honest demo states", async ({ page }) => {
  await page.goto("/sources");
  await expect(page.getByText("Garmin OAuth is not active")).toBeVisible();
  await page.screenshot({ path: "test-results/sources-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Preview connection" }).click();
  await expect(page.getByText("Demo connected")).toBeVisible();
  await expect(page.getByText("No Garmin account was accessed.")).toBeVisible();

  await page.locator('input[type="file"]').setInputFiles({ name: "route.gpx", mimeType: "application/gpx+xml", buffer: Buffer.from("sample file bytes") });
  await expect(page.getByRole("alert")).toContainText("Choose a Garmin .fit activity file.");
  await page.locator('input[type="file"]').setInputFiles({ name: "morning.fit", mimeType: "application/octet-stream", buffer: Buffer.from("sample file bytes") });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByText("The selected file was not uploaded, read, or saved.")).toBeVisible();
  await expect(page.getByText("Preview complete")).toBeVisible({ timeout: 5000 });

  await page.getByRole("checkbox", { name: "Simulate an import error" }).check();
  await page.locator('input[type="file"]').setInputFiles({ name: "failure.fit", mimeType: "application/octet-stream", buffer: Buffer.from("sample file bytes") });
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByText("Preview failed")).toBeVisible({ timeout: 5000 });
  await page.reload();
  await expect(page.getByText("Demo connected")).toBeVisible();
  await expect(page.getByText("Preview complete")).toBeVisible();
  await expect(page.getByText("Preview failed")).toBeVisible();
  await page.getByRole("button", { name: "Reset preview" }).click();
  await expect(page.getByText("Not connected")).toBeVisible();
  await expect(page.getByText("No import previews yet.")).toBeVisible();
});

test("mobile navigation and keyboard skip link work", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your training, in focus." })).toBeVisible();
  await page.screenshot({ path: "test-results/dashboard-mobile.png", fullPage: true });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Sources & imports" }).click();
  await expect(page.getByRole("heading", { name: "Your activities, connected." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
});
