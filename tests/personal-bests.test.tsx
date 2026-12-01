import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import HallOfFame from "../app/routes/hall-of-fame";
import { getDemoActivities } from "../app/lib/activities";
import { demoPersonalBests, formatRecordTime } from "../app/lib/personal-bests";
import { UnitProvider } from "../app/lib/unit-context";

describe("running personal bests", () => {
  it("keeps seconds for long records and carries rounding through minutes and hours", () => {
    expect(formatRecordTime(249.9)).toBe("4:10");
    expect(formatRecordTime(3599.8)).toBe("1:00:00");
    expect(formatRecordTime(10231)).toBe("2:50:31");
  });

  it("keeps every requested distance and leaves uncovered sample distances empty", () => {
    const report = demoPersonalBests(getDemoActivities());
    expect(report.records.map((record) => record.distanceMeters)).toEqual([1000, 5000, 10000, 21097.5, 42195]);
    expect(report.records[0].effort?.activityId).toMatch(/^run-/);
    expect(report.records[4].effort).toBeNull();
    expect(demoPersonalBests([]).records.every((record) => record.effort === null)).toBe(true);
  });

  it("shows times, source activity links, and missing records", () => {
    const report = demoPersonalBests(getDemoActivities());
    render(<MemoryRouter><UnitProvider><HallOfFame loaderData={report} /></UnitProvider></MemoryRouter>);
    expect(screen.getAllByRole("article")).toHaveLength(5);
    expect(screen.getByRole("link", { name: /View 1K record activity:/ })).toHaveAttribute("href", `/activities/${report.records[0].effort?.activityId}`);
    expect(screen.getByText("No record yet")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^Marathon$/ })).toBeVisible();
  });
});
