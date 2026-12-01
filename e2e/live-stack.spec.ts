import { expect, test } from "@playwright/test";

test.skip(!process.env.TRAINMESH_LIVE_BASE_URL, "Requires the Docker Compose stack.");

test("login, import, duplicate review, export, and deletion", async ({ page }) => {
  const email = process.env.TRAINMESH_LIVE_EMAIL;
  const password = process.env.TRAINMESH_LIVE_PASSWORD;
  const firstFit = process.env.TRAINMESH_LIVE_FIT;
  const secondFit = process.env.TRAINMESH_LIVE_SIMILAR_FIT;
  if (!email || !password || !firstFit || !secondFit) {
    throw new Error("Set the TRAINMESH_LIVE_EMAIL, PASSWORD, FIT, and SIMILAR_FIT variables.");
  }

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Live FIT data")).toBeVisible();

  await page.getByRole("link", { name: "Sources & imports" }).click();
  await page.locator('input[type="file"]').setInputFiles(firstFit);
  await page.getByRole("button", { name: "Import FIT file" }).click();
  await expect(page.getByText("Imported")).toBeVisible({ timeout: 30_000 });

  await page.locator('input[type="file"]').setInputFiles(secondFit);
  await page.getByRole("button", { name: "Import FIT file" }).click();
  await expect(page.getByRole("button", { name: "Link sources" })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Link sources" }).click();
  await expect(page.getByText("Activity sources linked.")).toBeVisible();

  await page.getByRole("link", { name: "Activities", exact: true }).click();
  await page.getByRole("link", { name: /Multisport/ }).click();
  await expect(page.getByRole("heading", { name: "Morning Multisport" })).toBeVisible();
  await expect(page.getByText("3 legs")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export JSON" }).click();
  await download;

  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your training, in focus." })).toBeVisible();
  await expect(page.getByText("Imported activities")).toBeVisible();

  await page.getByRole("link", { name: "Activities", exact: true }).click();
  await page.getByRole("link", { name: /Morning Multisport/ }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/activities$/);
  await expect(page.getByRole("heading", { name: "No activities match" })).toBeVisible();
});
