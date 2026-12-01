import { expect, test } from "@playwright/test";
import { getDemoRacePredictions, setDemoRaceSettings } from "../app/lib/demo-race-prediction";
import type { RacePredictionSettings } from "../app/lib/types";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses.");

test("live predictions retry failures, stay empty without data, persist inputs and preserve failed edits", async ({ page }) => {
  let failLoad = true;
  let failSave = false;
  let settings: RacePredictionSettings = { reference: null, weeklyDistanceMeters: null };
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", email: "test@example.com", timeZone: "Asia/Jakarta" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", model: null, message: "Not configured." } });
    else if (path === "/api/performance/race-predictions/settings") {
      expect(request.method()).toBe("PUT");
      if (failSave) await route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Save unavailable" } } });
      else { settings = request.postDataJSON() as RacePredictionSettings; await route.fulfill({ json: settings }); }
    } else if (path === "/api/performance/race-predictions") {
      if (failLoad) await route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Try again." } } });
      else {
        // Explicit test fixture: live mode receives only these mocked API values.
        setDemoRaceSettings(settings, "2026-11-24");
        const report = getDemoRacePredictions("2026-11-24");
        if (!settings.reference) {
          report.reference = null;
          report.unavailableReason = "No qualifying recorded effort in the last 90 days.";
          report.predictions = report.predictions.map((prediction) => ({ ...prediction, predictedSeconds: null, baselineSeconds: null, method: null }));
        }
        await route.fulfill({ json: report });
      }
    } else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/performance/race-prediction");
  await expect(page.getByRole("alert")).toContainText("Unable to load your race predictions");
  failLoad = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Start with a recent effort" })).toBeVisible();
  await expect(page.getByText("Awaiting a reference", { exact: true })).toHaveCount(4);
  await expect(page.getByText("Demo estimates are illustrative.", { exact: false })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Use a known race result" }).check();
  await page.getByLabel("Finish time").fill("50:00");
  await page.getByLabel("Race date").fill("2026-11-20");
  await page.getByLabel("Typical weekly distance (km/week)").fill("40");
  await page.getByRole("button", { name: "Save prediction inputs" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Prediction inputs saved");
  await page.reload();
  await expect(page.getByLabel("Finish time")).toHaveValue("50:00");
  await expect(page.getByRole("article", { name: "Marathon prediction", exact: true })).toContainText("4:09:04");
  failSave = true;
  await page.getByLabel("Finish time").fill("49:00");
  await page.getByRole("button", { name: "Save prediction inputs" }).click();
  await expect(page.getByRole("alert")).toContainText("Save unavailable");
  await expect(page.getByLabel("Finish time")).toHaveValue("49:00");
  failSave = false;
  await page.getByRole("button", { name: "Use automatic", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText("Automatic selection restored");
  await expect(page.getByRole("heading", { name: "Start with a recent effort" })).toBeVisible();
});
