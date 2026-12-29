import type { DashboardPeriod, DistanceUnit, Sport } from "./types";

const MILES_PER_METER = 0.000621371;

export function formatDistance(meters: number | null, unit: DistanceUnit, digits = 1): string {
  if (meters === null) return "—";
  const value = unit === "mi" ? meters * MILES_PER_METER : meters / 1000;
  return `${value.toFixed(digits)} ${unit}`;
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = Math.round(seconds % 60);
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m ${String(remainingSeconds).padStart(2, "0")}s`;
}

export function formatDurationCompact(seconds: number | null): string {
  if (seconds === null) return "—";
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function formatPace(distanceMeters: number | null, durationSeconds: number | null, unit: DistanceUnit, avgSpeedMps?: number | null): string {
  let pace: number;
  if (avgSpeedMps != null) {
    if (avgSpeedMps <= 0 || !Number.isFinite(avgSpeedMps)) return "—";
    pace = (unit === "mi" ? 1609.344 : 1000) / avgSpeedMps;
  } else {
    if (!distanceMeters || durationSeconds === null) return "—";
    const distance = unit === "mi" ? distanceMeters * MILES_PER_METER : distanceMeters / 1000;
    pace = durationSeconds / distance;
  }
  const secondsPerUnit = Math.round(pace);
  const minutes = Math.floor(secondsPerUnit / 60);
  const seconds = secondsPerUnit % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")} /${unit}`;
}

export function formatSpeed(distanceMeters: number | null, durationSeconds: number | null, unit: DistanceUnit, avgSpeedMps?: number | null): string {
  if (avgSpeedMps != null) {
    if (avgSpeedMps < 0 || !Number.isFinite(avgSpeedMps)) return "—";
    return `${(avgSpeedMps * 3600 * (unit === "mi" ? MILES_PER_METER : 0.001)).toFixed(1)} ${unit}/h`;
  }
  if (!distanceMeters || !durationSeconds) return "—";
  const distance = unit === "mi" ? distanceMeters * MILES_PER_METER : distanceMeters / 1000;
  return `${(distance / (durationSeconds / 3600)).toFixed(1)} ${unit}/h`;
}

export function supportsPerformance(sport: Sport): boolean {
  return sport === "running" || sport === "cycling";
}

export function formatPerformance(sport: Sport, distanceMeters: number | null, durationSeconds: number | null, unit: DistanceUnit, avgSpeedMps?: number | null): string {
  if (sport === "running") return formatPace(distanceMeters, durationSeconds, unit, avgSpeedMps);
  if (sport === "cycling") return formatSpeed(distanceMeters, durationSeconds, unit, avgSpeedMps);
  return "—";
}

export function formatDate(date: string, options?: Intl.DateTimeFormatOptions, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", { ...(options ?? { month: "short", day: "numeric", year: "numeric" }), timeZone }).format(new Date(date));
}

export function formatDay(date: string): string {
  return formatDate(date, { weekday: "short", month: "short", day: "numeric" });
}

export function formatChange(
  current: number | null,
  previous: number | null,
  period: DashboardPeriod = "week",
  { showZeroBaselinePercent = false }: { showZeroBaselinePercent?: boolean } = {},
): string {
  if (current === null || previous === null) return "Incomplete data";
  const comparisonPeriod = period === "custom" ? "previous period" : `last ${period}`;
  if (previous === 0) {
    if (showZeroBaselinePercent) return `${current === 0 ? "0" : "+100"}% vs ${comparisonPeriod}`;
    return current === 0 ? "No change" : period === "custom" ? "New in this range" : `New this ${period}`;
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  return `${percent >= 0 ? "+" : ""}${percent}% vs ${comparisonPeriod}`;
}

export function sportLabel(sport: string): string {
  if (/^\d+$/.test(sport)) return `Sport ${sport}`;
  return sport.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
