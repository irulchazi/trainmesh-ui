import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarHours, calendarSelection, calendarTotal, calendarWeeks, monthCells, monthDays } from "../app/lib/calendar";
import { UnitProvider } from "../app/lib/unit-context";
import type { CalendarActivity } from "../app/lib/types";
import TrainingCalendar, { clientLoader } from "../app/routes/calendar";
import { dataSource } from "../app/lib/data-source";

vi.mock("../app/lib/data-source", () => ({ dataSource: { getCalendar: vi.fn() } }));
vi.mock("react-router", async (importOriginal) => ({ ...await importOriginal<typeof import("react-router")>(), useNavigation: () => ({ state: "idle" }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

function entry(overrides: Partial<CalendarActivity> = {}): CalendarActivity {
  return { id: "run-1", title: "New Year Run", sport: "running", localDate: "2026-01-01", startedAt: "2025-12-31T18:30:00Z", timeZone: "Asia/Jakarta", activeSeconds: 3600, distanceMeters: 10000, ...overrides };
}

function renderCalendar(activities: CalendarActivity[], search = "?year=2026") {
  return render(<MemoryRouter initialEntries={[`/calendar${search}`]}><UnitProvider><TrainingCalendar loaderData={{ year: 2026, today: "2026-01-10", activities }} /></UnitProvider></MemoryRouter>);
}

describe("training calendar", () => {
  it("uses local dates, counts active days once, and preserves missing measurements", () => {
    const entries = [entry(), entry({ id: "gym", activeSeconds: null, distanceMeters: null })];
    expect(calendarTotal(entries)).toEqual({ durationSeconds: null, distanceMeters: null, activities: 2, activeDays: 1 });
    expect(calendarHours(null)).toBe("—");
    expect(calendarTotal([])).toEqual({ durationSeconds: 0, distanceMeters: 0, activities: 0, activeDays: 0 });
    const days = monthDays(2026, 1, entries);
    expect(days).toHaveLength(31);
    expect(days[0].entries).toHaveLength(2);
    expect(monthDays(2025, 12, entries).every((day) => !day.entries.length)).toBe(true);
  });

  it("lays out Monday-first leap months and includes every week at year boundaries", () => {
    const days = monthDays(2024, 2, []);
    expect(days).toHaveLength(29);
    const cells = monthCells(2024, 2, days);
    expect(cells[0].date).toBe("2024-01-29");
    expect(cells[3]).toMatchObject({ date: "2024-02-01", inMonth: true });
    expect(cells.at(-1)?.date).toBe("2024-03-03");
    const entries = [entry({ localDate: "2026-12-31" }), entry()];
    const year = Array.from({ length: 12 }, (_, index) => monthDays(2026, index + 1, entries)).flat();
    const weeks = calendarWeeks(2026, year);
    expect(weeks).toHaveLength(53);
    expect(weeks[0].activities).toBe(1);
    expect(weeks.at(-1)?.activities).toBe(1);
    expect(weeks.reduce((sum, week) => sum + week.activities, 0)).toBe(2);
  });

  it("validates URL selection and loads only the selected year with cancellation", async () => {
    expect(calendarSelection("?year=2024&month=2")).toEqual({ year: 2024, month: 2 });
    expect(calendarSelection("?year=oops&month=13")).toEqual({ year: undefined, month: undefined });
    const request = new Request("https://trainmesh.test/calendar?year=2024&month=2");
    await clientLoader({ request } as Parameters<typeof clientLoader>[0]);
    expect(dataSource.getCalendar).toHaveBeenCalledWith(2024, request.signal);
  });

  it("renders all twelve accessible month links and year navigation", () => {
    renderCalendar([entry()]);
    expect(screen.getByRole("region", { name: "2026 months" }).querySelectorAll("a")).toHaveLength(12);
    expect(screen.getByRole("link", { name: "View January 2026, 1 activity" })).toHaveAttribute("href", "/calendar?year=2026&month=1");
    expect(screen.getByRole("link", { name: "Previous year" })).toHaveAttribute("href", "/calendar?year=2025");
    expect(screen.getByRole("link", { name: "Next year" })).toHaveAttribute("href", "/calendar?year=2027");
  });

  it("shows every session on its local day with existing detail links and cross-year navigation", () => {
    renderCalendar([entry(), entry({ id: "gym", title: "Evening Strength", sport: "training", startedAt: "2026-01-01T12:00:00Z" })], "?year=2026&month=1");
    const cell = screen.getByRole("link", { name: "New Year Run, Running" }).closest("td")!;
    expect(cell.querySelector("time")).toHaveAttribute("datetime", "2026-01-01");
    expect(within(cell).getAllByRole("link")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Evening Strength, Training" })).toHaveAttribute("href", "/activities/gym");
    expect(screen.getByRole("link", { name: "Previous month" })).toHaveAttribute("href", "/calendar?year=2025&month=12");
    expect(screen.getByRole("link", { name: "Back to 2026 year overview" })).toHaveAttribute("href", "/calendar?year=2026");
  });

  it("keeps empty months navigable with an import action", () => {
    renderCalendar([], "?year=2026&month=2");
    expect(screen.getByRole("heading", { name: "No activities in February" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "import an activity" })).toHaveAttribute("href", "/sources");
  });
});
