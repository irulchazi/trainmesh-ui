import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RacePrediction, { ErrorBoundary } from "../app/routes/race-prediction";
import { dataSource } from "../app/lib/data-source";
import { getDemoRacePredictions, resetDemoRacePredictions, setDemoRaceSettings } from "../app/lib/demo-race-prediction";
import { parseRaceTime } from "../app/lib/race-prediction";
import { UnitProvider } from "../app/lib/unit-context";
import type { RacePredictionsData } from "../app/lib/types";

vi.mock("../app/lib/data-source", () => ({ isDemoMode: false, dataSource: { getRacePredictions: vi.fn(), updateRacePredictionSettings: vi.fn() } }));
const TODAY = "2026-11-24";

beforeEach(() => { vi.resetAllMocks(); localStorage.clear(); resetDemoRacePredictions(); });
afterEach(cleanup);

function mount(report = getDemoRacePredictions(TODAY)) {
  vi.mocked(dataSource.getRacePredictions).mockImplementation(async () => report);
  vi.mocked(dataSource.updateRacePredictionSettings).mockImplementation(async (settings) => {
    setDemoRaceSettings(settings, TODAY);
    Object.assign(report, getDemoRacePredictions(TODAY));
    return settings;
  });
  const router = createMemoryRouter([
    { path: "/performance/race-prediction", loader: () => dataSource.getRacePredictions(), ErrorBoundary,
      Component: () => <UnitProvider><RacePrediction loaderData={useLoaderData<RacePredictionsData>()} /></UnitProvider> },
  ], { initialEntries: ["/performance/race-prediction"] });
  render(<RouterProvider router={router} />);
  return router;
}

describe("race prediction", () => {
  it("parses clock times and rejects invalid or zero durations", () => {
    expect(parseRaceTime("50:00")).toBe(3000);
    expect(parseRaceTime("1:40:05")).toBe(6005);
    expect(parseRaceTime("90:00")).toBe(5400);
    for (const invalid of ["", "0:00", "25", "1:60:00", "50:60", "-1:00", "NaN", "1:2:3"]) expect(parseRaceTime(invalid)).toBeNull();
  });

  it("shows its own page heading, four predictions and the selected source", async () => {
    mount();
    expect(await screen.findByRole("heading", { name: "A finish line to aim for." })).toBeVisible();
    expect(within(screen.getByRole("region", { name: "Race predictions" })).getAllByRole("article")).toHaveLength(4);
    expect(screen.getByRole("heading", { name: "Race Prediction", level: 1 })).toBeVisible();
    expect(screen.queryByRole("navigation", { name: "Performance features" })).not.toBeInTheDocument();
    const source = screen.getByRole("generic", { name: "Prediction reference" });
    expect(within(source).getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^\/activities\//));
    expect(screen.getByRole("button", { name: "Use automatic" })).toBeDisabled();
  });

  it("saves a manual result and mileage, compares the marathon baseline and clears both", async () => {
    mount();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Use a known race result" }));
    fireEvent.change(screen.getByLabelText("Finish time"), { target: { value: "50:00" } });
    fireEvent.change(screen.getByLabelText("Race date"), { target: { value: "2026-11-20" } });
    fireEvent.change(screen.getByLabelText("Typical weekly distance (km/week)"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Save prediction inputs" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Prediction inputs saved");
    expect(dataSource.updateRacePredictionSettings).toHaveBeenCalledWith({ reference: { distanceMeters: 10000, elapsedSeconds: 3000, raceDate: "2026-11-20" }, weeklyDistanceMeters: 40000 });
    const marathon = screen.getByRole("article", { name: "Marathon prediction" });
    expect(marathon).toHaveTextContent("4:09:04");
    expect(marathon).toHaveTextContent("3:53:21");
    fireEvent.click(screen.getByRole("button", { name: "Use automatic" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Automatic selection restored"));
    expect(dataSource.updateRacePredictionSettings).toHaveBeenLastCalledWith({ reference: null, weeklyDistanceMeters: null });
    expect(screen.getByRole("checkbox", { name: "Use a known race result" })).not.toBeChecked();
  });

  it("validates time locally and retains the form after an API save failure", async () => {
    mount();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Use a known race result" }));
    const input = screen.getByLabelText("Finish time");
    fireEvent.change(input, { target: { value: "50:99" } });
    fireEvent.click(screen.getByRole("button", { name: "Save prediction inputs" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a positive time");
    expect(dataSource.updateRacePredictionSettings).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "50:00" } });
    vi.mocked(dataSource.updateRacePredictionSettings).mockRejectedValueOnce(new Error("Connection lost"));
    fireEvent.click(screen.getByRole("button", { name: "Save prediction inputs" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost");
    expect(input).toHaveValue("50:00");
  });

  it("shows unavailable estimates without sample fallbacks and retries load failures", async () => {
    const report = getDemoRacePredictions(TODAY);
    report.reference = null;
    report.unavailableReason = "No qualifying recorded effort in the last 90 days.";
    report.predictions = report.predictions.map((item) => ({ ...item, method: null, predictedSeconds: null, baselineSeconds: null }));
    const router = mount(report);
    expect(await screen.findByRole("heading", { name: "Start with a recent effort" })).toBeVisible();
    expect(screen.getAllByText("Awaiting a reference")).toHaveLength(4);
    vi.mocked(dataSource.getRacePredictions).mockRejectedValueOnce(new Error("Unavailable"));
    await router.revalidate();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load your race predictions");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Start with a recent effort" })).toBeVisible();
  });

  it("converts mile inputs to canonical meters, shows mile pace and flags old references", async () => {
    localStorage.setItem("trainmesh-distance-unit", "mi");
    setDemoRaceSettings({ reference: { distanceMeters: 10000, elapsedSeconds: 3000, raceDate: "2020-01-01" }, weeklyDistanceMeters: null }, TODAY);
    mount();
    expect(await screen.findByText(/This saved reference is outside the last 90 days/)).toBeVisible();
    expect(screen.getByRole("article", { name: "10K prediction" })).toHaveTextContent("8:03 /mi");
    fireEvent.change(screen.getByLabelText("Typical weekly distance (mi/week)"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Save prediction inputs" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Prediction inputs saved");
    expect(dataSource.updateRacePredictionSettings).toHaveBeenCalledWith(expect.objectContaining({ weeklyDistanceMeters: 64373.76 }));
  });

  it("persists demo settings, rejects corrupt values and resets with demo state", () => {
    const settings = { reference: { distanceMeters: 10000 as const, elapsedSeconds: 3000, raceDate: TODAY }, weeklyDistanceMeters: 40000 };
    setDemoRaceSettings(settings, TODAY);
    expect(getDemoRacePredictions(TODAY).settings).toEqual(settings);
    expect(localStorage.getItem("trainmesh-demo-race-prediction-v1")).toContain("3000");
    expect(() => setDemoRaceSettings({ reference: null, weeklyDistanceMeters: -1 }, TODAY)).toThrow();
    resetDemoRacePredictions();
    localStorage.setItem("trainmesh-demo-race-prediction-v1", '{"reference": {"raceDate":"bad"},"weeklyDistanceMeters":"bad"}');
    expect(getDemoRacePredictions(TODAY).settings).toEqual({ reference: null, weeklyDistanceMeters: null });
  });
});
