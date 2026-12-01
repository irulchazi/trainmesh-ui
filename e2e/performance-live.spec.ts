import { expect, test } from "@playwright/test";
import { demoPerformance } from "../app/lib/performance";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses.");

test("live effort retries errors, stays empty without data and saves heart-rate settings", async ({ page }) => {
  let fail = true;
  let maximum: number | null = null;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", email: "test@example.com" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", model: null, message: "Not configured." } });
    else if (path === "/api/performance/settings") {
      expect(request.method()).toBe("PUT");
      maximum = (request.postDataJSON() as { maxHeartRate: number }).maxHeartRate;
      await route.fulfill({ json: { maxHeartRate: maximum } });
    } else if (path === "/api/performance") {
      if (fail) await route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Try again." } } });
      else await route.fulfill({ json: demoPerformance([], "2026-11-19", maximum) });
    } else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/performance");
  await expect(page.getByRole("alert")).toContainText("Unable to load your relative effort");
  fail = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Building your baseline" })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Maximum heart rate" })).toBeEmpty();
  await expect(page.getByRole("link", { name: /Connect Garmin or import/ })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Maximum heart rate" }).fill("190");
  await page.getByRole("button", { name: "Save heart rate" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Heart-rate setting saved");
  await page.reload();
  await expect(page.getByRole("spinbutton", { name: "Maximum heart rate" })).toHaveValue("190");
  await page.getByText("How Relative Effort works", { exact: true }).click();
  await expect(page.getByText("These are TrainMesh estimates; scores will differ from Strava.", { exact: false })).toBeVisible();
});
