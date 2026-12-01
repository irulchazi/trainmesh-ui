import { expect, test } from "@playwright/test";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Demo workspace checks.");

test("desktop sidebars resize the workspace and preserve collapsed navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.goto("/");
  const sidebar = page.getByRole("complementary", { name: "Main navigation" });
  const chat = page.getByRole("complementary", { name: "Chat with AI" });
  await expect(chat).toBeVisible();
  await expect(chat.getByRole("textbox", { name: "Message AI" })).toBeDisabled();
  await expect(chat.getByRole("button", { name: "Send message" })).toBeDisabled();
  await page.screenshot({ path: "test-results/sidebars-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "80px");
  await expect(sidebar.getByText("Overview", { exact: true })).toBeHidden();
  await sidebar.getByRole("link", { name: "Activities" }).click();
  await expect(page.getByRole("heading", { name: "Every effort, accounted for." })).toBeVisible();
  await page.reload();
  await expect(sidebar).toHaveCSS("width", "80px");
  await expect(sidebar.getByRole("link", { name: "Activities" })).toHaveAttribute("aria-current", "page");
  await sidebar.getByRole("link", { name: "Overview", exact: true }).click();
  await page.screenshot({ path: "test-results/sidebars-collapsed.png", fullPage: true });
  await chat.getByRole("button", { name: "Close AI chat" }).click();
  await expect(chat).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open AI chat" })).toBeFocused();
  await page.getByRole("button", { name: "Open AI chat" }).click();
  await expect(chat).toBeVisible();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await expect(sidebar).toHaveCSS("width", "244px");
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 982 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test("mobile AI chat is a keyboard accessible drawer and navigation stays expanded", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("trainmesh-sidebar-collapsed", "true"));
  await page.goto("/");
  const trigger = page.getByTitle("Chat with AI", { exact: true });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  const chat = page.getByRole("dialog", { name: "Chat with AI" });
  await expect(chat).toBeVisible();
  await expect(chat.getByRole("button", { name: "Close AI chat" })).toBeFocused();
  await trigger.evaluate((button) => button.focus());
  await expect(chat.getByRole("button", { name: "Close AI chat" })).toBeFocused();
  await page.screenshot({ path: "test-results/sidebars-chat-mobile.png", fullPage: true });
  await page.keyboard.press("Escape");
  await expect(chat).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.getByRole("button", { name: "Open menu" }).click();
  const sidebar = page.getByRole("complementary", { name: "Main navigation" });
  await expect(sidebar.getByText("Activities", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeHidden();
  await sidebar.getByRole("link", { name: "Sources & imports" }).click();
  await expect(page.getByRole("heading", { name: "Your activities, connected." })).toBeVisible();
  await trigger.click();
  await chat.getByRole("button", { name: "Close AI chat" }).click();
  await expect(trigger).toBeFocused();
  for (const width of [320, 768, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
