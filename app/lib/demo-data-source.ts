import { buildDashboard, getDemoActivities } from "./activities";
import type { ActivityFilter, ImportJob, ProviderConnection, TrainingDataSource } from "./types";
import { filterActivities } from "./activities";
import { buildOverviewData, dashboardToday } from "./dashboard";
import { demoPersonalBests } from "./personal-bests";
import { getDemoEffort, getDemoPerformance, resetDemoPerformance, setDemoExertion, setDemoMaximum } from "./demo-performance";
import { getDemoRacePredictions, resetDemoRacePredictions, setDemoRaceSettings } from "./demo-race-prediction";

const STORAGE_KEY = "trainmesh-demo-state-v1";
const IMPORT_DELAY_MS = 1800;

interface StoredImport extends ImportJob {
  simulateFailure: boolean;
}

interface DemoState {
  connections: Record<string, ProviderConnection>;
  imports: StoredImport[];
}

let memoryState: DemoState = { connections: {}, imports: [] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isConnection(value: unknown): value is ProviderConnection {
  if (!isRecord(value)) return false;
  return typeof value.providerId === "string"
    && ["connected", "disconnected", "unavailable"].includes(String(value.status));
}

function isStoredImport(value: unknown): value is StoredImport {
  if (!isRecord(value)) return false;
  return typeof value.id === "string"
    && typeof value.fileName === "string"
    && typeof value.sizeBytes === "number"
    && Number.isFinite(value.sizeBytes)
    && value.sizeBytes >= 0
    && typeof value.createdAt === "string"
    && !Number.isNaN(Date.parse(value.createdAt))
    && ["queued", "processing", "complete", "failed", "deleting"].includes(String(value.status))
    && typeof value.simulateFailure === "boolean";
}

function readState(): DemoState {
  if (typeof window === "undefined") return memoryState;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return memoryState;
    const parsed: unknown = JSON.parse(stored);
    if (!isRecord(parsed)) return memoryState;
    const connections = isRecord(parsed.connections)
      ? Object.fromEntries(
          Object.entries(parsed.connections).filter((entry): entry is [string, ProviderConnection] => isConnection(entry[1])),
        )
      : {};
    return {
      connections,
      imports: Array.isArray(parsed.imports) ? parsed.imports.filter(isStoredImport) : [],
    };
  } catch {
    return memoryState;
  }
}

function writeState(state: DemoState): void {
  memoryState = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Demo mode still works for the current tab when storage is unavailable.
  }
}

const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export function validateFitFile(file: Pick<File, "name" | "size">): string | null {
  if (!/\.fit$/i.test(file.name)) return "Choose a Garmin .fit activity file.";
  if (file.size === 0) return "This file is empty. Choose a FIT file with activity data.";
  return null;
}

function finalizeImports(state: DemoState): DemoState {
  const now = Date.now();
  let changed = false;
  const imports = state.imports.map((job) => {
    if (job.status !== "processing" || now - new Date(job.createdAt).getTime() < IMPORT_DELAY_MS) return job;
    changed = true;
    return job.simulateFailure
      ? { ...job, status: "failed" as const, errorMessage: "Demo import failed. No file was uploaded or processed." }
      : { ...job, status: "complete" as const };
  });
  if (!changed) return state;
  const updated = { ...state, imports };
  writeState(updated);
  return updated;
}

function publicImport(job: StoredImport): ImportJob {
  return {
    id: job.id,
    fileName: job.fileName,
    sizeBytes: job.sizeBytes,
    createdAt: job.createdAt,
    status: job.status,
    errorMessage: job.errorMessage,
  };
}

export const demoDataSource: TrainingDataSource & { reset(): void } = {
  async getRacePredictions() { const session = await this.getSession(); return getDemoRacePredictions(dashboardToday(session.athlete.timeZone)); },
  async updateRacePredictionSettings(settings) { const session = await this.getSession(); return setDemoRaceSettings(settings, dashboardToday(session.athlete.timeZone)); },
  async getPerformance() { const session = await this.getSession(); return getDemoPerformance(dashboardToday(session.athlete.timeZone)); },
  async updatePerformanceSettings(value) { return setDemoMaximum(value); },
  async updateActivityExertion(id, value) { return setDemoExertion(id, value); },
  async getCalendar(year) {
    const session = await this.getSession();
    const today = dashboardToday(session.athlete.timeZone);
    const selectedYear = year ?? Number(today.slice(0, 4));
    return {
      today,
      year: selectedYear,
      activities: getDemoActivities().filter((activity) => Number(activity.localDate.slice(0, 4)) === selectedYear)
        .map(({ id, title, sport, startedAt, localDate, timeZone, activeSeconds, distanceMeters }) => ({ id, title, sport, startedAt, localDate, timeZone, activeSeconds, distanceMeters })),
    };
  },
  async listActivities(filter: ActivityFilter = { sport: "all", period: "all", query: "" }) {
    const activities = filterActivities(getDemoActivities(), filter);
    return {
      items: activities,
      total: activities.length,
      sports: ["cycling", "running"],
      nextCursor: null,
    };
  },
  async getActivity(id) {
    const activity = getDemoActivities().find((activity) => activity.id === id);
    return activity ? { ...activity, effort: getDemoEffort(id) } : null;
  },
  async deleteActivity() {},
  async updateActivityTitle(id, title) {
    const activity = await this.getActivity(id);
    if (!activity) throw new Error("Activity not found.");
    return { ...activity, title };
  },
  async getDashboard() {
    return buildDashboard(getDemoActivities());
  },
  async getHallOfFame() {
    return demoPersonalBests(getDemoActivities());
  },
  async getOverview(filter) {
    const session = await this.getSession();
    return buildOverviewData(getDemoActivities(), dashboardToday(session.athlete.timeZone), filter);
  },
  async getConnection(providerId) {
    return readState().connections[providerId] ?? { providerId, status: "disconnected" };
  },
  async saveGarminKey() { throw new Error("Personal API keys are not accepted in demo mode."); },
  async syncGarmin() { throw new Error("Garmin synchronization is not available in demo mode."); },
  async getGarminSync() { throw new Error("Garmin synchronization is not available in demo mode."); },
  async getGarminSyncItems() { return { items: [], nextCursor: null }; },
  async beginConnection(providerId) {
    await wait(650);
    const state = readState();
    const connection: ProviderConnection = {
      providerId,
      status: "connected",
      connectedAt: new Date().toISOString(),
      lastSyncAt: new Date().toISOString(),
    };
    writeState({ ...state, connections: { ...state.connections, [providerId]: connection } });
    return { kind: "demo-connected", connection };
  },
  async disconnect(providerId) {
    const state = readState();
    const connection: ProviderConnection = { providerId, status: "disconnected" };
    writeState({ ...state, connections: { ...state.connections, [providerId]: connection } });
    return connection;
  },
  async listImports() {
    return { items: finalizeImports(readState()).imports.map(publicImport), nextCursor: null };
  },
  async getImport(id) {
    return finalizeImports(readState()).imports.map(publicImport).find((job) => job.id === id) ?? null;
  },
  async createImport(file, simulateFailure = false) {
    const error = validateFitFile(file);
    if (error) throw new Error(error);
    const state = readState();
    const job: StoredImport = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      fileName: file.name,
      sizeBytes: file.size,
      createdAt: new Date().toISOString(),
      status: "processing",
      simulateFailure,
    };
    writeState({ ...state, imports: [job, ...state.imports].slice(0, 12) });
    return publicImport(job);
  },
  async retryImport(id) {
    const job = finalizeImports(readState()).imports.find((item) => item.id === id);
    if (!job) throw new Error("Import not found.");
    const retried: StoredImport = { ...job, status: "processing", errorMessage: undefined, simulateFailure: false, createdAt: new Date().toISOString() };
    const state = readState();
    writeState({ ...state, imports: state.imports.map((item) => item.id === id ? retried : item) });
    return publicImport(retried);
  },
  async deleteImport(id) {
    const state = readState();
    writeState({ ...state, imports: state.imports.filter((item) => item.id !== id) });
  },
  async listDuplicates() { return []; },
  async resolveDuplicate() {},
  async getSession() {
    return { athlete: { id: "demo", email: "demo@trainmesh.local", displayName: "Demo athlete", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, expiresAt: new Date(Date.now() + 86_400_000).toISOString() };
  },
  async login() { return this.getSession(); },
  async logout() {},
  async getChatStatus() {
    return { configured: false, provider: "gemini", providerLabel: "Gemini", model: null, message: "AI chat is available in your live workspace. Demo mode does not send messages." };
  },
  async sendChatMessage() { throw new Error("AI chat is unavailable in demo mode."); },
  reset() {
    resetDemoPerformance();
    resetDemoRacePredictions();
    writeState({ connections: {}, imports: [] });
  },
};
