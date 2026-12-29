import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard, { clientLoader } from "../app/routes/dashboard";
import { getDemoActivities } from "../app/lib/activities";
import { buildOverviewData } from "../app/lib/dashboard";
import { dataSource } from "../app/lib/data-source";
import type { ActivitySummary, OverviewData } from "../app/lib/types";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function renderDashboard(activities: ActivitySummary[] = getDemoActivities(new Date("2026-10-09T12:00:00Z"))) {
  const loaderData = buildOverviewData(activities, "2026-10-09");
  vi.spyOn(dataSource, "getOverview").mockImplementation(async (filter) => buildOverviewData(activities, "2026-10-09", filter));
  render(<MemoryRouter><Dashboard loaderData={loaderData} params={{}} matches={[
    { id: "root", params: {}, pathname: "/", data: undefined, loaderData: undefined, handle: undefined },
    { id: "routes/dashboard", params: {}, pathname: "/", data: loaderData, loaderData, handle: undefined },
  ]} /></MemoryRouter>);
}

function metric(label: string) {
  return screen.getByText(label, { selector: ".metric-label" }).closest(".metric-card") as HTMLElement;
}

describe("overview date and sport selectors", () => {
  it("opens with one overview request and never paginates activity history", async () => {
    const report = buildOverviewData(getDemoActivities(), "2026-10-09");
    const getOverview = vi.spyOn(dataSource, "getOverview").mockResolvedValue(report);
    const listActivities = vi.spyOn(dataSource, "listActivities");
    const getSession = vi.spyOn(dataSource, "getSession");
    const request = new Request("http://localhost/");
    expect(await clientLoader({ request } as Parameters<typeof clientLoader>[0])).toBe(report);
    expect(getOverview).toHaveBeenCalledExactlyOnceWith(undefined, request.signal);
    expect(listActivities).not.toHaveBeenCalled();
    expect(getSession).not.toHaveBeenCalled();
  });

  it("keeps visible totals while loading and ignores superseded filter responses", async () => {
    const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
    renderDashboard(activities);
    const pending: { resolve: (data: OverviewData) => void; signal?: AbortSignal }[] = [];
    vi.mocked(dataSource.getOverview).mockImplementation((_filter, signal) => new Promise((resolve) => pending.push({ resolve, signal })));
    const sport = screen.getByRole("combobox", { name: "Overview sport" });
    fireEvent.change(sport, { target: { value: "cycling" } });
    expect(screen.getByRole("status")).toHaveTextContent("Updating overview…");
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^5$/);
    fireEvent.change(sport, { target: { value: "running" } });
    expect(pending[0].signal?.aborted).toBe(true);
    await act(async () => pending[1].resolve(buildOverviewData(activities, "2026-10-09", { period: "month", sport: "running" })));
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^3$/);
    await act(async () => pending[0].resolve(buildOverviewData(activities, "2026-10-09", { period: "month", sport: "cycling" })));
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^3$/);
    expect(screen.queryByText("Updating overview…")).not.toBeInTheDocument();
  });

  it("preserves the previous view after a failed update and retries the requested filter", async () => {
    const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
    renderDashboard(activities);
    vi.mocked(dataSource.getOverview).mockRejectedValueOnce(new Error("Connection interrupted."));
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview sport" }), { target: { value: "cycling" } }); });
    expect(screen.getByRole("alert")).toHaveTextContent("Connection interrupted.");
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^5$/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try again" })); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^2$/);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("defaults to all sports and filters totals, comparisons, the chart, and recent activities together", async () => {
    renderDashboard();
    const sport = screen.getByRole("combobox", { name: "Overview sport" });
    expect(sport).toHaveValue("all");
    expect(within(sport).getAllByRole("option").map((option) => option.textContent)).toEqual(["All sports", "Cycling", "Running"]);

    await act(async () => { fireEvent.change(sport, { target: { value: "cycling" } }); });
    expect(metric("Distance").querySelector("strong")).toHaveTextContent("90.9 km");
    expect(within(metric("Distance")).getByText("-56% vs last month")).toBeInTheDocument();
    expect(metric("Active time").querySelector("strong")).toHaveTextContent("3h 20m");
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^2$/);
    expect(metric("Ascent").querySelector("strong")).toHaveTextContent("808 m");
    const chart = screen.getByRole("img", { name: /Daily distance/ });
    expect(Array.from(chart.querySelectorAll(".weekly-bar-value"), (value) => value.textContent)).toEqual(["33 km", "58 km"]);
    expect(screen.getByRole("link", { name: /Coastal endurance ride/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /After-work spin/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Morning tempo run/ })).not.toBeInTheDocument();

    await act(async () => { fireEvent.change(sport, { target: { value: "running" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^3$/);
    expect(metric("Distance").querySelector("strong")).toHaveTextContent("40.2 km");
    expect(screen.queryByRole("link", { name: /Coastal endurance ride/ })).not.toBeInTheDocument();

    await act(async () => { fireEvent.change(sport, { target: { value: "all" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^5$/);
    expect(chart.querySelectorAll(".weekly-bar-value")).toHaveLength(5);
    expect(screen.getByRole("link", { name: /Coastal endurance ride/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Morning tempo run/ })).toBeInTheDocument();
  });

  it("keeps the selected sport applied across week, year, and custom date ranges", async () => {
    renderDashboard();
    const sport = screen.getByRole("combobox", { name: "Overview sport" });
    const period = screen.getByRole("combobox", { name: "Overview date range" });
    await act(async () => { fireEvent.change(sport, { target: { value: "cycling" } }); });
    await act(async () => { fireEvent.change(period, { target: { value: "week" } }); });
    expect(sport).toHaveValue("cycling");
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^1$/);
    expect(metric("Distance").querySelector("strong")).toHaveTextContent("58.3 km");
    await act(async () => { fireEvent.change(period, { target: { value: "year" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^5$/);
    await act(async () => { fireEvent.change(period, { target: { value: "custom" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-10-08" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-09" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(sport).toHaveValue("cycling");
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^0$/);
    expect(screen.getByRole("heading", { name: "No activities in this range" })).toBeInTheDocument();
    expect(screen.getByText("Choose another date range or sport to see your training sessions.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Distance in selected range/ }).querySelectorAll(".weekly-bar-value")).toHaveLength(0);
    await act(async () => { fireEvent.change(sport, { target: { value: "all" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^1$/);
    expect(screen.getByRole("link", { name: /Morning tempo run/ })).toBeInTheDocument();
  });

  it("compares recorded ascent even when activities lack elevation data", async () => {
    const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
    const previousYearActivity = {
      ...activities[0], id: "last-year", localDate: "2025-10-09",
      startedAt: "2025-10-09T06:00:00Z", elevationMeters: null,
    };
    renderDashboard([...activities.map((activity) => activity.id === "ride-02"
      ? { ...activity, elevationMeters: null }
      : activity), previousYearActivity]);
    const period = screen.getByRole("combobox", { name: "Overview date range" });
    const ascent = metric("Ascent");
    expect(ascent.querySelector("strong")).toHaveTextContent(/^901 m$/);
    expect(within(ascent).getByText("-71% vs last month")).toBeInTheDocument();

    await act(async () => { fireEvent.change(period, { target: { value: "week" } }); });
    expect(ascent.querySelector("strong")).toHaveTextContent(/^756 m$/);
    expect(within(ascent).getByText("+353% vs last week")).toBeInTheDocument();

    await act(async () => { fireEvent.change(period, { target: { value: "year" } }); });
    expect(ascent.querySelector("strong")).toHaveTextContent(`${(4037).toLocaleString()} m`);
    expect(within(ascent).getByText("+100% vs last year")).toBeInTheDocument();

    await act(async () => { fireEvent.change(period, { target: { value: "custom" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-10-01" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-05" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(ascent.querySelector("strong")).toHaveTextContent(/^199 m$/);
    expect(within(ascent).getByText("+54% vs previous period")).toBeInTheDocument();

    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-01" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(ascent.querySelector("strong")).toHaveTextContent(/^—$/);
    expect(within(ascent).getByText("No ascent data")).toBeInTheDocument();

    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2020-01-01" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2020-01-01" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(ascent.querySelector("strong")).toHaveTextContent(/^0 m$/);
    expect(within(ascent).getByText("0% vs previous period")).toBeInTheDocument();
  });

  it("includes sports from older history, with readable labels and no duplicate options", async () => {
    const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
    renderDashboard([...activities, { ...activities[0], id: "older-sport", sport: "open_water_swimming", title: "Open water swim", localDate: "2026-09-01", startedAt: "2026-09-01T06:00:00Z" }]);
    const sport = screen.getByRole("combobox", { name: "Overview sport" });
    expect(within(sport).getAllByRole("option").map((option) => option.textContent)).toEqual(["All sports", "Cycling", "Open Water Swimming", "Running"]);
    await act(async () => { fireEvent.change(sport, { target: { value: "open_water_swimming" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^0$/);
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview date range" }), { target: { value: "year" } }); });
    expect(metric("Sessions").querySelector("strong")).toHaveTextContent(/^1$/);
    expect(screen.getByRole("link", { name: /Open water swim/ })).toBeInTheDocument();
  });

  it("keeps this week available alongside the existing options", async () => {
    renderDashboard();
    const dropdown = screen.getByRole("combobox", { name: "Overview date range" });
    expect(within(dropdown).getAllByRole("option").map((option) => option.textContent)).toEqual(["This week", "This month", "This year", "Custom date range"]);
    expect(dropdown).toHaveValue("month");
    await act(async () => { fireEvent.change(dropdown, { target: { value: "week" } }); });
    expect(screen.getByRole("heading", { name: "This week" })).toBeInTheDocument();
    expect(within(metric("Sessions")).getByText("3")).toBeInTheDocument();
    expect(screen.getByText("Your activity, compared with last week.")).toBeInTheDocument();
    const chart = screen.getByRole("img", { name: /Daily distance, Oct 5, 2026 – Oct 11, 2026/ });
    expect(Array.from(chart.querySelectorAll(".weekly-bar-label"), (label) => label.textContent)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(chart.querySelector(".weekly-bar--current")?.parentElement).toHaveTextContent("Fri");
    await act(async () => { fireEvent.change(dropdown, { target: { value: "month" } }); });
    expect(within(metric("Sessions")).getByText("5")).toBeInTheDocument();
  });

  it("defaults to this month and updates totals, comparison text, and chart for this year", async () => {
    renderDashboard();
    expect(screen.getByRole("combobox", { name: "Overview date range" })).toHaveValue("month");
    expect(screen.getByRole("heading", { name: "This month" })).toBeInTheDocument();
    expect(within(metric("Sessions")).getByText("5")).toBeInTheDocument();
    const chart = screen.getByRole("img", { name: /Daily distance, Oct 1, 2026 – Oct 31, 2026/ });
    expect(chart.querySelectorAll(".weekly-bar-group")).toHaveLength(31);
    expect(chart.querySelector(".weekly-bar-label")).toHaveTextContent(/^1$/);
    expect(chart.querySelector(".weekly-bar-group:last-child .weekly-bar-label")).toHaveTextContent(/^31$/);
    expect(chart.querySelector(".weekly-bar--current")?.parentElement?.querySelector(".weekly-bar-label")).toHaveTextContent(/^9$/);
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview date range" }), { target: { value: "year" } }); });
    expect(screen.getByRole("heading", { name: "This year" })).toBeInTheDocument();
    expect(within(metric("Sessions")).getByText("16")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Monthly distance/ })).toBeInTheDocument();
    expect(screen.queryByText(/last week/)).not.toBeInTheDocument();
  });

  it("applies inclusive manual dates and shows a useful empty state", async () => {
    renderDashboard();
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview date range" }), { target: { value: "custom" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-10-07" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-09" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(within(metric("Sessions")).getByText("2")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Custom date range" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Morning tempo run/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Coastal endurance ride/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Easy aerobic miles/ })).not.toBeInTheDocument();
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2020-01-01" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2020-01-02" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(within(metric("Sessions")).getByText("0")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No activities in this range" })).toBeInTheDocument();
  });

  it("keeps the applied totals until a valid range is submitted", async () => {
    renderDashboard();
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview date range" }), { target: { value: "custom" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-10-10" } }); });
    await act(async () => { fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-09" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("End date must be on or after start date.");
    expect(within(metric("Sessions")).getByText("5")).toBeInTheDocument();
    await act(async () => { fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "" } }); });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Apply range" })); });
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a start and end date.");
    await act(async () => { fireEvent.change(screen.getByRole("combobox", { name: "Overview date range" }), { target: { value: "year" } }); });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Start date")).not.toBeInTheDocument();
    expect(within(metric("Sessions")).getByText("16")).toBeInTheDocument();
  });
});
