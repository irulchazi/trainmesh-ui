import type { CalendarActivity } from "./types";

const DAY_MS = 86_400_000;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface CalendarTotal {
  durationSeconds: number | null;
  distanceMeters: number | null;
  activities: number;
  activeDays: number;
}

export interface CalendarDay extends CalendarTotal {
  date: string;
  entries: CalendarActivity[];
}

export function calendarSelection(search: string) {
  const params = new URLSearchParams(search);
  const year = Number(params.get("year"));
  const month = Number(params.get("month"));
  return {
    year: Number.isInteger(year) && year >= 1900 && year <= 9998 ? year : undefined,
    month: Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined,
  };
}

export function calendarUrl(year: number, month?: number): string {
  return `/calendar?year=${year}${month === undefined ? "" : `&month=${month}`}`;
}

export function calendarTotal(entries: CalendarActivity[]): CalendarTotal {
  const sum = (field: "activeSeconds" | "distanceMeters") => entries.every((entry) => entry[field] !== null)
    ? entries.reduce((total, entry) => total + (entry[field] ?? 0), 0)
    : null;
  return {
    durationSeconds: sum("activeSeconds"),
    distanceMeters: sum("distanceMeters"),
    activities: entries.length,
    activeDays: new Set(entries.map((entry) => entry.localDate)).size,
  };
}

export function calendarDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

export function monthDays(year: number, month: number, entries: CalendarActivity[]): CalendarDay[] {
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const grouped = new Map<string, CalendarActivity[]>();
  for (const entry of entries) {
    const day = grouped.get(entry.localDate) ?? [];
    day.push(entry);
    grouped.set(entry.localDate, day);
  }
  return Array.from({ length: count }, (_, index) => {
    const date = calendarDate(year, month, index + 1);
    const dayEntries = [...(grouped.get(date) ?? [])].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id));
    return { date, entries: dayEntries, ...calendarTotal(dayEntries) };
  });
}

export function calendarWeeks(year: number, days: CalendarDay[]) {
  const start = Date.UTC(year, 0, 1);
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const weekCount = Math.ceil((days.length + offset) / 7);
  return Array.from({ length: weekCount }, (_, index) => {
    const weekDays = days.filter((day) => Math.floor(((Date.parse(`${day.date}T00:00:00Z`) - start) / DAY_MS + offset) / 7) === index);
    return { date: weekDays[0].date, ...calendarTotal(weekDays.flatMap((day) => day.entries)) };
  });
}

export function monthCells(year: number, month: number, days: CalendarDay[]) {
  const first = Date.UTC(year, month - 1, 1);
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const count = Math.ceil((offset + days.length) / 7) * 7;
  return Array.from({ length: count }, (_, index) => {
    const day = days[index - offset];
    return {
      date: new Date(first + (index - offset) * DAY_MS).toISOString().slice(0, 10),
      inMonth: Boolean(day),
      entries: day?.entries ?? [],
    };
  });
}

export function calendarHours(seconds: number | null): string {
  return seconds === null ? "—" : (seconds / 3600).toLocaleString("en-US", { maximumFractionDigits: 1 });
}

export function calendarSportClass(sport: string): string {
  if (sport === "running") return "running";
  if (sport === "cycling") return "cycling";
  if (sport === "swimming") return "swimming";
  return "other";
}
