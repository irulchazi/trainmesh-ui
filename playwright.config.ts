import { defineConfig, devices } from "@playwright/test";

const liveBaseURL = process.env.TRAINMESH_LIVE_BASE_URL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  retries: 0,
  reporter: "list",
  projects: liveBaseURL ? undefined : [
    { name: "demo", testIgnore: ["**/garmin-live.spec.ts", "**/chat-live.spec.ts", "**/hall-of-fame-live.spec.ts", "**/calendar-live.spec.ts", "**/performance-live.spec.ts", "**/race-prediction-live.spec.ts"] },
    { name: "garmin", testMatch: ["**/garmin-live.spec.ts", "**/chat-live.spec.ts", "**/hall-of-fame-live.spec.ts", "**/calendar-live.spec.ts", "**/performance-live.spec.ts", "**/race-prediction-live.spec.ts"], use: { baseURL: "http://127.0.0.1:4174" } },
  ],
  use: {
    baseURL: liveBaseURL ?? "http://127.0.0.1:4173",
    ...devices["Desktop Chrome"],
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: liveBaseURL ? undefined : [{
      command: "VITE_DATA_MODE=demo npm run dev -- --host 127.0.0.1 --port 4173",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    }, {
      command: "VITE_DATA_MODE=live npm run dev -- --host 127.0.0.1 --port 4174",
      url: "http://127.0.0.1:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    }],
});
