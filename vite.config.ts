import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [reactRouter()],
  // The demo and live test servers run together and must not overwrite each other's dependency cache.
  cacheDir: `node_modules/.vite/${process.env.VITE_DATA_MODE === "demo" ? "demo" : "live"}`,
  optimizeDeps: {
    include: ["react-dom/client", "react-router/dom", "leaflet", "maplibre-gl", "@maplibre/maplibre-gl-leaflet"],
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
});
