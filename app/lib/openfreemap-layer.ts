import { MaplibreGL } from "@maplibre/maplibre-gl-leaflet";
import { DomUtil, type Map as LeafletMap } from "leaflet";
import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl(workerUrl);

class OpenFreeMapLayer extends MaplibreGL {
  private leafletMap: LeafletMap | null = null;
  private transitionFrame: number | undefined;
  declare _zoomEnd: () => void;

  onAdd(map: LeafletMap) {
    this.leafletMap = map;
    return super.onAdd?.(map) ?? this;
  }

  onRemove(map: LeafletMap) {
    this.leafletMap = null;
    if (this.transitionFrame !== undefined) cancelAnimationFrame(this.transitionFrame);
    // Initialization can fail before the adapter creates its WebGL map.
    // Still let Leaflet remove this background so Standard Map remains usable.
    if (this.getMaplibreMap()) super.onRemove?.(map);
    else this.getContainer()?.remove();
    return this;
  }

  // The adapter's transition callback is not cancelled on removal. Guard and
  // cancel it here so switching styles or navigating during a resize is safe.
  _transitionEnd() {
    if (this.transitionFrame !== undefined) cancelAnimationFrame(this.transitionFrame);
    this.transitionFrame = requestAnimationFrame(() => {
      this.transitionFrame = undefined;
      const map = this.leafletMap;
      const gl = this.getMaplibreMap();
      if (!map || !gl) return;
      const size = this.getSize();
      const container = this.getContainer();
      container.style.width = `${size.x}px`;
      container.style.height = `${size.y}px`;
      const offset = map.latLngToContainerPoint(map.getBounds().getNorthWest());
      DomUtil.setTransform(gl.getCanvas(), offset, 1);
      gl.resize();
      const center = map.getCenter();
      gl.once("moveend", () => { if (this.leafletMap) this._zoomEnd(); });
      gl.jumpTo({ center: [center.lng, center.lat], zoom: map.getZoom() - 1 });
    });
  }
}

export function createOpenFreeMapLayer(style: "positron" | "liberty" | "dark") {
  return new OpenFreeMapLayer({
    style: `https://tiles.openfreemap.org/styles/${style}`,
    attributionControl: {
      customAttribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  });
}
