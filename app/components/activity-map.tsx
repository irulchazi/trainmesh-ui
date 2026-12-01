import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Marker, Map as LeafletMap, Path } from "leaflet";
import { Pause, Play } from "lucide-react";
import { SectionTitle } from "./ui";
import { MapStyleControl } from "./map-style-control";
import type { Activity, RoutePoint } from "../lib/types";
import { createRouteInterpolator, replayDurationMs, speedColor, speedRange } from "../lib/route-map";
import { useDistanceUnit } from "../lib/unit-context";
import "leaflet/dist/leaflet.css";

class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p className="map-message" role="status">Unable to display this map. Reload the page to try again.</p> : this.props.children;
  }
}

function MapCanvas({ segments, duration, demo }: { segments: RoutePoint[][]; duration: number | null; demo: boolean }) {
  const { unit } = useDistanceUnit();
  const container = useRef<HTMLDivElement>(null);
  const marker = useRef<Marker | null>(null);
  const routePaths = useRef<{ layer: Path; speedColor: string }[]>([]);
  const elapsed = useRef(0);
  const [mapInstance, setMapInstance] = useState<LeafletMap | null>(null);
  const [failure, setFailure] = useState("");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [speedColors, setSpeedColors] = useState(false);
  const points = useMemo(() => segments.flat(), [segments]);
  const routePointAt = useMemo(() => createRouteInterpolator(segments), [segments]);
  const canPlay = segments.some((segment) => segment.length > 1 && segment.some((point) => point.latitude !== segment[0].latitude || point.longitude !== segment[0].longitude));
  const durationMs = replayDurationMs(duration, points.length);
  const ready = mapInstance !== null;

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    async function initialize() {
      const L = await import("leaflet");
      if (disposed || !container.current) return;
      const map = L.map(container.current, { scrollWheelZoom: false, preferCanvas: true });
      cleanup = () => { routePaths.current = []; map.remove(); };
      const [slow, fast] = speedRange(segments);
      for (const segment of segments) {
        const coordinates = segment.map((point): [number, number] => [point.latitude, point.longitude]);
        if (coordinates.length === 1) {
          const layer = L.circleMarker(coordinates[0], { radius: 5, color: "#2563eb", fillOpacity: 1 }).addTo(map);
          routePaths.current.push({ layer, speedColor: "#2563eb" });
          continue;
        }
        L.polyline(coordinates, { color: "#050505", weight: 10, opacity: 0.88, interactive: false }).addTo(map);
        for (let index = 1; index < segment.length; index++) {
          const color = speedColor(segment[index].speedMps, slow, fast);
          const layer = L.polyline([coordinates[index - 1], coordinates[index]], {
            color, weight: 6, opacity: 0.98, interactive: false,
          }).addTo(map);
          routePaths.current.push({ layer, speedColor: color });
        }
      }
      const first: [number, number] = [points[0].latitude, points[0].longitude];
      const last = points[points.length - 1];
      map.fitBounds(L.latLngBounds(points.map((point) => [point.latitude, point.longitude])), { padding: [36, 48], maxZoom: 16 });
      const overlapping = canPlay && map.latLngToLayerPoint(first).distanceTo(map.latLngToLayerPoint([last.latitude, last.longitude])) < 32;
      const icon = (finish: boolean) => L.divIcon({
        className: "activity-route-icon",
        html: `<span class="activity-route-pin ${finish ? "activity-route-pin--finish" : "activity-route-pin--start"}"><span></span></span>`,
        iconSize: [32, 42], iconAnchor: [overlapping ? (finish ? -2 : 34) : 16, 42], popupAnchor: [0, -40],
      });
      L.marker(first, { icon: icon(false), title: "Route start", alt: "Route start" }).bindPopup("Start").addTo(map);
      if (canPlay) {
        L.marker([last.latitude, last.longitude], { icon: icon(true), title: "Route finish", alt: "Route finish" }).bindPopup("Finish").addTo(map);
        // Keep playback off the route canvas so moving the marker never redraws route segments.
        const playhead = L.marker(routePointAt(elapsed.current / durationMs), {
          icon: L.divIcon({ className: "activity-route-playhead", iconSize: [16, 16], iconAnchor: [8, 8] }),
          interactive: false, keyboard: false, zIndexOffset: 1000,
        }).addTo(map);
        function positionPlayhead() {
          const element = playhead.getElement();
          if (!element) return;
          // Leaflet's usual marker position is rounded to whole pixels; retain subpixel movement.
          L.DomUtil.setPosition(element, map.project(playhead.getLatLng()).subtract(map.getPixelOrigin()));
        }
        playhead.getElement()?.setAttribute("aria-hidden", "true");
        playhead.on("move", positionPlayhead);
        map.on("zoom viewreset", positionPlayhead);
        positionPlayhead();
        marker.current = playhead;
      }
      const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
      observer.observe(container.current);
      cleanup = () => { observer.disconnect(); marker.current = null; routePaths.current = []; map.remove(); };
      setMapInstance(map);
    }
    void initialize().catch(() => { if (!disposed) setFailure("Unable to display this map. Reload the page to try again."); });
    return () => { disposed = true; cleanup?.(); };
  }, [segments, points, canPlay, durationMs, routePointAt]);

  useEffect(() => {
    if (!mapInstance || !container.current) return;
    const blue = getComputedStyle(container.current).getPropertyValue("--primary").trim() || "#183a74";
    for (const { layer, speedColor: color } of routePaths.current) {
      layer.setStyle({ color: speedColors ? color : blue });
    }
  }, [mapInstance, speedColors]);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    async function updateScale() {
      const L = await import("leaflet");
      if (disposed || !mapInstance) return;
      const scale = L.control.scale({ metric: unit === "km", imperial: unit === "mi", position: "bottomright" }).addTo(mapInstance);
      cleanup = () => { scale.remove(); };
    }
    void updateScale();
    return () => { disposed = true; cleanup?.(); };
  }, [mapInstance, unit]);

  useEffect(() => {
    if (!playing || !ready) return;
    if (elapsed.current >= durationMs) elapsed.current = 0;
    let frame = 0;
    let lastTime = performance.now();
    function step(now: number) {
      elapsed.current = Math.min(durationMs, elapsed.current + (now - lastTime) * speed);
      lastTime = now;
      marker.current?.setLatLng(routePointAt(elapsed.current / durationMs));
      if (elapsed.current >= durationMs) setPlaying(false);
      else frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, ready, speed, durationMs, routePointAt]);

  function togglePlayback() { setPlaying((value) => !value); }
  function toggleSpeedColors() { setSpeedColors((value) => !value); }
  function changeSpeed(event: React.MouseEvent<HTMLButtonElement>) { setSpeed(Number(event.currentTarget.value)); }

  return <>
    <div className="activity-map-frame">
      <div className="activity-map-viewport" ref={container} role="region" aria-label="Activity route map" />
      {!failure && mapInstance && <MapStyleControl map={mapInstance} />}
    </div>
    {failure && <p className="map-message" role="status">{failure}</p>}
    {!failure && <div className="activity-map-footer">
      <div className="route-playback" role="group" aria-label="Route playback">
        <button className="route-play-toggle" type="button" onClick={togglePlayback} disabled={!ready || !canPlay} aria-label={playing ? "Pause route" : "Play route"}>{playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
        {[1, 2, 4, 8].map((value) => <button type="button" key={value} value={value} onClick={changeSpeed} aria-label={`${value}× playback speed`} aria-pressed={speed === value} disabled={!ready || !canPlay}>{value}×</button>)}
      </div>
      <div className="route-color-controls">
        <button className="route-color-switch" type="button" role="switch" aria-checked={speedColors} onClick={toggleSpeedColors} disabled={!ready}>
          <span className="route-color-switch-track" aria-hidden="true"><span /></span>
          <span>Speed colors</span>
        </button>
        <div className={`route-speed-legend${speedColors ? "" : " route-speed-legend--disabled"}`} aria-label="Route color: blue is slower, red is faster" aria-hidden={!speedColors}><span>Slower</span><span className="route-speed-ramp" /><span>Faster</span></div>
      </div>
    </div>}
    {demo && <p className="input-help map-sample-note">Illustrative sample route. No recorded GPS data is used.</p>}
  </>;
}

export function ActivityMap({ activity, demo = false }: { activity: Activity; demo?: boolean }) {
  const segments = useMemo(() => activity.legs.flatMap((leg) => leg.routeSegments ?? []).filter((segment) => segment.length > 0), [activity.legs]);
  return <section className="surface-card activity-map-card" aria-label="Activity map">
    <SectionTitle title="Map" />
    {segments.length ? <MapBoundary key={activity.id}><MapCanvas key={activity.id} segments={segments} duration={activity.elapsedSeconds} demo={demo} /></MapBoundary> : <p className="map-empty">No GPS route available for this activity.</p>}
  </section>;
}
