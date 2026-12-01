import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, httpDataSource } from "../app/lib/http-data-source";
import { sportLabel, formatPerformance } from "../app/lib/format";

afterEach(() => { vi.unstubAllGlobals(); document.cookie = "trainmesh_csrf=; Max-Age=0; Path=/"; });

describe("live data source", () => {
  it("loads race predictions with cancellation, saves overrides with CSRF and surfaces failures", async () => {
    const settings = { reference: { distanceMeters: 10000 as const, elapsedSeconds: 3000, raceDate: "2026-11-20" }, weeklyDistanceMeters: 40000 };
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ predictions: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify(settings)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "unavailable", message: "Try again." } }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "trainmesh_csrf=race-csrf; Path=/";
    const controller = new AbortController();
    await httpDataSource.getRacePredictions(controller.signal);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/performance/race-predictions");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal, credentials: "same-origin" });
    expect(await httpDataSource.updateRacePredictionSettings(settings)).toEqual(settings);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/performance/race-predictions/settings");
    const init = fetchMock.mock.calls[1][1] as RequestInit;
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual(settings);
    expect(new Headers(init.headers).get("X-CSRF-Token")).toBe("race-csrf");
    await expect(httpDataSource.getRacePredictions()).rejects.toMatchObject({ status: 503 });
  });
  it("reads effort with cancellation and saves athlete-scoped preferences with CSRF", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ weeks: [] }))));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "trainmesh_csrf=csrf-value; Path=/";
    const controller = new AbortController();
    await httpDataSource.getPerformance(controller.signal);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/performance");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal, credentials: "same-origin" });
    await httpDataSource.updatePerformanceSettings(190);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/performance/settings");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "PUT", body: JSON.stringify({ maxHeartRate: 190 }) });
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get("X-CSRF-Token")).toBe("csrf-value");
    await httpDataSource.updateActivityExertion("my-run", null);
    expect(fetchMock.mock.calls[2][0]).toBe("/api/performance/activities/my-run");
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: "PUT", body: JSON.stringify({ perceivedExertion: null }) });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: "unavailable", message: "Try again." } }), { status: 503 }));
    await expect(httpDataSource.getPerformance()).rejects.toMatchObject({ status: 503 });
  });
  it("fetches one calendar year with cancellation and propagates errors", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ year: 2026, activities: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "unavailable", message: "Try again." } }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    expect(await httpDataSource.getCalendar(2026, controller.signal)).toEqual({ year: 2026, activities: [] });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/calendar?year=2026");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal, credentials: "same-origin" });
    await expect(httpDataSource.getCalendar()).rejects.toMatchObject({ status: 503 });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/calendar");
  });
  it("fetches all-history personal bests once and propagates failures without demo records", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ records: [] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "unavailable", message: "Try again." } }), { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    expect(await httpDataSource.getHallOfFame(controller.signal)).toEqual({ records: [] });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/hall-of-fame");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal, credentials: "same-origin" });
    await expect(httpDataSource.getHallOfFame()).rejects.toMatchObject({ status: 503 });
  });
  it("sends provider-neutral chat messages with CSRF, units, and cancellation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { role: "assistant", content: "Hello" }, provider: "gemini", model: "test" })));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "trainmesh_csrf=csrf-value; Path=/";
    const controller = new AbortController();
    await httpDataSource.sendChatMessage([{ role: "user", content: "My progress?" }], "mi", controller.signal);
    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(fetchMock.mock.calls[0][0]).toBe("/api/chat/messages");
    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(JSON.parse(options.body as string)).toEqual({ messages: [{ role: "user", content: "My progress?" }], distanceUnit: "mi" });
    expect(options.signal).toBe(controller.signal);
  });
  it("requests one compact overview with custom dates, sport, and cancellation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ current: { sessions: 4 } })));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    await httpDataSource.getOverview({ period: "custom", sport: "open_water_swimming", start: "2026-09-01", end: "2026-10-09" }, controller.signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/dashboard/overview?period=custom&sport=open_water_swimming&start=2026-09-01&end=2026-10-09");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal: controller.signal, credentials: "same-origin" });
  });

  it("submits Garmin keys to the protected backend and preserves safe provider errors", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ providerId: "garmin", status: "connected", hasKey: true }))).mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "garmin_key_rejected", message: "Generate a new key." } }), { status: 422 }));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "trainmesh_csrf=csrf-value; Path=/";
    await httpDataSource.saveGarminKey("synthetic-key");
    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(fetchMock.mock.calls[0][0]).toBe("/api/connections/garmin");
    expect(options.method).toBe("PUT");
    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect(options.body).toBe(JSON.stringify({ apiKey: "synthetic-key" }));
    await expect(httpDataSource.saveGarminKey("expired-key")).rejects.toMatchObject({ status: 422, code: "garmin_key_rejected" });
  });
  it("surfaces API failures without supplying demo history", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "unavailable", message: "Please try again." } }), { status: 503 })));
    await expect(httpDataSource.listActivities()).rejects.toMatchObject({ status: 503, code: "unavailable", message: "Please try again." });
    await expect(httpDataSource.getDashboard()).rejects.toBeInstanceOf(ApiError);
  });

  it("preserves import pagination and sends CSRF with the time-zone override", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [], nextCursor: "next-page" })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await httpDataSource.listImports("page+two")).toEqual({ items: [], nextCursor: "next-page" });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/imports?cursor=page%2Btwo");
    document.cookie = "trainmesh_csrf=csrf-value; Path=/";
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: "job", status: "queued" })));
    await httpDataSource.createImport(new File(["fit"], "test.fit"), false, "Europe/Amsterdam");
    const options = fetchMock.mock.calls[1][1] as RequestInit;
    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe("csrf-value");
    expect((options.body as FormData).get("timeZone")).toBe("Europe/Amsterdam");
    expect(options.credentials).toBe("same-origin");
  });

  it("uses generic sport labels and omits unsupported performance metrics", () => {
    expect(sportLabel("250")).toBe("Sport 250");
    expect(formatPerformance("training", 1000, 600, "km")).toBe("—");
  });

  it("uses the FIT average speed for pace while keeping derived pace as a fallback", () => {
    expect(formatPerformance("running", 10093.57, 3597.827, "km")).toBe("5:56 /km");
    expect(formatPerformance("running", 10093.57, 3597.827, "km", 2.805)).toBe("5:57 /km");
    expect(formatPerformance("running", null, null, "km", 2.805)).toBe("5:57 /km");
    expect(formatPerformance("running", 0, 0, "km", 0)).toBe("—");
  });

  it("renames activities through the protected PATCH endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "activity", title: "Tangerang 10K 2026" })));
    vi.stubGlobal("fetch", fetchMock);
    document.cookie = "trainmesh_csrf=csrf-value; Path=/";
    await httpDataSource.updateActivityTitle("activity", "Tangerang 10K 2026");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/activities/activity");
    const options = fetchMock.mock.calls[0][1] as RequestInit;
    expect(options.method).toBe("PATCH");
    expect(options.body).toBe(JSON.stringify({ title: "Tangerang 10K 2026" }));
    expect(new Headers(options.headers).get("X-CSRF-Token")).toBe("csrf-value");
  });
});
