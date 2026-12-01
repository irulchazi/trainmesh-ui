import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoDataSource, validateFitFile } from "../app/lib/demo-data-source";

beforeEach(() => {
  window.localStorage.clear();
  demoDataSource.reset();
  vi.useRealTimers();
});

describe("FIT preview validation", () => {
  it("accepts FIT extensions without reading file content", () => {
    expect(validateFitFile({ name: "Morning.FIT", size: 128 })).toBeNull();
  });

  it("rejects unsupported and empty files", () => {
    expect(validateFitFile({ name: "route.gpx", size: 128 })).toMatch(/\.fit/);
    expect(validateFitFile({ name: "empty.fit", size: 0 })).toMatch(/empty/);
  });
});

describe("demo imports", () => {
  it("discards malformed persisted entries", async () => {
    window.localStorage.setItem("trainmesh-demo-state-v1", JSON.stringify({
      connections: { garmin: { providerId: 42, status: "connected" } },
      imports: [{ id: "broken", fileName: null, status: "complete" }],
    }));
    expect(await demoDataSource.getConnection("garmin")).toEqual({
      providerId: "garmin",
      status: "disconnected",
    });
    expect((await demoDataSource.listImports()).items).toEqual([]);
  });

  it("transitions to complete without retaining file bytes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-29T12:00:00Z"));
    const job = await demoDataSource.createImport(new File([new Uint8Array(2048)], "morning.fit"));
    expect(job.status).toBe("processing");
    const stored = JSON.parse(window.localStorage.getItem("trainmesh-demo-state-v1") ?? "{}");
    expect(Object.keys(stored.imports[0]).sort()).toEqual(["createdAt", "fileName", "id", "simulateFailure", "sizeBytes", "status"]);
    vi.setSystemTime(new Date("2026-09-29T12:00:02Z"));
    expect((await demoDataSource.listImports()).items[0].status).toBe("complete");
    vi.useRealTimers();
  });

  it("surfaces a deliberate failed preview", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-29T12:00:00Z"));
    await demoDataSource.createImport(new File([new Uint8Array(2048)], "bad.fit"), true);
    vi.setSystemTime(new Date("2026-09-29T12:00:02Z"));
    const job = (await demoDataSource.listImports()).items[0];
    expect(job.status).toBe("failed");
    expect(job.errorMessage).toMatch(/No file was uploaded/);
    vi.useRealTimers();
  });
});
