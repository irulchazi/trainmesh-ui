import type { RoutePoint } from "./types";

const colorStops = [[37, 99, 235], [14, 165, 233], [34, 197, 94], [250, 204, 21], [220, 38, 38]];

function percentile(values: number[], fraction: number): number {
  const position = (values.length - 1) * fraction;
  const lower = Math.floor(position);
  return values[lower] + (values[Math.min(lower + 1, values.length - 1)] - values[lower]) * (position - lower);
}

export function speedRange(segments: RoutePoint[][]): [number, number] {
  const speeds = segments.flatMap((segment) => segment.slice(1).map((point) => point.speedMps))
    .filter((speed): speed is number => speed !== null && Number.isFinite(speed) && speed >= 0)
    .sort((a, b) => a - b);
  if (!speeds.length) return [0, 1];
  const slow = percentile(speeds, 0.1);
  return [slow, Math.max(slow + 1e-6, percentile(speeds, 0.9))];
}

export function speedColor(speed: number | null, slow: number, fast: number): string {
  const ratio = speed === null ? 0 : Math.max(0, Math.min(1, (speed - slow) / (fast - slow)));
  const position = ratio * (colorStops.length - 1);
  const index = Math.min(Math.floor(position), colorStops.length - 2);
  return `rgb(${colorStops[index].map((channel, component) => Math.round(channel + (colorStops[index + 1][component] - channel) * (position - index))).join(", ")})`;
}

export function replayDurationMs(durationSeconds: number | null, pointCount: number): number {
  return durationSeconds !== null && durationSeconds > 0
    ? Math.max(30_000, Math.min(90_000, durationSeconds * 1000 / 50))
    : Math.max(20_000, Math.min(90_000, pointCount * 350));
}

/** Build once, then interpolate by recorded time without traversing gaps or rescanning the route each frame. */
export function createRouteInterpolator(segments: RoutePoint[][]): (progress: number) => [number, number] {
  const points = segments.flat();
  const first = points[0];
  const last = points.at(-1);
  const edges: { from: RoutePoint; to: RoutePoint; start: number; end: number }[] = [];
  let duration = 0;
  for (const segment of segments) {
    for (let index = 1; index < segment.length; index++) {
      const from = segment[index - 1];
      const to = segment[index];
      const interval = to.offsetSeconds - from.offsetSeconds;
      // Old or incomplete route data can lack usable timestamps.
      const seconds = Number.isFinite(interval) && interval > 0 ? interval : 1;
      edges.push({ from, to, start: duration, end: duration + seconds });
      duration += seconds;
    }
  }
  return (progress) => {
    if (!first || !last) return [0, 0];
    if (progress <= 0) return [first.latitude, first.longitude];
    if (progress >= 1 || !edges.length) return [last.latitude, last.longitude];
    const time = progress * duration;
    let lower = 0;
    let upper = edges.length - 1;
    while (lower < upper) {
      const middle = Math.floor((lower + upper) / 2);
      if (time > edges[middle].end) lower = middle + 1;
      else upper = middle;
    }
    const { from, to, start, end } = edges[lower];
    const ratio = (time - start) / (end - start);
    return [
      from.latitude + (to.latitude - from.latitude) * ratio,
      from.longitude + (to.longitude - from.longitude) * ratio,
    ];
  };
}
