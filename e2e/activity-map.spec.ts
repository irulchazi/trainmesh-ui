import { expect, test } from "@playwright/test";
import { getDemoActivities } from "../app/lib/activities";
import { stubMapTiles } from "./map-tiles";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses demo and mocked live activity data.");

test("map placement, playback, resizing and navigation work", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await stubMapTiles(page);
  await page.goto("/activities/run-01");
  const map = page.getByRole("region", { name: "Activity map", exact: true });
  await expect(map.getByRole("button", { name: "Play route", exact: true })).toBeEnabled();
  const mapBox = await map.boundingBox();
  const sessionBox = await page.getByRole("region", { name: "Activity sessions" }).boundingBox();
  expect(mapBox!.y + mapBox!.height).toBeLessThan(sessionBox!.y);
  await expect(page.getByRole("region", { name: "Activity route map", exact: true })).toHaveCSS("height", "400px");
  await expect(map.getByText("OpenStreetMap", { exact: true })).toBeVisible();
  await expect(map.getByText(/Illustrative sample route/)).toBeVisible();
  const speedColors = map.getByRole("switch", { name: "Speed colors" });
  const routeCanvas = await map.locator(".leaflet-overlay-pane canvas").elementHandle();
  const themeBluePixels = () => routeCanvas!.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] === 24 && pixels[index + 1] === 58 && pixels[index + 2] === 116 && pixels[index + 3] > 240) count++;
    }
    return count;
  });
  await expect(speedColors).not.toBeChecked();
  await expect.poll(themeBluePixels).toBeGreaterThan(20);
  await map.screenshot({ path: "test-results/activity-map-blue-route.png" });
  await speedColors.focus();
  await page.keyboard.press("Space");
  await expect(speedColors).toBeChecked();
  await expect.poll(themeBluePixels).toBe(0);
  expect(await routeCanvas!.evaluate((canvas) => canvas.isConnected)).toBe(true);
  await page.clock.install();
  await map.getByRole("button", { name: "8× playback speed", exact: true }).click();
  await expect(map.getByRole("button", { name: "8× playback speed", exact: true })).toHaveAttribute("aria-pressed", "true");
  const play = map.getByRole("button", { name: "Play route", exact: true });
  await play.focus();
  await page.keyboard.press("Space");
  await expect(map.getByRole("button", { name: "Pause route", exact: true })).toBeVisible();
  await page.clock.runFor(1000);
  await map.getByRole("button", { name: "Pause route", exact: true }).click();
  await expect(play).toBeVisible();
  await play.click();
  await page.clock.runFor(12_000);
  await expect(play).toBeVisible();
  await play.click();
  await expect(map.getByRole("button", { name: "Pause route", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("region", { name: "Activity route map", exact: true })).toHaveCSS("height", "320px");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/activity-map-mobile.png", fullPage: true });
  await page.getByRole("link", { name: "All activities", exact: true }).click();
  await page.getByRole("link", { name: /Coastal endurance ride/ }).click();
  await expect(page.getByRole("button", { name: "Play route", exact: true })).toBeEnabled();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/activity-map-desktop.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("missing GPS, one location, separate sessions and tile failures stay local", async ({ page }) => {
  const activity = getDemoActivities()[0];
  activity.legs[0].routeSegments = [];
  await page.route("**/api/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/api/auth/session") {
      await route.fulfill({ json: { athlete: { id: "athlete", email: "test@example.com", displayName: "Test", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" } });
    } else await route.fulfill({ json: activity });
  });
  await page.route("https://tile.openstreetmap.org/**", (route) => route.abort());
  const url = "http://127.0.0.1:4174/activities/run-01";
  await page.goto(url);
  await expect(page.getByText("No GPS route available for this activity.")).toBeVisible();
  const first = { latitude: -6.2, longitude: 106.8, offsetSeconds: 0, speedMps: null };
  activity.legs[0].routeSegments = [[first]];
  await page.reload();
  await expect(page.getByRole("button", { name: "Play route", exact: true })).toBeDisabled();
  await expect(page.getByText(/Map background is unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Route start", exact: true })).toBeVisible();
  activity.legs[0].routeSegments = [[first, { ...first, latitude: -6.19, offsetSeconds: 10, speedMps: 3 }]];
  activity.legs.push({ ...activity.legs[0], id: "second-leg", position: 1, sport: "cycling", routeSegments: [[{ ...first, longitude: 106.81 }, { ...first, latitude: -6.18, longitude: 106.82, offsetSeconds: 10, speedMps: 6 }]] });
  activity.legCount = 2;
  await page.reload();
  await expect(page.getByRole("button", { name: "Play route", exact: true })).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Multisport sessions", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Route finish", exact: true })).toBeVisible();
});

test("playback follows recorded timing with smooth independent marker movement", async ({ page }) => {
  const activity = getDemoActivities()[0];
  activity.elapsedSeconds = 100;
  activity.legs[0].routeSegments = [[
    { latitude: -6.2, longitude: 106.8, offsetSeconds: 0, speedMps: 3 },
    { latitude: -6.2, longitude: 106.801, offsetSeconds: 10, speedMps: 3 },
    { latitude: -6.2, longitude: 106.802, offsetSeconds: 100, speedMps: 1 },
  ]];
  await page.route("**/api/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/api/auth/session") {
      await route.fulfill({ json: { athlete: { id: "athlete", email: "test@example.com", displayName: "Test", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" } });
    } else await route.fulfill({ json: activity });
  });
  await stubMapTiles(page);
  await page.goto("http://127.0.0.1:4174/activities/run-01");
  const map = page.getByRole("region", { name: "Activity map", exact: true });
  const play = map.getByRole("button", { name: "Play route", exact: true });
  const playhead = map.locator(".activity-route-playhead");
  await expect(play).toBeEnabled();
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await page.clock.install({ time: new Date("2026-11-10T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-11-10T00:00:01Z"));
  await page.clock.runFor(32);
  const position = () => playhead.evaluate((element) => {
    const transform = new DOMMatrixReadOnly((element as HTMLElement).style.transform);
    return { x: transform.m41, y: transform.m42 };
  });
  const start = await position();
  const finishX = await map.locator(".activity-route-icon").filter({ has: page.locator(".activity-route-pin--finish") }).evaluate((element) => new DOMMatrixReadOnly((element as HTMLElement).style.transform).m41);
  const routeCanvas = map.locator(".leaflet-overlay-pane canvas");
  const routeImage = await routeCanvas.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  await play.click();
  await page.clock.runFor(3000);
  const midpoint = await position();
  // Ten recorded seconds are 10% of replay time but cover half this route's distance.
  expect((midpoint.x - start.x) / (finishX - start.x)).toBeCloseTo(0.5, 2);
  let previous = midpoint.x;
  for (let frame = 0; frame < 3; frame++) {
    await page.clock.runFor(16);
    const current = await position();
    expect(current.x).toBeGreaterThan(previous);
    expect(Number.isInteger(current.x)).toBe(false);
    previous = current.x;
  }
  await map.getByRole("button", { name: "Pause route", exact: true }).click();
  const paused = await position();
  await page.clock.runFor(1000);
  expect(await position()).toEqual(paused);
  await map.getByRole("button", { name: "8× playback speed", exact: true }).click();
  await play.click();
  await page.clock.runFor(4000);
  await expect(play).toBeVisible();
  expect((await position()).x).toBeCloseTo(finishX, 0);
  expect(await routeCanvas.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).toBe(routeImage);
});

test("map styles preserve the route, camera and playback, and survive navigation", async ({ page }) => {
  const errors: string[] = [];
  const styleRequests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (request.url().startsWith("https://tiles.openfreemap.org/styles/")) styleRequests.push(request.url());
  });
  await stubMapTiles(page);
  await page.goto("/activities/run-01");
  const map = page.getByRole("region", { name: "Activity map", exact: true });
  const picker = map.getByRole("combobox", { name: "Map style" });
  await expect(picker).toHaveValue("standard");
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  expect(styleRequests).toEqual([]);
  const routeCanvas = await map.locator(".leaflet-overlay-pane canvas").elementHandle();
  const initialScale = await map.locator(".leaflet-control-scale-line").textContent();
  await map.getByRole("button", { name: "Zoom in", exact: true }).click();
  await expect(map.locator(".leaflet-control-scale-line")).not.toHaveText(initialScale!);
  const scale = await map.locator(".leaflet-control-scale-line").textContent();
  await map.getByRole("button", { name: "8× playback speed", exact: true }).click();
  await map.getByRole("button", { name: "Play route", exact: true }).click();
  for (const style of ["positron", "liberty", "dark"]) {
    await picker.selectOption(style);
    await expect(map.locator(".maplibregl-canvas")).toBeVisible();
    await expect.poll(() => styleRequests.at(-1)).toBe(`https://tiles.openfreemap.org/styles/${style}`);
    await expect(map.locator(".leaflet-tile-container")).toHaveCount(0);
    await expect(map.getByRole("button", { name: "Pause route", exact: true })).toBeVisible();
    await expect(map.getByRole("button", { name: "8× playback speed", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(map.locator(".leaflet-control-scale-line")).toHaveText(scale!);
    expect(await routeCanvas!.evaluate((canvas) => canvas.isConnected)).toBe(true);
    await expect(map.getByRole("button", { name: "Route start", exact: true })).toBeVisible();
    await expect(map.getByRole("button", { name: "Route finish", exact: true })).toBeVisible();
    await expect(map.getByRole("link", { name: "OpenFreeMap", exact: true })).toBeVisible();
  }
  await map.getByRole("button", { name: "Pause route", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(picker).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/activity-map-styles-mobile.png", fullPage: true });
  await page.getByRole("link", { name: "All activities", exact: true }).click();
  await page.getByRole("link", { name: /Coastal endurance ride/ }).click();
  await expect(picker).toHaveValue("dark");
  await expect(map.locator(".maplibregl-canvas")).toBeVisible();
  await page.reload();
  await expect(picker).toHaveValue("dark");
  await expect(map.locator(".maplibregl-canvas")).toBeVisible();
  await picker.focus();
  await expect(picker).toBeFocused();
  await picker.selectOption("standard");
  await expect(picker).toHaveValue("standard");
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(map.locator(".maplibregl-canvas")).toHaveCount(0);
  await expect(map.getByRole("link", { name: "OpenFreeMap", exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("an unavailable OpenFreeMap style keeps route controls and can return to Standard Map", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await stubMapTiles(page);
  await page.route("https://tiles.openfreemap.org/**", (route) => route.abort());
  await page.goto("/activities/run-01");
  const map = page.getByRole("region", { name: "Activity map", exact: true });
  const picker = map.getByRole("combobox", { name: "Map style" });
  await picker.selectOption("positron");
  await expect(map.getByRole("status")).toContainText("Map background is unavailable");
  await map.getByRole("button", { name: "Play route", exact: true }).click();
  await expect(map.getByRole("button", { name: "Pause route", exact: true })).toBeVisible();
  await picker.selectOption("standard");
  await expect(map.getByRole("status")).toHaveCount(0);
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(map.getByRole("button", { name: "Pause route", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("Standard Map stays usable when the browser cannot render vector maps", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type, ...args) {
      if (type === "webgl" || type === "webgl2") return null;
      return original.apply(this, [type, ...args]);
    } as typeof original;
  });
  await stubMapTiles(page);
  await page.goto("/activities/run-01");
  const map = page.getByRole("region", { name: "Activity map", exact: true });
  const picker = map.getByRole("combobox", { name: "Map style" });
  await picker.selectOption("liberty");
  await expect(map.getByRole("status")).toContainText("Map background is unavailable");
  await picker.selectOption("standard");
  await expect(map.locator(".leaflet-tile-loaded").first()).toBeVisible();
  await expect(map.getByRole("button", { name: "Play route", exact: true })).toBeEnabled();
  expect(errors).toEqual([]);
});
