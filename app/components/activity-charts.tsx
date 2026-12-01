import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { formatPace, formatSpeed } from "../lib/format";
import type { ActivityLeg, DistanceUnit, StreamPoint } from "../lib/types";
import { useDistanceUnit } from "../lib/unit-context";

interface Metric {
  key: string;
  label: string;
  color: string;
  unit: string;
  value: (point: StreamPoint) => number | null | undefined;
  format: (value: number) => string;
  average?: string;
  inverted?: boolean;
  dots?: boolean;
}

export function chartTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  return total >= 3600 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}` : `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

export function chartMetrics(leg: ActivityLeg, unit: DistanceUnit): Metric[] {
  const numeric = (digits = 0) => (value: number) => value.toFixed(digits);
  const running = leg.sport === "running";
  const metrics: Metric[] = [
    { key: "altitude", label: "Elevation", color: "#329462", unit: "m", value: (p) => p.altitudeMeters, format: numeric(1) },
    running
      ? { key: "pace", label: "Pace", color: "#398cdb", unit: `/${unit}`, value: (p) => p.speedMps !== null && p.speedMps > 0 ? (unit === "mi" ? 1609.344 : 1000) / p.speedMps : null, format: chartTime, inverted: true, average: leg.avgSpeedMps != null && leg.avgSpeedMps > 0 ? formatPace(null, null, unit, leg.avgSpeedMps) : undefined }
      : { key: "speed", label: "Speed", color: "#398cdb", unit: `${unit}/h`, value: (p) => p.speedMps !== null && p.speedMps >= 0 ? p.speedMps * (unit === "mi" ? 2.2369362921 : 3.6) : null, format: numeric(1), average: leg.avgSpeedMps != null ? formatSpeed(null, null, unit, leg.avgSpeedMps) : undefined },
    { key: "heartRate", label: "Heart rate", color: "#dc6b65", unit: "bpm", value: (p) => p.heartRate, format: numeric(), average: leg.avgHeartRate !== null ? `${Math.round(leg.avgHeartRate)} bpm` : undefined },
    { key: "power", label: "Power", color: "#547fb2", unit: "W", value: (p) => p.power, format: numeric(), average: leg.avgPower !== null ? `${Math.round(leg.avgPower)} W` : undefined },
  ];
  if (running) metrics.push({ key: "stride", label: "Stride length", color: "#2775bc", unit: "m", value: (p) => p.strideLengthMeters, format: numeric(2), dots: true });
  metrics.push({ key: "cadence", label: running ? "Run cadence" : "Cadence", color: "#d77b28", unit: running || leg.sport === "walking" ? "spm" : "rpm", value: (p) => p.cadenceRpm == null ? null : p.cadenceRpm * (running || leg.sport === "walking" ? 2 : 1), format: numeric(), dots: true });
  return metrics;
}

const usable = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);

function SensorChart({ points, metric, selected, onSelect }: { points: StreamPoint[]; metric: Metric; selected: number | null; onSelect: (index: number) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [width, setWidth] = useState(760);
  const chart = useRef<SVGSVGElement>(null);
  const id = useId();
  useEffect(() => {
    if (!chart.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(chart.current);
    return () => observer.disconnect();
  }, []);
  const values = points.map(metric.value).filter(usable);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const padding = Math.max((high - low) * 0.1, metric.key === "stride" ? 0.05 : metric.key === "pace" ? 10 : 1);
  const min = metric.key === "altitude" ? low - padding : Math.max(0, low - padding);
  const max = high + padding;
  const duration = Math.max(points.at(-1)?.offsetSeconds ?? 0, 1);
  const baseline = expanded ? 280 : 140;
  const x = (offset: number) => 55 + offset / duration * (width - 70);
  const y = (value: number) => metric.inverted ? 20 + (value - min) / (max - min) * (baseline - 20) : baseline - (value - min) / (max - min) * (baseline - 20);
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  for (const point of points) {
    const value = metric.value(point);
    if (!usable(value) || !point.timerRunning) {
      if (current.length) segments.push(current);
      current = [];
      continue;
    }
    current.push({ x: x(point.offsetSeconds), y: y(value) });
  }
  if (current.length) segments.push(current);
  const selectedPoint = selected === null ? null : points[selected];
  const selectedValue = selectedPoint ? metric.value(selectedPoint) : null;
  return (
    <section className={`sensor-chart${expanded ? " sensor-chart--expanded" : ""}`} aria-labelledby={id}>
      <div className="sensor-chart-head">
        <span className="sensor-line-key" style={{ background: metric.color }} />
        <h3 id={id}>{metric.label} <small>{metric.unit}</small></h3>
        <span className="sensor-chart-reading">{selectedPoint ? `${usable(selectedValue) && selectedPoint.timerRunning ? metric.format(selectedValue) : "—"} ${metric.unit}` : metric.average ? `Avg ${metric.average}` : `${metric.format(low)}–${metric.format(high)} ${metric.unit}`}</span>
        <button className="icon-button" type="button" aria-label={`${expanded ? "Collapse" : "Expand"} ${metric.label.toLowerCase()} chart`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}</button>
      </div>
      <svg ref={chart} viewBox={`0 0 ${width} ${baseline + 35}`} role="img" aria-label={`${metric.label} over elapsed time; ${metric.format(low)} to ${metric.format(high)} ${metric.unit}`} preserveAspectRatio="none" onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const offset = Math.max(0, Math.min(1, ((event.clientX - rect.left) / rect.width * width - 55) / (width - 70))) * duration;
        let nearest = 0;
        points.forEach((point, index) => { if (Math.abs(point.offsetSeconds - offset) < Math.abs(points[nearest].offsetSeconds - offset)) nearest = index; });
        onSelect(nearest);
      }}>
        {[0, 0.5, 1].map((fraction) => {
          const value = min + (max - min) * fraction;
          return <g key={fraction}><line x1="55" y1={y(value)} x2={width - 15} y2={y(value)} className="chart-gridline" /><text x="44" y={y(value) + 4} textAnchor="end" className="sensor-tick">{metric.format(value)}</text></g>;
        })}
        {segments.map((segment, index) => {
          const coordinates = segment.map((p) => `${p.x},${p.y}`).join(" ");
          return <g key={index}>{!metric.dots && segment.length > 1 && <polygon points={`${segment[0].x},${baseline} ${coordinates} ${segment.at(-1)!.x},${baseline}`} fill={metric.color} opacity="0.16" />}{segment.length > 1 && <polyline points={coordinates} fill="none" stroke={metric.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />}{(metric.dots || segment.length === 1) && segment.map((p, dot) => <circle key={dot} cx={p.x} cy={p.y} r="2.2" fill={metric.color} />)}</g>;
        })}
        {selectedPoint && <line x1={x(selectedPoint.offsetSeconds)} x2={x(selectedPoint.offsetSeconds)} y1="15" y2={baseline + 5} className="sensor-cursor" />}
        {(width < 420 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((fraction) => <text key={fraction} x={x(duration * fraction)} y={baseline + 26} textAnchor={fraction === 0 ? "start" : fraction === 1 ? "end" : "middle"} className="sensor-tick">{chartTime(duration * fraction)}</text>)}
      </svg>
    </section>
  );
}

export function ActivityCharts({ leg }: { leg: ActivityLeg }) {
  const { unit } = useDistanceUnit();
  const [selected, setSelected] = useState<number | null>(null);
  const id = useId();
  const metrics = chartMetrics(leg, unit).filter((metric) => leg.stream.some((point) => usable(metric.value(point))));
  return (
    <div className="activity-charts">
      {metrics.length > 0 ? <>
        <div className="sensor-inspector"><label htmlFor={id}>Inspect readings <output>{selected === null ? "Move over a chart or use the slider" : chartTime(leg.stream[selected]?.offsetSeconds ?? 0)}</output></label><input id={id} type="range" min="0" max={leg.stream.length - 1} value={selected ?? 0} onChange={(event) => setSelected(Number(event.target.value))} aria-valuetext={chartTime(leg.stream[selected ?? 0]?.offsetSeconds ?? 0)} /></div>
        {metrics.map((metric) => <SensorChart key={metric.key} points={leg.stream} metric={metric} selected={selected} onSelect={setSelected} />)}
      </> : <p className="input-help">No sensor samples were recorded for this session.</p>}
      {leg.sport === "running" && <p className="sensor-availability">Charts show available FIT readings. Performance condition is not exposed by the supported FIT profile or Garmin Personal API.</p>}
    </div>
  );
}
