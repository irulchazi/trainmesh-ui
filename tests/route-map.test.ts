import { describe, expect, it } from "vitest";
import { createRouteInterpolator, replayDurationMs, speedColor, speedRange } from "../app/lib/route-map";
import type { RoutePoint } from "../app/lib/types";

const point = (latitude: number, longitude: number, speedMps: number | null = null, offsetSeconds = 0): RoutePoint => ({ latitude, longitude, speedMps, offsetSeconds });

describe("route map", () => {
  it("falls back to equal intervals when old route data lacks usable timestamps", () => {
    const segments = [[point(0, 0), point(2, 2)], [point(10, 10), point(12, 12)], [point(20, 20)]];
    const at = createRouteInterpolator(segments);
    expect(at(0)).toEqual([0, 0]);
    expect(at(0.25)).toEqual([1, 1]);
    expect(at(0.5)).toEqual([2, 2]);
    expect(at(0.75)).toEqual([11, 11]);
    expect(at(1)).toEqual([20, 20]);
  });

  it("follows recorded timing between unevenly sampled GPS points", () => {
    const at = createRouteInterpolator([[
      point(0, 0, null, 100), point(10, 10, null, 110), point(20, 20, null, 200),
    ]]);
    expect(at(0.05)).toEqual([5, 5]);
    expect(at(0.1)).toEqual([10, 10]);
    expect(at(0.55)).toEqual([15, 15]);
    // Small frame advances interpolate continuously instead of snapping to GPS samples.
    expect(at(0.551)[0]).toBeCloseTo(15 + 0.1 / 9);
    expect(at(1)).toEqual([20, 20]);
  });

  it("skips recording gaps and handles timestamp resets between multisport legs", () => {
    const at = createRouteInterpolator([
      [point(0, 0, null, 100), point(10, 10, null, 110)],
      [point(20, 20, null, 1000), point(30, 30, null, 1010)],
      [point(40, 40, null, 0), point(60, 60, null, 20)],
    ]);
    expect(at(0.25)).toEqual([10, 10]);
    expect(at(0.375)).toEqual([25, 25]);
    expect(at(0.5)).toEqual([30, 30]);
    expect(at(0.75)).toEqual([50, 50]);
    expect(at(1)).toEqual([60, 60]);
  });

  it("preserves stationary intervals and clamps playback to its endpoints", () => {
    const at = createRouteInterpolator([[
      point(0, 0, null, 0), point(10, 10, null, 10),
      point(10, 10, null, 30), point(20, 20, null, 40),
    ]]);
    expect(at(-1)).toEqual([0, 0]);
    expect(at(0.25)).toEqual([10, 10]);
    expect(at(0.5)).toEqual([10, 10]);
    expect(at(0.75)).toEqual([10, 10]);
    expect(at(0.875)).toEqual([15, 15]);
    expect(at(2)).toEqual([20, 20]);
    expect(createRouteInterpolator([[point(1, 2)]])(0.5)).toEqual([1, 2]);
  });

  it("clamps the reference's speed colors and tolerates missing or constant speeds", () => {
    expect(speedColor(null, 1, 5)).toBe("rgb(37, 99, 235)");
    expect(speedColor(-10, 1, 5)).toBe("rgb(37, 99, 235)");
    expect(speedColor(50, 1, 5)).toBe("rgb(220, 38, 38)");
    expect(speedRange([[point(0, 0), point(1, 1)]])).toEqual([0, 1]);
    const [slow, fast] = speedRange([[point(0, 0), point(1, 1, 3), point(2, 2, 3)]]);
    expect(slow).toBe(3);
    expect(fast).toBeGreaterThan(slow);
  });

  it("compresses playback to the reference's finite duration", () => {
    expect(replayDurationMs(60, 10)).toBe(30_000);
    expect(replayDurationMs(2400, 10)).toBe(48_000);
    expect(replayDurationMs(18000, 10)).toBe(90_000);
    expect(replayDurationMs(null, 1)).toBe(20_000);
  });
});
