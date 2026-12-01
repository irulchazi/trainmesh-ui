import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses.");

test("live personal bests show empty state, retry failures, and reload fresh records", async ({ page }) => {
  let fail = true;
  let populated = false;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", email: "test@example.com" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", model: null, message: "Not configured." } });
    else if (path === "/api/hall-of-fame") {
      if (fail) await route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Try again." } } });
      else await route.fulfill({ json: { runningActivityCount: populated ? 1 : 0, eligibleActivityCount: populated ? 1 : 0,
        records: [["1K", 1000], ["5K", 5000], ["10K", 10000], ["Half Marathon", 21097.5], ["Marathon", 42195]].map(([label, distanceMeters], index) => ({ label, distanceMeters,
          effort: populated && index === 0 ? { activityId: "real-run", activityTitle: "My race", startedAt: "2026-01-01T23:30:00Z", timeZone: "Asia/Jakarta", elapsedSeconds: 250, startOffsetSeconds: 30, endOffsetSeconds: 280 } : null })) } });
    } else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/hall-of-fame");
  await expect(page.getByRole("alert")).toContainText("Unable to load your personal bests");
  await expect(page.getByRole("article")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(5);
  await expect(page.getByText("No record yet", { exact: true })).toHaveCount(5);
  await expect(page.getByRole("link", { name: /Connect Garmin or import/ })).toBeVisible();
  populated = true;
  await page.reload();
  const record = page.getByRole("article", { name: "1K personal best", exact: true });
  await expect(record).toContainText("4:10");
  await expect(record).toContainText("Jan 2, 2026");
  await expect(record.getByRole("link")).toHaveAttribute("href", "/activities/real-run");
  await expect(page.getByText("No record yet", { exact: true })).toHaveCount(4);
});
