import { expect, test } from "@playwright/test";
import type { GarminSync, ProviderConnection } from "../app/lib/types";
import { getDemoActivities } from "../app/lib/activities";
import { buildOverviewData } from "../app/lib/dashboard";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses on the dedicated live-adapter server.");

test("overview navigation and filters use compact summaries without loading activity pages", async ({ page }) => {
  const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
  const requests: string[] = [];
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    if (url.pathname === "/api/auth/session") {
      await route.fulfill({ json: { athlete: { id: "athlete", email: "test@example.com", displayName: "Test athlete", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" } });
    } else if (url.pathname === "/api/dashboard/overview") {
      const period = url.searchParams.get("period");
      const sport = url.searchParams.get("sport") ?? "all";
      if (period === "custom") {
        await route.fulfill({ json: buildOverviewData(activities, "2026-10-09", { period, sport, start: url.searchParams.get("start")!, end: url.searchParams.get("end")! }) });
      } else {
        expect(["month", "week", "year"]).toContain(period);
        await route.fulfill({ json: buildOverviewData(activities, "2026-10-09", { period: period as "month" | "week" | "year", sport }) });
      }
    } else if (url.pathname === "/api/imports") await route.fulfill({ json: { items: [], nextCursor: null } });
    else if (url.pathname === "/api/duplicates") await route.fulfill({ json: [] });
    else if (url.pathname === "/api/connections/garmin") await route.fulfill({ json: { providerId: "garmin", status: "disconnected", available: true, hasKey: false } });
    else await route.fulfill({ status: 500, json: { error: { code: "unexpected_request", message: "Overview must not load activity pages." } } });
  });
  await page.goto("/sources");
  await expect(page.getByRole("heading", { name: "Your activities, connected." })).toBeVisible();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  const sessions = page.locator(".metric-card").filter({ has: page.getByText("Sessions", { exact: true }) }).locator("strong");
  await expect(sessions).toHaveText("5");
  expect(requests.filter((path) => path === "/api/dashboard/overview")).toHaveLength(1);
  expect(requests).not.toContain("/api/activities");
  await page.getByRole("combobox", { name: "Overview sport" }).selectOption("cycling");
  await expect(sessions).toHaveText("2");
  await page.getByRole("combobox", { name: "Overview date range" }).selectOption("year");
  await expect(sessions).toHaveText("5");
  await page.getByRole("combobox", { name: "Overview date range" }).selectOption("custom");
  await page.getByLabel("Start date").fill("2026-10-08");
  await page.getByLabel("End date").fill("2026-10-09");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(sessions).toHaveText("0");
  await page.getByRole("link", { name: "Sources & imports", exact: true }).click();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(sessions).toHaveText("5");
  expect(requests.filter((path) => path === "/api/dashboard/overview")).toHaveLength(5);
  expect(requests).not.toContain("/api/activities");
});

test("personal key connection, recovery, progress, and disconnect work on mobile", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.addCookies([{ name: "trainmesh_csrf", value: "mock-csrf", url: "http://127.0.0.1:4174" }]);
  const run: GarminSync = { id: "run-1", status: "queued", discovered: 0, imported: 0, summaryOnly: 0, failed: 0, skipped: 0, unchanged: 0, discoveryComplete: false, errorCode: null, errorMessage: null, nextAttemptAt: null, createdAt: "2026-11-03T00:00:00Z", updatedAt: "2026-11-03T00:00:00Z" };
  let connection: ProviderConnection = { providerId: "garmin", status: "disconnected", available: true, hasKey: false };
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let body: unknown;
    if (path === "/api/auth/session") body = { athlete: { id: "athlete", email: "test@example.com", displayName: "Test athlete", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" };
    else if (path === "/api/imports") body = { items: [], nextCursor: null };
    else if (path === "/api/duplicates") body = [];
    else if (path === "/api/connections/garmin") {
      if (request.method() === "PUT") {
        expect(request.headers()["x-csrf-token"]).toBe("mock-csrf");
        if (request.postDataJSON().apiKey === "invalid-key") {
          await route.fulfill({ status: 422, json: { error: { code: "garmin_key_rejected", message: "Garmin rejected this key. Generate a new Personal API key." } } });
          return;
        }
        connection = { ...connection, status: "connected", hasKey: true, latestSync: { ...run } };
      }
      if (request.method() === "DELETE") connection = { ...connection, status: "disconnected", hasKey: false, latestSync: { ...run, status: "cancelled" } };
      body = connection;
    } else if (path === "/api/connections/garmin/syncs") {
      connection = { ...connection, latestSync: { ...run, id: "run-2" } };
      body = connection.latestSync;
    } else { await route.fulfill({ status: 404, json: { error: { code: "not_found", message: "Not found." } } }); return; }
    await route.fulfill({ json: body });
  });

  await page.goto("/sources");
  await expect(page.getByRole("heading", { name: "Your activities, connected." })).toBeVisible();
  const key = page.getByLabel("Garmin Personal API key");
  await expect(key).toHaveAttribute("type", "password");
  await key.fill("invalid-key");
  await page.getByRole("button", { name: "Save and connect" }).click();
  await expect(page.getByRole("alert")).toContainText("Garmin rejected this key");
  await expect(key).toHaveValue("");
  await key.fill("synthetic-test-key");
  await page.getByRole("button", { name: "Save and connect" }).click();
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.getByText("Sync queued")).toBeVisible();
  await expect(key).toHaveValue("");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("synthetic-test-key");
  connection = { ...connection, lastSyncAt: "2026-11-03T00:00:00Z", latestSync: { ...run, status: "complete", discovered: 12, imported: 12, summaryOnly: 2, discoveryComplete: true } };
  await expect(page.getByText("Sync complete")).toBeVisible({ timeout: 6000 });
  await expect(page.getByText(/12 imported · 2 summary only/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Import FIT file" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/garmin-personal-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.screenshot({ path: "test-results/garmin-personal-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText("Sync queued")).toBeVisible();
  await page.getByRole("button", { name: "Disconnect" }).click();
  await expect(page.getByText("Not connected", { exact: true })).toBeVisible();
  await expect(page.getByText(/Imported history is kept/)).toBeVisible();
});

test("summary-only Garmin activities explain missing session and sensor data", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") {
      await route.fulfill({ json: { athlete: { id: "athlete", email: "test@example.com", displayName: "Test athlete", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" } });
    } else if (path === "/api/activities/summary-1") {
      await route.fulfill({ json: {
        id: "summary-1", title: "Garmin summary run", sport: "running", subSport: "running",
        startedAt: "2026-11-03T00:00:00Z", localDate: "2026-11-03", timeZone: "Asia/Jakarta",
        elapsedSeconds: 3600, activeSeconds: 3500, movingSeconds: null, distanceMeters: 10000,
        elevationMeters: null, avgHeartRate: null, avgPower: null, avgSpeedMps: null,
        device: null, legCount: 0, sourceCount: 1, sourceOrigins: ["garmin_personal_api"],
        detailLevel: "summary", legs: [], provenance: { origin: "garmin_personal_api" },
      } });
    } else await route.fulfill({ status: 404, json: { error: { code: "not_found", message: "Not found." } } });
  });
  await page.goto("/activities/summary-1");
  await expect(page.getByRole("heading", { name: "Garmin summary run" })).toBeVisible();
  await expect(page.getByText("Garmin summary", { exact: true })).toBeVisible();
  await expect(page.getByText("Session details are unavailable for this summary-only activity.")).toBeVisible();
  await expect(page.getByText(/Garmin summary only. The original FIT file is unavailable/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Export JSON" })).toHaveAttribute("href", "/api/activities/summary-1/export");
});
