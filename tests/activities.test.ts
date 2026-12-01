import { describe, expect, it } from "vitest";
import { buildDashboard, filterActivities, getDemoActivities } from "../app/lib/activities";

const now = new Date("2026-09-29T12:00:00");
const activities = getDemoActivities(now);

describe("activity filters", () => {
  it("filters by sport, period, and query together", () => {
    const result = filterActivities(activities, { sport: "running", period: "7d", query: "tempo" }, now);
    expect(result.map((activity) => activity.id)).toEqual(["run-01"]);
  });

  it("returns no result for an unmatched query", () => {
    expect(filterActivities(activities, { sport: "all", period: "all", query: "swimming" }, now)).toEqual([]);
  });

  it("keeps newest activities first", () => {
    const result = filterActivities(activities, { sport: "all", period: "all", query: "" }, now);
    expect(result[0].id).toBe("run-01");
    expect(result.at(-1)?.id).toBe("run-11");
  });
});

describe("dashboard aggregation", () => {
  it("counts every activity in exactly one of six weeks", () => {
    const dashboard = buildDashboard(activities, now);
    expect(dashboard.trend).toHaveLength(6);
    expect(dashboard.trend.reduce((total, week) => total + week.sessions, 0)).toBe(activities.length);
    expect(dashboard.current.sessions).toBeGreaterThan(0);
    expect(dashboard.recent).toHaveLength(5);
  });
});
