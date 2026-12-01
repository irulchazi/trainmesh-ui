import { describe, expect, it } from "vitest";
import { getDemoActivities } from "../app/lib/activities";
import { buildRangeDashboard, dashboardDateRange, dashboardRangeError, dashboardToday } from "../app/lib/dashboard";
import { formatChange } from "../app/lib/format";
import type { ActivitySummary } from "../app/lib/types";

const seed = getDemoActivities(new Date("2026-10-09T12:00:00Z"))[0];

function activity(localDate: string, overrides: Partial<ActivitySummary> = {}): ActivitySummary {
  return { ...seed, id: localDate, localDate, startedAt: `${localDate}T06:00:00Z`, distanceMeters: 1000, activeSeconds: 600, elevationMeters: 10, ...overrides };
}

describe("overview date ranges", () => {
  it("keeps demo calendar dates consistent with each activity's time zone", () => {
    const activities = getDemoActivities(new Date("2026-10-09T12:00:00Z"));
    for (const item of activities) expect(item.localDate).toBe(dashboardToday(item.timeZone, new Date(item.startedAt)));
  });

  it("uses calendar month/year boundaries and the athlete's current date", () => {
    expect(dashboardDateRange("month", "2024-02-29")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
    expect(dashboardDateRange("year", "2024-02-29")).toEqual({ start: "2024-01-01", end: "2024-02-29" });
    const now = new Date("2026-01-01T00:30:00Z");
    expect(dashboardToday("America/Los_Angeles", now)).toBe("2025-12-31");
    expect(dashboardToday("Asia/Jakarta", now)).toBe("2026-01-01");
  });

  it("starts this week on Monday, including across year boundaries and on Sundays", () => {
    expect(dashboardDateRange("week", "2026-01-01")).toEqual({ start: "2025-12-29", end: "2026-01-01" });
    expect(dashboardDateRange("week", "2026-10-11")).toEqual({ start: "2026-10-05", end: "2026-10-11" });
    expect(dashboardDateRange("week", "2026-10-05")).toEqual({ start: "2026-10-05", end: "2026-10-05" });
  });

  it("shows this week's daily totals and compares with the full previous week", () => {
    const activities = ["2026-09-28", "2026-10-04", "2026-10-05", "2026-10-09", "2026-10-10"].map((date) => activity(date));
    const dashboard = buildRangeDashboard(activities, dashboardDateRange("week", "2026-10-09"), "week");
    expect(dashboard.current.sessions).toBe(2);
    expect(dashboard.previous.sessions).toBe(2);
    expect(dashboard.chartRange).toEqual({ start: "2026-10-05", end: "2026-10-11" });
    expect(dashboard.trend).toHaveLength(7);
    expect(dashboard.trend.map((point) => point.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(dashboard.trend.every((point) => point.start === point.end)).toBe(true);
    expect(dashboard.trend.slice(5).map((point) => point.sessions)).toEqual([0, 0]);
    expect(dashboard.trend.reduce((total, point) => total + point.sessions, 0)).toBe(2);
    expect(dashboard.recent.map((item) => item.localDate)).toEqual(["2026-10-09", "2026-10-05"]);
  });

  it("shows a full Monday–Sunday chart when the week crosses into a new year", () => {
    const dashboard = buildRangeDashboard([activity("2025-12-29"), activity("2026-01-01"), activity("2026-01-02")], dashboardDateRange("week", "2026-01-01"), "week");
    expect(dashboard.chartRange).toEqual({ start: "2025-12-29", end: "2026-01-04" });
    expect(dashboard.trend.map((point) => point.sessions)).toEqual([1, 0, 0, 1, 0, 0, 0]);
  });

  it("includes both month boundaries, excludes future sessions, and compares with last month", () => {
    const activities = ["2026-09-30", "2026-10-01", "2026-10-09", "2026-10-10"].map((date) => activity(date));
    const dashboard = buildRangeDashboard(activities, dashboardDateRange("month", "2026-10-09"), "month");
    expect(dashboard.current.sessions).toBe(2);
    expect(dashboard.current.distanceMeters).toBe(2000);
    expect(dashboard.previous.sessions).toBe(1);
    expect(dashboard.recent.map((item) => item.localDate)).toEqual(["2026-10-09", "2026-10-01"]);
    expect(dashboard.trend.reduce((total, point) => total + point.sessions, 0)).toBe(2);
  });

  it.each([
    ["2026-10-09", 31],
    ["2026-11-03", 30],
    ["2026-02-01", 28],
    ["2024-02-01", 29],
  ])("shows every calendar day for the month containing %s, even without activities", (today, days) => {
    const dashboard = buildRangeDashboard([], dashboardDateRange("month", today), "month");
    expect(dashboard.trend).toHaveLength(days);
    expect(dashboard.trend.map((point) => point.label)).toEqual(Array.from({ length: days }, (_, index) => String(index + 1)));
    expect(dashboard.trend.every((point) => point.start === point.end && point.sessions === 0 && point.distanceMeters === 0)).toBe(true);
    expect(dashboard.chartRange).toEqual({ start: `${today.slice(0, 7)}-01`, end: `${today.slice(0, 7)}-${days}` });
  });

  it("adds all activities to their local day's bar and leaves future month days empty", () => {
    const activities = [
      activity("2026-10-01"),
      activity("2026-10-09", { id: "morning", startedAt: "2026-10-08T23:30:00Z", timeZone: "Asia/Jakarta", distanceMeters: 2500 }),
      activity("2026-10-09", { id: "evening", distanceMeters: 4000 }),
      activity("2026-10-10"),
      activity("2026-10-31"),
      activity("2026-11-01"),
    ];
    const dashboard = buildRangeDashboard(activities, dashboardDateRange("month", "2026-10-09"), "month");
    expect(dashboard.trend[0]).toMatchObject({ label: "1", sessions: 1, distanceMeters: 1000 });
    expect(dashboard.trend[7]).toMatchObject({ label: "8", sessions: 0, distanceMeters: 0 });
    expect(dashboard.trend[8]).toMatchObject({ label: "9", sessions: 2, distanceMeters: 6500 });
    expect(dashboard.trend.slice(9).every((point) => point.sessions === 0 && point.distanceMeters === 0)).toBe(true);
    expect(dashboard.trend.reduce((total, point) => total + (point.distanceMeters ?? 0), 0)).toBe(dashboard.current.distanceMeters);
    expect(dashboard.current.sessions).toBe(3);
  });

  it("groups this year by calendar month and compares with the previous year", () => {
    const activities = ["2025-01-01", "2025-12-31", "2026-01-01", "2026-02-28", "2026-10-09", "2026-10-10"].map((date) => activity(date));
    const dashboard = buildRangeDashboard(activities, dashboardDateRange("year", "2026-10-09"), "year");
    expect(dashboard.current.sessions).toBe(3);
    expect(dashboard.previous.sessions).toBe(2);
    expect(dashboard.trend).toHaveLength(10);
    expect(dashboard.trend[0].label).toBe("Jan");
    expect(dashboard.trend.at(-1)).toMatchObject({ label: "Oct", end: "2026-10-09", sessions: 1 });
  });

  it("compares a custom range with the preceding range of equal length across a leap day", () => {
    const activities = ["2024-02-26", "2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01", "2024-03-02", "2024-03-03"].map((date) => activity(date));
    const dashboard = buildRangeDashboard(activities, { start: "2024-02-29", end: "2024-03-02" }, "custom");
    expect(dashboard.current.sessions).toBe(3);
    expect(dashboard.previous.sessions).toBe(3);
    expect(dashboard.trend.reduce((total, point) => total + point.sessions, 0)).toBe(3);
  });

  it("supports one-day ranges and uses an activity's local date at time-zone boundaries", () => {
    const activities = [activity("2026-10-09", { startedAt: "2026-10-08T23:30:00Z", timeZone: "Asia/Jakarta" }), activity("2026-10-10")];
    const dashboard = buildRangeDashboard(activities, { start: "2026-10-09", end: "2026-10-09" }, "custom");
    expect(dashboard.current.sessions).toBe(1);
    expect(dashboard.trend).toHaveLength(1);
    expect(dashboard.recent[0].id).toBe("2026-10-09");
  });

  it("keeps long custom charts readable without losing sessions", () => {
    const activities = [activity("2020-01-01"), activity("2023-06-01"), activity("2026-12-31")];
    const dashboard = buildRangeDashboard(activities, { start: "2020-01-01", end: "2026-12-31" }, "custom");
    expect(dashboard.trend.length).toBeLessThanOrEqual(12);
    expect(dashboard.trend.reduce((total, point) => total + point.sessions, 0)).toBe(3);
  });

  it("preserves missing metrics and returns zero totals for an empty range", () => {
    const range = { start: "2026-10-01", end: "2026-10-09" };
    const dashboard = buildRangeDashboard([activity("2026-10-09", { distanceMeters: null, activeSeconds: null, elevationMeters: null })], range, "custom");
    expect(dashboard.current).toMatchObject({ sessions: 1, distanceMeters: null, durationSeconds: null, ascentMeters: null, distanceComplete: false, durationComplete: false, ascentComplete: false });
    const empty = buildRangeDashboard([], range, "custom");
    expect(empty.current).toMatchObject({ sessions: 0, distanceMeters: 0, durationSeconds: 0, ascentMeters: 0 });
    expect(empty.recent).toEqual([]);
  });

  it("rejects missing, impossible, and reversed dates", () => {
    expect(dashboardRangeError({ start: "", end: "2026-10-09" })).toBe("Choose a start and end date.");
    expect(dashboardRangeError({ start: "2026-02-30", end: "2026-03-01" })).toBe("Enter valid dates.");
    expect(dashboardRangeError({ start: "2026-10-10", end: "2026-10-09" })).toBe("End date must be on or after start date.");
    expect(dashboardRangeError({ start: "2026-10-09", end: "2026-10-09" })).toBeNull();
  });

  it("describes the selected comparison period", () => {
    expect(formatChange(2000, 1000, "month")).toBe("+100% vs last month");
    expect(formatChange(2000, 1000, "year")).toBe("+100% vs last year");
    expect(formatChange(2000, 1000, "custom")).toBe("+100% vs previous period");
    expect(formatChange(1000, 0, "custom")).toBe("New in this range");
  });
});

