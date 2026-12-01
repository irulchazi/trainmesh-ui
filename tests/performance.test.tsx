import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Performance from "../app/routes/performance";
import { ActivityEffortCard } from "../app/components/activity-effort";
import { averageEffort, demoPerformance } from "../app/lib/performance";
import { getDemoActivities } from "../app/lib/activities";
import { dataSource } from "../app/lib/data-source";
import type { PerformanceData } from "../app/lib/types";

vi.mock("../app/lib/data-source", () => ({ isDemoMode: false, dataSource: { updatePerformanceSettings: vi.fn(), updateActivityExertion: vi.fn() } }));
beforeEach(() => vi.resetAllMocks());
afterEach(cleanup);

function report(): PerformanceData {
  return demoPerformance(["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16"].map((localDate, index) => ({ ...getDemoActivities()[0], id: `run-${index}`, localDate, title: "Morning run", activeSeconds: 600, avgHeartRate: 150 })), "2026-11-19", 200);
}

function mount(data = report()) {
  const router = createMemoryRouter([{ path: "/performance", loader: () => data, Component: () => <Performance loaderData={useLoaderData<PerformanceData>()} /> }], { initialEntries: ["/performance"] });
  render(<RouterProvider router={router} />);
  return router;
}

describe("relative effort", () => {
  it("keeps unknown effort unavailable, lets RPE override HR and compares duration with intensity", () => {
    expect(averageEffort({ activeSeconds: 600, avgHeartRate: 190 }, 200, null).score).toBe(50);
    expect(averageEffort({ activeSeconds: 3000, avgHeartRate: 100 }, 200, null).score).toBe(50);
    expect(averageEffort({ activeSeconds: 600, avgHeartRate: 190 }, 200, 2).score).toBe(10);
    expect(averageEffort({ activeSeconds: 600, avgHeartRate: 190 }, null, null).score).toBeNull();
    expect(averageEffort({ activeSeconds: null, avgHeartRate: 190 }, 200, 5).score).toBeNull();
    expect(averageEffort({ activeSeconds: 600, avgHeartRate: null }, 200, null).score).toBeNull();
    expect(averageEffort({ activeSeconds: 600, avgHeartRate: 50 }, 200, null).score).toBe(0);
  });

  it("uses calendar weeks through year boundaries, rest days and previous three weeks", () => {
    const data = report();
    expect(data.weeks).toHaveLength(6);
    expect(data.weeks.at(-1)).toMatchObject({ weekStart: "2026-11-16", score: 30, range: { lower: 23, upper: 45 }, status: "within" });
    expect(data.weeks.at(-1)?.days.map((day) => day.score)).toEqual([30, 0, 0, 0, null, null, null]);
    expect(demoPerformance([], "2026-01-01", null).weeks.at(-1)).toMatchObject({ weekStart: "2025-12-29", score: 0, range: null, status: "building" });
    const missing = demoPerformance([{ ...getDemoActivities()[0], localDate: "2026-11-16", avgHeartRate: null }], "2026-11-19", 200);
    expect(missing.weeks.at(-1)).toMatchObject({ missingCount: 1, status: "incomplete" });
  });

  it("selects past weeks with accessible controls and returns to the current week", async () => {
    const router = mount();
    expect(await screen.findByRole("heading", { name: "Consistent training" })).toBeVisible();
    expect(screen.getByRole("img", { name: /Six-week relative effort/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    await waitFor(() => expect(router.state.location.search).toBe("?week=2026-11-09"));
    expect(await screen.findByText("SELECTED WEEK")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /Back to this week/ }));
    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(screen.getByRole("button", { name: "Next week" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /Morning run/ })).toHaveAttribute("href", "/activities/run-4");
  });

  it("saves HR settings, revalidates scores, and reports failed saves", async () => {
    const data = report();
    vi.mocked(dataSource.updatePerformanceSettings).mockImplementation(async (value) => { data.maxHeartRate = value; return { maxHeartRate: value }; });
    mount(data);
    const field = await screen.findByRole("spinbutton", { name: "Maximum heart rate" });
    fireEvent.change(field, { target: { value: "190" } });
    fireEvent.click(screen.getByRole("button", { name: "Save heart rate" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Heart-rate setting saved");
    expect(dataSource.updatePerformanceSettings).toHaveBeenCalledWith(190);
    vi.mocked(dataSource.updatePerformanceSettings).mockRejectedValue(new Error("Connection lost"));
    fireEvent.click(screen.getByRole("button", { name: "Save heart rate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost");
  });

  it("shows onboarding and an empty state without invented scores or ranges", async () => {
    mount(demoPerformance([], "2026-11-19", null));
    expect(await screen.findByRole("heading", { name: "Building your baseline" })).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Maximum heart rate" })).toHaveValue(null);
    expect(screen.getByRole("link", { name: /Connect Garmin or import/ })).toHaveAttribute("href", "/sources");
  });

  it("saves and clears activity exertion, and retains the choice after a failed save", async () => {
    const router = createMemoryRouter([{ path: "/", element: <ActivityEffortCard activityId="real-run" effort={{ score: 50, source: "heart_rate", perceivedExertion: null }} /> }]);
    render(<RouterProvider router={router} />);
    const field = screen.getByRole("combobox", { name: "How did this activity feel?" });
    fireEvent.change(field, { target: { value: "8" } });
    vi.mocked(dataSource.updateActivityExertion).mockRejectedValueOnce(new Error("Try again"));
    fireEvent.click(screen.getByRole("button", { name: "Save exertion" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
    expect(field).toHaveValue("8");
    vi.mocked(dataSource.updateActivityExertion).mockResolvedValue({ score: 40, source: "perceived_exertion", perceivedExertion: 8 });
    fireEvent.click(screen.getByRole("button", { name: "Save exertion" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Effort updated");
    expect(dataSource.updateActivityExertion).toHaveBeenLastCalledWith("real-run", 8);
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save exertion" }));
    await waitFor(() => expect(dataSource.updateActivityExertion).toHaveBeenLastCalledWith("real-run", null));
  });
});
