import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../app/components/app-shell";

vi.mock("../app/lib/data-source", () => ({
  isDemoMode: false,
  dataSource: {
    getSession: vi.fn().mockResolvedValue({ athlete: { displayName: "Test athlete", email: "athlete@example.com" } }),
    getChatStatus: vi.fn().mockResolvedValue({ configured: false, provider: "gemini", providerLabel: "Gemini", model: "gemini-3.5-flash-lite", message: "Add the Gemini key and restart the API." }),
  },
}));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function renderShell() {
  return render(
    <MemoryRouter>
      <AppShell><Routes><Route path="/" element={<h1>Overview content</h1>} /><Route path="/activities" element={<h1>Activity content</h1>} /><Route path="/performance" element={<h1>Relative Effort page</h1>} /><Route path="/performance/race-prediction" element={<h1>Race Prediction page</h1>} /><Route path="/performance/pace-calculator" element={<h1>Pace Calculator page</h1>} /></Routes></AppShell>
    </MemoryRouter>,
  );
}

describe("workspace sidebars", () => {
  it("expands Performance, opens its separate pages and collapses while a child is active", async () => {
    renderShell();
    await screen.findByText("Test athlete");
    const toggle = screen.getByRole("button", { name: "Performance" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Race Prediction" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("link", { name: "Race Prediction" }));
    expect(await screen.findByRole("heading", { name: "Race Prediction page" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Race Prediction" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Relative Effort" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("link", { name: "Relative Effort" }));
    expect(await screen.findByRole("heading", { name: "Relative Effort page" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Relative Effort" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("link", { name: "Pace Calculator" }));
    expect(await screen.findByRole("heading", { name: "Pace Calculator page" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Pace Calculator" })).toHaveAttribute("aria-current", "page");
  });

  it("remembers the collapsed preference while keeping navigation and sign out accessible", async () => {
    const first = renderShell();
    await screen.findByText("Test athlete");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    expect(localStorage.getItem("trainmesh-sidebar-collapsed")).toBe("true");
    const navigation = screen.getByRole("complementary", { name: "Main navigation" });
    fireEvent.click(within(navigation).getByRole("link", { name: "Activities" }));
    expect(screen.getByRole("heading", { name: "Activity content" })).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    first.unmount();
    renderShell();
    await screen.findByText("Test athlete");
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");
    expect(localStorage.getItem("trainmesh-sidebar-collapsed")).toBe("false");
  });

  it("opens and closes chat while the server awaits an API key", async () => {
    renderShell();
    await screen.findByText("Test athlete");
    const panel = screen.getByRole("complementary", { name: "Chat with AI" });
    expect(await within(panel).findByText("Ready for setup")).toBeInTheDocument();
    expect(within(panel).getByRole("textbox", { name: "Message AI" })).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Send message" })).toBeDisabled();
    fireEvent.click(within(panel).getByRole("button", { name: "Close AI chat" }));
    expect(screen.queryByRole("complementary", { name: "Chat with AI" })).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Open AI chat" });
    expect(toggle).toHaveFocus();
    fireEvent.click(toggle);
    expect(screen.getByRole("complementary", { name: "Chat with AI" })).toBeInTheDocument();
  });
});
