import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ActivityCharts, chartMetrics, chartTime } from "../app/components/activity-charts";
import { getDemoActivities } from "../app/lib/activities";
import type { StreamPoint } from "../app/lib/types";

afterEach(cleanup);
const point = (offsetSeconds: number, values: Partial<StreamPoint> = {}): StreamPoint => ({ offsetSeconds, heartRate: 140, power: null, speedMps: 2, altitudeMeters: 25, cadenceRpm: 77.5, strideLengthMeters: 0.77, timerRunning: true, ...values });
const leg = () => ({ ...getDemoActivities()[0].legs[0], stream: [point(0), point(10), point(20), point(30)] });

describe("activity sensor charts", () => {
  it("shows available metrics, converts running cadence, and inspects readings together", () => {
    render(<ActivityCharts leg={leg()} />);
    for (const label of ["Elevation", "Pace", "Heart rate", "Stride length", "Run cadence"]) expect(screen.getByRole("heading", { name: new RegExp(label) })).toBeVisible();
    expect(screen.queryByRole("heading", { name: /Power/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("slider", { name: /Inspect readings/ }), { target: { value: "1" } });
    expect(within(screen.getByRole("region", { name: "Run cadence spm" })).getByText("155 spm")).toBeVisible();
    expect(within(screen.getByRole("region", { name: "Pace /km" })).getByText("8:20 /km")).toBeVisible();
    expect(screen.getByText("0:10")).toBeVisible();
  });

  it("uses miles for pace and cycling speed without doubling cycling cadence", () => {
    const running = chartMetrics(leg(), "mi");
    expect(running.find((metric) => metric.key === "pace")!.value(point(0))).toBeCloseTo(804.672);
    const cycling = chartMetrics({ ...leg(), sport: "cycling" }, "mi");
    expect(cycling.find((metric) => metric.key === "speed")!.value(point(0))).toBeCloseTo(4.47387);
    expect(cycling.find((metric) => metric.key === "cadence")!.value(point(0))).toBe(77.5);
    expect(cycling.some((metric) => metric.key === "stride")).toBe(false);
    expect(chartTime(3599.6)).toBe("1:00:00");
  });

  it("does not bridge absent readings or pauses, and preserves isolated samples", () => {
    render(<ActivityCharts leg={{ ...leg(), stream: [point(0), point(10, { altitudeMeters: null }), point(20, { timerRunning: false }), point(30)] }} />);
    const elevation = screen.getByRole("region", { name: "Elevation m" });
    expect(elevation.querySelectorAll("polyline")).toHaveLength(0);
    expect(elevation.querySelectorAll("circle")).toHaveLength(2);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });
    expect(within(elevation).getByText("— m")).toBeVisible();
    fireEvent.click(within(elevation).getByRole("button", { name: "Expand elevation chart" }));
    expect(within(elevation).getByRole("button", { name: "Collapse elevation chart" })).toHaveAttribute("aria-expanded", "true");
  });

  it("keeps absent and zero-speed pace readings empty without invalid SVG paths", () => {
    render(<ActivityCharts leg={{ ...leg(), stream: [point(0, { speedMps: 0, altitudeMeters: NaN, heartRate: null, cadenceRpm: null, strideLengthMeters: null })] }} />);
    expect(screen.getByText("No sensor samples were recorded for this session.")).toBeVisible();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });
});
