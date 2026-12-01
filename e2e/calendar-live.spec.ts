import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses.");

test("year and month totals stay separated with large values at every screen size", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", timeZone: "UTC" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", message: "Not configured." } });
    else if (path === "/api/calendar") await route.fulfill({ json: { year: 2026, today: "2026-01-10", activities: [
      { id: "january", title: "January training", sport: "cycling", localDate: "2026-01-01", startedAt: "2026-01-01T06:00:00Z", timeZone: "UTC", activeSeconds: 189.7 * 3600, distanceMeters: 1411100 },
      { id: "february", title: "February training", sport: "cycling", localDate: "2026-02-01", startedAt: "2026-02-01T06:00:00Z", timeZone: "UTC", activeSeconds: 10 * 3600, distanceMeters: 1000000 },
    ] } });
    else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/calendar?year=2026");
  const totals = page.locator(".calendar-stats");
  await expect(totals.locator("dd")).toHaveText(["199.7", "2411.1", "2", "2"]);
  for (const view of ["year", "month"]) {
    if (view === "month") {
      await page.getByRole("link", { name: "View January 2026, 1 activity" }).click();
      await expect(page.getByRole("heading", { name: "January 2026", exact: true })).toBeVisible();
      await expect(totals.locator("dd")).toHaveText(["189.7", "1411.1", "1", "1"]);
    }
    for (const width of [1512, 1280, 980, 768, 540, 390, 320]) {
      await page.setViewportSize({ width, height: 982 });
      const overflow = await totals.locator(":scope > div").evaluateAll((metrics) => metrics.flatMap((metric) => {
        const bounds = metric.getBoundingClientRect();
        return [...metric.children].flatMap((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const text = range.getBoundingClientRect();
          const centered = Math.abs((text.left + text.right) / 2 - (bounds.left + bounds.right) / 2) <= 1;
          return !centered || text.left < bounds.left + 4 || text.right > bounds.right - 4 || text.top < bounds.top || text.bottom > bounds.bottom ? [element.textContent] : [];
        });
      }));
      expect(overflow, `${view} totals must stay within their own metric at ${width}px`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    for (const width of [1512, 390]) {
      await page.setViewportSize({ width, height: 982 });
      await page.locator(".calendar-summary").screenshot({ path: `test-results/calendar-${view}-totals-${width}.png`, animations: "disabled" });
    }
  }
});

test("long activity names and stacked sessions stay inside their calendar cells", async ({ page }) => {
  const entries = [
    { id: "repeats", title: "Tangerang - Speed Repeats with a very long activity name", sport: "running", localDate: "2026-01-16" },
    { id: "unbroken", title: "EveningStrengthTraining".repeat(5), sport: "training", localDate: "2026-01-16" },
    { id: "third", title: "Afternoon recovery run after strength training", sport: "running", localDate: "2026-01-16" },
    { id: "badminton", title: "Badminton", sport: "racket", localDate: "2026-01-17" },
  ].map((entry) => ({ ...entry, startedAt: `${entry.localDate}T06:00:00Z`, timeZone: "UTC", activeSeconds: 3600, distanceMeters: 10000 }));
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", timeZone: "UTC" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", message: "Not configured." } });
    else if (path === "/api/calendar") await route.fulfill({ json: { year: 2026, today: "2026-01-10", activities: entries } });
    else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/calendar?year=2026&month=1");
  await expect(page.locator(".calendar-activity")).toHaveCount(4);
  for (const width of [1512, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 982 });
    const overflow = await page.locator(".calendar-activity").evaluateAll((links) => links.flatMap((link) => {
      const cell = link.closest("td")!.getBoundingClientRect();
      const bounds = link.getBoundingClientRect();
      const problems: string[] = [];
      for (const element of [link, ...link.children]) {
        const rect = element.getBoundingClientRect();
        if (rect.left < cell.left || rect.right > cell.right || rect.top < cell.top || rect.bottom > cell.bottom || element.scrollWidth > element.clientWidth + 1) problems.push(element.textContent ?? "");
      }
      const next = link.nextElementSibling?.getBoundingClientRect();
      if (next && bounds.bottom > next.top) problems.push("Stacked activities overlap");
      return problems;
    }));
    expect(overflow, `Activity content must fit within its day at ${width}px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.screenshot({ path: "test-results/calendar-long-names-desktop.png", fullPage: true, animations: "disabled" });
});

test("calendar navigation, local dates, multiple activities, units, empty states, and responsive layout", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", email: "test@example.com", timeZone: "Asia/Jakarta" } } });
    else if (url.pathname === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", model: null, message: "Not configured." } });
    else if (url.pathname === "/api/calendar") {
      const year = Number(url.searchParams.get("year") ?? 2026);
      await route.fulfill({ json: { year, today: "2026-01-10", activities: year !== 2026 ? [] : [
        { id: "new-year", title: "New Year Run", sport: "running", localDate: "2026-01-01", startedAt: "2025-12-31T18:30:00Z", timeZone: "Asia/Jakarta", activeSeconds: 3600, distanceMeters: 10000 },
        { id: "strength", title: "Evening Strength", sport: "training", localDate: "2026-01-01", startedAt: "2026-01-01T12:30:00Z", timeZone: "Asia/Jakarta", activeSeconds: 1800, distanceMeters: 0 },
        { id: "ride", title: "Weekend Ride", sport: "cycling", localDate: "2026-01-10", startedAt: "2026-01-10T01:30:00Z", timeZone: "Asia/Jakarta", activeSeconds: 7200, distanceMeters: 40000 },
      ] } });
    } else if (url.pathname === "/api/activities/new-year") await route.fulfill({ json: { id: "new-year", title: "New Year Run", sport: "running", localDate: "2026-01-01", startedAt: "2025-12-31T18:30:00Z", timeZone: "Asia/Jakarta", activeSeconds: 3600, distanceMeters: 10000, elapsedSeconds: 3700, elevationMeters: 0, avgHeartRate: null, avgPower: null, device: null, legs: [], legCount: 0, sourceCount: 1, provenance: {} } });
    else throw new Error(`Unexpected request: ${url.pathname}`);
  });
  await page.goto("/calendar?year=2026");
  const navigation = page.getByRole("complementary", { name: "Main navigation" });
  await expect(navigation.getByRole("link", { name: "Calendar", exact: true })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Close AI chat", exact: true }).last().click();
  await expect(page.getByRole("region", { name: "2026 months" }).getByRole("link")).toHaveCount(12);
  await expect(page.locator(".calendar-stats")).toContainText("50.0");
  await page.getByRole("button", { name: "mi", exact: true }).click();
  await expect(page.locator(".calendar-stats")).toContainText("31.1");
  await page.screenshot({ path: "test-results/calendar-year-desktop.png", fullPage: true });
  await page.getByRole("link", { name: "View January 2026, 3 activities" }).click();
  await expect(page).toHaveURL(/year=2026&month=1/);
  const run = page.getByRole("link", { name: "New Year Run, Running" });
  const day = run.locator("..");
  await expect(day.locator("time")).toHaveAttribute("datetime", "2026-01-01");
  await expect(day.getByRole("link")).toHaveCount(2);
  await expect(page.locator('[aria-current="date"]')).toHaveAttribute("datetime", "2026-01-10");
  await page.screenshot({ path: "test-results/calendar-month-desktop.png", fullPage: true });
  await run.click();
  await expect(page).toHaveURL(/\/activities\/new-year/);
  await expect(page.getByRole("heading", { name: "New Year Run", exact: true })).toBeVisible();
  await page.goBack();
  await expect(run).toBeVisible();
  await page.getByRole("link", { name: "Previous month", exact: true }).click();
  await expect(page.getByRole("heading", { name: "December 2025", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No activities in December" })).toBeVisible();
  await page.getByRole("link", { name: "Next month", exact: true }).click();
  await expect(run).toBeVisible();
  await page.getByRole("link", { name: "Next month", exact: true }).click();
  await expect(page.getByRole("heading", { name: "February 2026", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "February 2026", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "This month", exact: true }).click();
  await expect(run).toBeVisible();
  for (const width of [320, 390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(navigation).toHaveCSS("transform", "matrix(1, 0, 0, 1, -250, 0)");
  const grid = page.getByRole("region", { name: "Monthly activity calendar, scroll horizontally on small screens" });
  await grid.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => grid.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await grid.evaluate((element) => { element.scrollLeft = 300; });
  await page.screenshot({ path: "test-results/calendar-month-mobile.png", fullPage: true, animations: "disabled" });
  await page.getByRole("link", { name: "Back to 2026 year overview" }).click();
  await expect(page.getByRole("region", { name: "2026 months" }).getByRole("link")).toHaveCount(12);
  await page.screenshot({ path: "test-results/calendar-year-mobile.png", fullPage: true, animations: "disabled" });
});

test("calendar failures stay honest, retry, and fetch fresh data", async ({ page }) => {
  let fail = true;
  let title = "First title";
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", message: "Not configured." } });
    else if (path === "/api/calendar") {
      if (fail) await route.fulfill({ status: 503, json: { error: { code: "unavailable", message: "Unavailable" } } });
      else await route.fulfill({ json: { year: 2026, today: "2026-01-10", activities: [{ id: "run", title, sport: "running", localDate: "2026-01-01", startedAt: "2026-01-01T06:00:00Z", timeZone: "UTC", activeSeconds: null, distanceMeters: null }] } });
    } else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/calendar?year=2026&month=1");
  await expect(page.getByRole("alert")).toContainText("Unable to load your calendar");
  await expect(page.getByRole("table")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByRole("link", { name: "First title, Running" })).toBeVisible();
  await expect(page.locator(".calendar-stats dd").first()).toHaveText("—");
  title = "Renamed run";
  await page.reload();
  await expect(page.getByRole("link", { name: "Renamed run, Running" })).toBeVisible();
});
