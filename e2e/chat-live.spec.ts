import { expect, test } from "@playwright/test";
import { getDemoActivities } from "../app/lib/activities";
import { buildOverviewData } from "../app/lib/dashboard";

test.skip(Boolean(process.env.TRAINMESH_LIVE_BASE_URL), "Uses mocked API responses on the live-adapter server.");

for (const viewport of [{ width: 1512, height: 982 }, { width: 390, height: 844 }]) {
  test(`chat sends follow-ups, recovers from errors, and preserves history at ${viewport.width}px`, async ({ page, context }) => {
    await page.setViewportSize(viewport);
    await context.addCookies([{ name: "trainmesh_csrf", value: "chat-csrf", url: "http://127.0.0.1:4174" }]);
    const turns: unknown[] = [];
    let failNext = false;
    const activities = getDemoActivities(new Date("2026-11-03T12:00:00Z"));
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { id: "athlete", email: "test@example.com", displayName: "Test athlete", timeZone: "Asia/Jakarta" }, expiresAt: "2099-01-01T00:00:00Z" } });
      else if (path === "/api/dashboard/overview") await route.fulfill({ json: buildOverviewData(activities, "2026-11-03", { period: "month", sport: "all" }) });
      else if (path === "/api/chat/status") await route.fulfill({ json: { configured: true, provider: "gemini", providerLabel: "Gemini", model: "test", message: "Ask about your training." } });
      else if (path === "/api/chat/messages") {
        expect(request.headers()["x-csrf-token"]).toBe("chat-csrf");
        turns.push(request.postDataJSON());
        if (failNext) { failNext = false; await route.fulfill({ status: 429, json: { error: { code: "ai_rate_limited", message: "AI quota reached. Try again later." } } }); }
        else await route.fulfill({ json: { message: { role: "assistant", content: "You completed five sessions recently.\nKeep an easy day between harder sessions.\n<img src=x onerror=alert(1)>" }, provider: "gemini", model: "test" } });
      } else await route.fulfill({ status: 404, json: { error: { code: "not_found", message: "Not found." } } });
    });
    await page.goto("/");
    if (viewport.width < 1280) await page.getByRole("button", { name: "Open AI chat" }).click();
    const chat = page.getByRole(viewport.width < 1280 ? "dialog" : "complementary", { name: "Chat with AI" });
    await chat.getByRole("button", { name: "How has my training changed?" }).click();
    await expect(chat.getByRole("log")).toContainText("You completed five sessions recently.");
    await expect(chat.getByRole("log").locator("img")).toHaveCount(0);
    expect(turns[0]).toEqual({ messages: [{ role: "user", content: "How has my training changed?" }], distanceUnit: "km" });
    const input = chat.getByRole("textbox", { name: "Message AI" });
    await input.fill("What next?");
    failNext = true;
    await input.press("Enter");
    await expect(chat.getByRole("alert")).toHaveText("AI quota reached. Try again later.");
    await expect(input).toHaveValue("What next?");
    await chat.getByRole("button", { name: "Try again" }).click();
    await expect(chat.getByRole("log").getByText("What next?", { exact: true })).toBeVisible();
    await expect(chat.getByRole("button", { name: "New chat" })).toBeEnabled();
    expect(turns[1]).toEqual(turns[2]);
    await chat.getByRole("button", { name: "Close AI chat" }).click();
    await page.getByRole("button", { name: "Open AI chat" }).click();
    await expect(chat.getByRole("log")).toContainText("What next?");
    // Switching between dock and modal must preserve the same conversation.
    await page.setViewportSize({ width: viewport.width < 1280 ? 1512 : 390, height: 982 });
    const resized = page.getByRole(viewport.width < 1280 ? "complementary" : "dialog", { name: "Chat with AI" });
    await expect(resized.getByRole("log")).toContainText("What next?");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/chat-${viewport.width}.png`, fullPage: true });
    await resized.getByRole("button", { name: "New chat" }).click();
    await expect(resized.getByRole("log")).toBeEmpty();
    await expect(resized.getByRole("textbox")).toBeFocused();
  });
}

test("missing key is actionable and does not allow outgoing messages", async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 982 });
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session") await route.fulfill({ json: { athlete: { displayName: "Athlete", email: "test@example.com" } } });
    else if (path === "/api/chat/status") await route.fulfill({ json: { configured: false, provider: "gemini", providerLabel: "Gemini", model: "test", message: "AI chat needs a server API key. Add the Gemini key and restart the API." } });
    else if (path === "/api/dashboard/overview") await route.fulfill({ json: buildOverviewData([], "2026-11-03", { period: "month", sport: "all" }) });
    else throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "Chat with AI" });
  await expect(chat.getByText("Ready for setup")).toBeVisible();
  await expect(chat.getByRole("status")).toContainText("Add the Gemini key");
  await expect(chat.getByRole("textbox")).toBeDisabled();
  await expect(chat.getByRole("button", { name: "Send message" })).toBeDisabled();
});
