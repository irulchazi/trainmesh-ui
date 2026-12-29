import type { ActivitySummary, DashboardDateRange, DashboardPeriod, OverviewData, OverviewFilter, TrainingSummary } from "./types";
export type { DashboardDateRange, DashboardPeriod } from "./types";

interface TrainingPoint extends TrainingSummary, DashboardDateRange {
  label: string;
}

const DAY_MS = 86_400_000;

function dateValue(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function dateString(value: number): string {
  return new Date(value).toISOString().slice(0, 10);
}

function shiftDays(date: string, days: number): string {
  return dateString(dateValue(date) + days * DAY_MS);
}

export function dashboardToday(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function dashboardDateRange(period: Exclude<DashboardPeriod, "custom">, today: string): DashboardDateRange {
  if (period === "week") {
    const weekday = new Date(dateValue(today)).getUTCDay();
    return { start: shiftDays(today, -((weekday + 6) % 7)), end: today };
  }
  return { start: period === "year" ? `${today.slice(0, 4)}-01-01` : `${today.slice(0, 7)}-01`, end: today };
}

export function dashboardRangeError(range: DashboardDateRange): string | null {
  if (!range.start || !range.end) return "Choose a start and end date.";
  if ([range.start, range.end].some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(dateValue(date)) || dateString(dateValue(date)) !== date)) {
    return "Enter valid dates.";
  }
  if (range.start > range.end) return "End date must be on or after start date.";
  return null;
}

export function formatDashboardRange(range: DashboardDateRange): string {
  const format = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(new Date(dateValue(date)));
  return `${format(range.start)} – ${format(range.end)}`;
}

function previousRange(range: DashboardDateRange, period: DashboardPeriod): DashboardDateRange {
  if (period === "week") return { start: shiftDays(range.start, -7), end: shiftDays(range.start, -1) };
  if (period === "year") {
    const year = Number(range.start.slice(0, 4)) - 1;
    return { start: `${year}-01-01`, end: `${year}-12-31` };
  }
  if (period === "month") {
    const end = shiftDays(range.start, -1);
    return { start: `${end.slice(0, 7)}-01`, end };
  }
  const days = Math.round((dateValue(range.end) - dateValue(range.start)) / DAY_MS) + 1;
  return { start: shiftDays(range.start, -days), end: shiftDays(range.start, -1) };
}

function inRange(activity: ActivitySummary, range: DashboardDateRange): boolean {
  return activity.localDate >= range.start && activity.localDate <= range.end;
}

function summarize(activities: ActivitySummary[]): TrainingSummary {
  const sum = (key: "distanceMeters" | "activeSeconds") => activities.every((activity) => activity[key] !== null)
    ? activities.reduce((total, activity) => total + (activity[key] ?? 0), 0)
    : null;
  const recordedAscent = activities.map((activity) => activity.elevationMeters).filter((meters) => meters !== null);
  const ascentComplete = recordedAscent.length === activities.length;
  return {
    distanceMeters: sum("distanceMeters"),
    durationSeconds: sum("activeSeconds"),
    ascentMeters: recordedAscent.length > 0 || ascentComplete
      ? recordedAscent.reduce((total, meters) => total + meters, 0)
      : null,
    sessions: activities.length,
    distanceComplete: activities.every((activity) => activity.distanceMeters !== null),
    durationComplete: activities.every((activity) => activity.activeSeconds !== null),
    ascentComplete,
  };
}

function trendRanges(range: DashboardDateRange, period: DashboardPeriod): DashboardDateRange[] {
  const ranges: DashboardDateRange[] = [];
  const days = Math.round((dateValue(range.end) - dateValue(range.start)) / DAY_MS) + 1;
  // Limit custom charts to twelve readable bars, even for long date ranges.
  const step = period === "week" || period === "month" ? 1 : Math.ceil(days / 12);
  for (let start = range.start; start <= range.end;) {
    const next = period === "year"
      ? dateString(Date.UTC(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 1))
      : shiftDays(start, step);
    const end = shiftDays(next, -1);
    ranges.push({ start, end: end < range.end ? end : range.end });
    start = next;
  }
  return ranges;
}

export function buildRangeDashboard(activities: ActivitySummary[], range: DashboardDateRange, period: DashboardPeriod) {
  const error = dashboardRangeError(range);
  if (error) throw new Error(error);
  const selected = activities.filter((activity) => inRange(activity, range));
  const previous = previousRange(range, period);
  const chartRange = period === "week"
    ? { start: range.start, end: shiftDays(range.start, 6) }
    : period === "month"
      ? { start: range.start, end: dateString(Date.UTC(Number(range.start.slice(0, 4)), Number(range.start.slice(5, 7)), 0)) }
      : range;
  const trend: TrainingPoint[] = trendRanges(chartRange, period).map((bucket) => ({
    ...bucket,
    ...summarize(selected.filter((activity) => inRange(activity, bucket))),
    label: new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      ...(period === "week" ? { weekday: "short" } : period === "month" ? { day: "numeric" } : period === "year" ? { month: "short" } : { month: "short", day: "numeric" }),
    }).format(new Date(dateValue(bucket.start))),
  }));
  return {
    current: summarize(selected),
    previous: summarize(activities.filter((activity) => inRange(activity, previous))),
    chartRange,
    trend,
    recent: [...selected].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5),
    activityCount: activities.length,
  };
}

export function buildOverviewData(activities: ActivitySummary[], today: string, filter: OverviewFilter = { period: "month", sport: "all" }): OverviewData {
  const range = filter.period === "custom" ? { start: filter.start, end: filter.end } : dashboardDateRange(filter.period, today);
  const filtered = filter.sport === "all" ? activities : activities.filter((activity) => activity.sport === filter.sport);
  return {
    ...buildRangeDashboard(filtered, range, filter.period),
    today, period: filter.period, sport: filter.sport, range,
    sports: [...new Set(activities.map((activity) => activity.sport))],
  };
}
