import type {
  Activity,
  ActivityEffort,
  PerformanceData,
  ActivityFilter,
  ActivityPage,
  CalendarData,
  ChatReply,
  ChatStatus,
  AthleteSession,
  ConnectionStart,
  DashboardData,
  HallOfFameData,
  OverviewData,
  DuplicateCandidate,
  ImportJob,
  ImportPage,
  GarminSync,
  GarminSyncItemPage,
  ProviderConnection,
  TrainingDataSource,
  RacePredictionsData,
  RacePredictionSettings,
} from "./types";

interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function cookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  return document.cookie.split("; ").find((value) => value.startsWith(`${name}=`))?.split("=").slice(1).join("=");
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const method = init.method?.toUpperCase() ?? "GET";
  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const csrf = cookie("trainmesh_csrf");
    if (csrf) headers.set("X-CSRF-Token", decodeURIComponent(csrf));
  }
  const response = await fetch(`/api${path}`, { ...init, headers, credentials: "same-origin" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as ApiErrorBody;
    const error = new ApiError(response.status, body.error?.code ?? "request_failed", body.error?.message ?? "The request failed.");
    if (response.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") window.location.assign("/login");
    throw error;
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const httpDataSource: TrainingDataSource = {
  getRacePredictions: (signal) => request<RacePredictionsData>("/performance/race-predictions", { signal }),
  updateRacePredictionSettings: (settings) => request<RacePredictionSettings>("/performance/race-predictions/settings", { method: "PUT", body: JSON.stringify(settings) }),
  getPerformance: (signal) => request<PerformanceData>("/performance", { signal }),
  updatePerformanceSettings: (maxHeartRate) => request<{ maxHeartRate: number | null }>("/performance/settings", { method: "PUT", body: JSON.stringify({ maxHeartRate }) }),
  updateActivityExertion: (id, perceivedExertion) => request<ActivityEffort>(`/performance/activities/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ perceivedExertion }) }),
  getCalendar: (year, signal) => request<CalendarData>(`/calendar${year === undefined ? "" : `?year=${year}`}`, { signal }),
  getHallOfFame: (signal) => request<HallOfFameData>("/hall-of-fame", { signal }),
  getChatStatus: (signal) => request<ChatStatus>("/chat/status", { signal }),
  sendChatMessage: (messages, distanceUnit, signal) => request<ChatReply>("/chat/messages", { method: "POST", body: JSON.stringify({ messages, distanceUnit }), signal }),
  async listActivities(filter: ActivityFilter = { sport: "all", period: "all", query: "" }) {
    const params = new URLSearchParams();
    if (filter.sport !== "all") params.set("sport", filter.sport);
    params.set("period", filter.period);
    if (filter.query) params.set("query", filter.query);
    if (filter.cursor) params.set("cursor", filter.cursor);
    return request<ActivityPage>(`/activities?${params}`);
  },
  async getActivity(id) {
    try { return await request<Activity>(`/activities/${id}`); }
    catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
  },
  async deleteActivity(id) { await request(`/activities/${id}`, { method: "DELETE" }); },
  updateActivityTitle: (id, title) => request<Activity>(`/activities/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  getDashboard: () => request<DashboardData>("/dashboard"),
  getOverview(filter = { period: "month", sport: "all" }, signal) {
    const params = new URLSearchParams({ period: filter.period, sport: filter.sport });
    if (filter.period === "custom") {
      params.set("start", filter.start);
      params.set("end", filter.end);
    }
    return request<OverviewData>(`/dashboard/overview?${params}`, { signal });
  },
  getConnection: (providerId) => request<ProviderConnection>(`/connections/${providerId}`),
  saveGarminKey: (apiKey) => request<ProviderConnection>("/connections/garmin", { method: "PUT", body: JSON.stringify({ apiKey }) }),
  syncGarmin: () => request<GarminSync>("/connections/garmin/syncs", { method: "POST" }),
  getGarminSync: (id) => request<GarminSync>(`/connections/garmin/syncs/${encodeURIComponent(id)}`),
  getGarminSyncItems: (id, cursor) => request<GarminSyncItemPage>(`/connections/garmin/syncs/${encodeURIComponent(id)}/items${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`),
  async beginConnection(providerId): Promise<ConnectionStart> {
    return { kind: "unavailable", connection: await this.getConnection(providerId) };
  },
  async disconnect(providerId) { return request<ProviderConnection>(`/connections/${providerId}`, { method: "DELETE" }); },
  async listImports(cursor) { return request<ImportPage>(`/imports${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`); },
  async getImport(id) {
    try { return await request<ImportJob>(`/imports/${id}`); }
    catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
  },
  async createImport(file, _simulateFailure, timeZone) {
    const form = new FormData();
    form.append("file", file);
    if (timeZone) form.append("timeZone", timeZone);
    return request<ImportJob>("/imports", { method: "POST", body: form });
  },
  retryImport: (id) => request<ImportJob>(`/imports/${id}/retry`, { method: "POST" }),
  async deleteImport(id) { await request(`/imports/${id}`, { method: "DELETE" }); },
  listDuplicates: () => request<DuplicateCandidate[]>("/duplicates"),
  async resolveDuplicate(id, action) { await request(`/duplicates/${id}/resolve`, { method: "POST", body: JSON.stringify({ action }) }); },
  getSession: () => request<AthleteSession>("/auth/session"),
  login: (email, password) => request<AthleteSession>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  async logout() { await request("/auth/logout", { method: "POST" }); },
};
