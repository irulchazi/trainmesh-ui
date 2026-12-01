import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as L from "leaflet";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MapStyleControl } from "../app/components/map-style-control";
import { createOpenFreeMapLayer } from "../app/lib/openfreemap-layer";

vi.mock("../app/lib/openfreemap-layer", () => ({ createOpenFreeMapLayer: vi.fn() }));

let map: L.Map;
let container: HTMLDivElement;

function mockVectorLayer() {
  class VectorLayer extends L.Layer {
    onAdd() { return this; }
    onRemove() { return this; }
  }
  const layer = new VectorLayer();
  return { layer: Object.assign(layer, { getMaplibreMap: () => layer }) as unknown as ReturnType<typeof createOpenFreeMapLayer>, events: layer };
}

beforeEach(() => {
  localStorage.clear();
  vi.mocked(createOpenFreeMapLayer).mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  map = L.map(container).setView([-6.2, 106.8], 14);
});
afterEach(() => {
  cleanup();
  map.remove();
  container.remove();
  vi.restoreAllMocks();
});

describe("activity map style control", () => {
  it("defaults to the original tiles, switches only the background, and remembers the choice", async () => {
    const { layer } = mockVectorLayer();
    vi.mocked(createOpenFreeMapLayer).mockReturnValue(layer);
    const first = render(<MapStyleControl map={map} />);
    const picker = screen.getByRole("combobox", { name: "Map style" });
    expect(picker).toHaveValue("standard");
    await waitFor(() => expect(container.querySelector(".leaflet-tile-container")).toBeInTheDocument());
    expect(createOpenFreeMapLayer).not.toHaveBeenCalled();
    const center = map.getCenter();
    const zoom = map.getZoom();
    fireEvent.change(picker, { target: { value: "positron" } });
    await waitFor(() => expect(map.hasLayer(layer)).toBe(true));
    expect(container.querySelector(".leaflet-tile-container")).not.toBeInTheDocument();
    expect(map.getCenter()).toEqual(center);
    expect(map.getZoom()).toBe(zoom);
    expect(localStorage.getItem("trainmesh-map-style")).toBe("positron");
    first.unmount();
    expect(map.hasLayer(layer)).toBe(false);
    render(<MapStyleControl map={map} />);
    expect(screen.getByRole("combobox", { name: "Map style" })).toHaveValue("positron");
    await waitFor(() => expect(map.hasLayer(layer)).toBe(true));
  });

  it("recovers from a failed style and ignores errors from a removed background", async () => {
    const { layer, events } = mockVectorLayer();
    vi.mocked(createOpenFreeMapLayer).mockReturnValue(layer);
    render(<MapStyleControl map={map} />);
    const picker = screen.getByRole("combobox", { name: "Map style" });
    fireEvent.change(picker, { target: { value: "dark" } });
    await waitFor(() => expect(map.hasLayer(layer)).toBe(true));
    act(() => { events.fire("error"); });
    expect(screen.getByRole("status")).toHaveTextContent("Your recorded route is still displayed");
    fireEvent.change(picker, { target: { value: "standard" } });
    await waitFor(() => expect(container.querySelector(".leaflet-tile-container")).toBeInTheDocument());
    act(() => { events.fire("error"); });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(map.hasLayer(layer)).toBe(false);
  });

  it("keeps switching usable if vector initialization or browser storage fails", async () => {
    localStorage.setItem("trainmesh-map-style", "unknown-style");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage blocked"); });
    vi.mocked(createOpenFreeMapLayer).mockImplementation(() => { throw new Error("WebGL unavailable"); });
    render(<MapStyleControl map={map} />);
    const picker = screen.getByRole("combobox", { name: "Map style" });
    expect(picker).toHaveValue("standard");
    fireEvent.change(picker, { target: { value: "liberty" } });
    expect(await screen.findByRole("status")).toHaveTextContent("Choose another map style");
    fireEvent.change(picker, { target: { value: "standard" } });
    await waitFor(() => expect(container.querySelector(".leaflet-tile-container")).toBeInTheDocument());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("does not add a background after the control has unmounted", async () => {
    localStorage.setItem("trainmesh-map-style", "positron");
    const view = render(<MapStyleControl map={map} />);
    view.unmount();
    await act(async () => {});
    expect(createOpenFreeMapLayer).not.toHaveBeenCalled();
  });
});
