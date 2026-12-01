import { demoDataSource } from "./demo-data-source";
import { httpDataSource } from "./http-data-source";

const queryDemo = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "1";
export const isDemoMode = import.meta.env.VITE_DATA_MODE === "demo" || queryDemo;
export const dataSource = isDemoMode ? demoDataSource : httpDataSource;

