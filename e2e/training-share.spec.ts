import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo-only browser checks.");
test.use({ timezoneId: "Asia/Jakarta" });

async function applyCustomRange(page: Page) {
  await page.clock.setFixedTime(new Date("2026-10-09T12:00:00Z"));
  await page.goto("/");
  await page.getByRole("combobox", { name: "Overview date range" }).selectOption("custom");
  await page.getByRole("combobox", { name: "Overview sport" }).selectOption("cycling");
  await page.getByLabel("Start date").fill("2026-10-07");
  await page.getByLabel("End date").fill("2026-10-09");
  await expect(page.getByRole("button", { name: "Share", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Apply range" }).click();
}

test("shares the applied metrics and downloads the selected Feed or Story art on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
  await applyCustomRange(page);
  const share = page.getByRole("button", { name: "Share", exact: true });
  await share.click();

  const dialog = page.getByRole("dialog", { name: "Share training recap" });
  const preview = dialog.getByRole("img", { name: /TrainMesh training recap/ });
  await expect(preview).toHaveAccessibleName(/Oct 7, 2026 – Oct 9, 2026\. Cycling\. Demo data\. Distance 58\.3 km .*Active time .*Sessions 1 .*Ascent /);
  const download = dialog.getByRole("link", { name: "Download PNG" });
  const feed = page.waitForEvent("download");
  await download.click();
  const feedFile = await feed;
  expect(feedFile.suggestedFilename()).toBe("trainmesh-2026-10-07-2026-10-09-midnight-feed.png");
  const feedBytes = await readFile((await feedFile.path())!);
  expect(feedBytes.toString("hex", 0, 8)).toBe("89504e470d0a1a0a");
  expect([feedBytes.readUInt32BE(16), feedBytes.readUInt32BE(20)]).toEqual([1080, 1350]);

  await dialog.getByText("Daylight", { exact: true }).click();
  await expect(download).toHaveAttribute("download", /daylight-feed\.png$/);
  await dialog.getByText("Track", { exact: true }).click();
  await dialog.getByText("Story", { exact: true }).click();
  await expect(download).toHaveAttribute("download", /track-story\.png$/);
  const story = page.waitForEvent("download");
  await download.click();
  const storyBytes = await readFile((await (await story).path())!);
  expect([storyBytes.readUInt32BE(16), storyBytes.readUInt32BE(20)]).toEqual([1080, 1920]);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(share).toBeFocused();
  await page.getByLabel("Start date").fill("2026-10-06");
  await expect(share).toBeDisabled();
});

test("passes the rendered PNG to native file sharing when supported", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: ({ files }: ShareData) => files?.[0]?.type === "image/png" });
    Object.defineProperty(navigator, "share", { value: async ({ files }: ShareData) => {
      document.documentElement.dataset.sharedFile = files?.[0]?.name;
    } });
  });
  await applyCustomRange(page);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await page.getByRole("button", { name: "Share image", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-shared-file", "trainmesh-2026-10-07-2026-10-09-midnight-feed.png");
  await expect(page.getByRole("link", { name: "Download PNG" })).toBeVisible();
});
