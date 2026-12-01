import { useEffect, useState, type ChangeEvent } from "react";
import type { Layer, Map as LeafletMap } from "leaflet";
import { ChevronDown, Layers } from "lucide-react";

const STYLE_KEY = "trainmesh-map-style";
const styles = [
  { id: "standard", label: "Standard Map" },
  { id: "positron", label: "Positron" },
  { id: "liberty", label: "Liberty" },
  { id: "dark", label: "Dark" },
] as const;
type MapStyle = typeof styles[number]["id"];

function isMapStyle(value: string | null): value is MapStyle {
  return styles.some((style) => style.id === value);
}

function savedStyle(): MapStyle {
  if (typeof window === "undefined") return "standard";
  try {
    const value = window.localStorage.getItem(STYLE_KEY);
    return isMapStyle(value) ? value : "standard";
  } catch {
    return "standard";
  }
}

export function MapStyleControl({ map }: { map: LeafletMap }) {
  const [style, setStyle] = useState<MapStyle>(savedStyle);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let disposed = false;
    let layer: Layer | undefined;
    const fail = () => { if (!disposed) setUnavailable(true); };

    async function loadBackground() {
      if (style === "standard") {
        const L = await import("leaflet");
        if (disposed) return;
        const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        });
        layer = tiles;
        tiles.on("tileerror", fail);
        tiles.addTo(map);
      } else {
        const { createOpenFreeMapLayer } = await import("../lib/openfreemap-layer");
        if (disposed) return;
        const vector = createOpenFreeMapLayer(style);
        layer = vector;
        vector.addTo(map);
        vector.getMaplibreMap().on("error", fail);
      }
    }

    void loadBackground().catch(fail);
    return () => {
      disposed = true;
      layer?.remove();
    };
  }, [map, style]);

  function changeStyle(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.currentTarget.value;
    if (!isMapStyle(value)) return;
    setUnavailable(false);
    setStyle(value);
    try {
      window.localStorage.setItem(STYLE_KEY, value);
    } catch {
      // The selection still works when browser storage is unavailable.
    }
  }

  return <>
    <label className="map-style-picker">
      <Layers size={16} aria-hidden="true" />
      <span className="sr-only">Map style</span>
      <select value={style} onChange={changeStyle}>
        {styles.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
    {unavailable && <p className="map-message" role="status">Map background is unavailable. Your recorded route is still displayed. Choose another map style to try again.</p>}
  </>;
}
