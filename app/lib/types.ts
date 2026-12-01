export type Sport = string;
export type DistanceUnit = "km" | "mi";

export interface Lap {
  number: number;
  distanceMeters: number | null;
  elapsedSeconds: number | null;
  activeSeconds: number | null;
  avgHeartRate: number | null;
}

export interface StreamPoint {
  offsetSeconds: number;
  heartRate: number | null;
  power: number | null;
  speedMps: number | null;
  altitudeMeters: number | null;
  cadenceRpm?: number | null;
  strideLengthMeters?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  timerRunning: boolean;
}

export interface RoutePoint {
  latitude: number;
  longitude: number;
  offsetSeconds: number;
  speedMps: number | null;
}

export interface ActivityLeg {
  id: string;
  position: number;
  sport: Sport;
  subSport: string | null;
  startedAt: string;
  elapsedSeconds: number | null;
  activeSeconds: number | null;
  movingSeconds: number | null;
  distanceMeters: number | null;
  elevationMeters: number | null;
  avgHeartRate: number | null;
  avgPower: number | null;
  laps: Lap[];
  avgSpeedMps?: number | null;
  stream: StreamPoint[];
  routeSegments?: RoutePoint[][];
  provenance?: Record<string, string | null>;
}

export interface ActivitySummary {
  id: string;
  title: string;
  sport: Sport;
  subSport: string | null;
  startedAt: string;
  localDate: string;
  timeZone: string;
  elapsedSeconds: number | null;
  activeSeconds: number | null;
  movingSeconds: number | null;
  distanceMeters: number | null;
  elevationMeters: number | null;
  avgHeartRate: number | null;
  avgPower: number | null;
  device: string | null;
  avgSpeedMps?: number | null;
  legCount: number;
  sourceCount: number;
  sourceOrigins?: string[];
  detailLevel?: "full" | "summary";
}

export interface Activity extends ActivitySummary {
  calories?: number | null;
  effort?: ActivityEffort | null;
  legs: ActivityLeg[];
  provenance?: Record<string, string | null>;
}

export interface ActivityEffort {
  score: number | null;
  source: "heart_rate" | "average_heart_rate" | "perceived_exertion" | null;
  perceivedExertion: number | null;
}

export interface EffortActivity extends ActivityEffort {
  id: string;
  title: string;
  sport: string;
  localDate: string;
  activeSeconds: number | null;
}

export interface EffortWeek {
  weekStart: string;
  score: number;
  range: { lower: number; upper: number } | null;
  status: "below" | "within" | "above" | "building" | "incomplete";
  missingCount: number;
  days: { date: string; score: number | null; missingCount: number }[];
  activities: EffortActivity[];
}

export interface PerformanceData {
  today: string;
  maxHeartRate: number | null;
  weeks: EffortWeek[];
}

export type RaceDistance = 5000 | 10000 | 21097.5 | 42195;

export interface RaceReferenceInput {
  distanceMeters: RaceDistance;
  elapsedSeconds: number;
  raceDate: string;
}

export interface RacePredictionSettings {
  reference: RaceReferenceInput | null;
  weeklyDistanceMeters: number | null;
}

export interface RaceReference extends RaceReferenceInput {
  source: "automatic" | "manual";
  activityId: string | null;
  activityTitle: string | null;
}

export interface RacePrediction {
  label: string;
  distanceMeters: number;
  predictedSeconds: number | null;
  baselineSeconds: number | null;
  method: "reference" | "riegel" | "vickers_vertosick_model1" | null;
  note: string | null;
}

export interface RacePredictionsData {
  today: string;
  windowStart: string;
  settings: RacePredictionSettings;
  reference: RaceReference | null;
  referenceStale: boolean;
  recordedWeeklyDistanceMeters: number | null;
  weeklyDistanceMeters: number | null;
  mileageSource: "recorded" | "manual" | null;
  mileageUnavailableReason: string | null;
  predictions: RacePrediction[];
  unavailableReason: string | null;
}

export interface ActivityPage {
  items: ActivitySummary[];
  total: number;
  sports: string[];
  nextCursor: string | null;
}

export type CalendarActivity = Pick<ActivitySummary, "id" | "title" | "sport" | "startedAt" | "localDate" | "timeZone" | "activeSeconds" | "distanceMeters">;

export interface CalendarData {
  today: string;
  year: number;
  activities: CalendarActivity[];
}

export interface PersonalBest {
  activityId: string;
  activityTitle: string;
  startedAt: string;
  timeZone: string;
  elapsedSeconds: number;
  startOffsetSeconds: number;
  endOffsetSeconds: number;
}

export interface HallOfFameData {
  runningActivityCount: number;
  eligibleActivityCount: number;
  records: { label: string; distanceMeters: number; effort: PersonalBest | null }[];
}

export interface WeeklyPoint {
  weekStart: string;
  label: string;
  distanceMeters: number | null;
  durationSeconds: number | null;
  sessions: number;
  ascentMeters: number | null;
  distanceComplete: boolean;
  durationComplete: boolean;
  ascentComplete: boolean;
}

export interface DashboardData {
  current: WeeklyPoint;
  previous: WeeklyPoint;
  trend: WeeklyPoint[];
  recent: ActivitySummary[];
  activityCount: number;
}

export type DashboardPeriod = "week" | "month" | "year" | "custom";

export interface DashboardDateRange {
  start: string;
  end: string;
}

export type OverviewFilter = { sport: string } & (
  | { period: Exclude<DashboardPeriod, "custom"> }
  | ({ period: "custom" } & DashboardDateRange)
);

export type TrainingSummary = Omit<WeeklyPoint, "weekStart" | "label">;

export interface OverviewData {
  today: string;
  period: DashboardPeriod;
  sport: string;
  range: DashboardDateRange;
  chartRange: DashboardDateRange;
  current: TrainingSummary;
  previous: TrainingSummary;
  trend: (TrainingSummary & DashboardDateRange & { label: string })[];
  recent: ActivitySummary[];
  activityCount: number;
  sports: string[];
}

export type ConnectionStatus = "disconnected" | "connected" | "needs_key" | "unavailable";

export interface GarminSync {
  id: string;
  status: "queued" | "processing" | "complete" | "partial" | "failed" | "cancelled";
  discovered: number;
  imported: number;
  summaryOnly: number;
  unchanged: number;
  failed: number;
  skipped: number;
  discoveryComplete: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  nextAttemptAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GarminSyncItemPage {
  items: { id: string; externalId: string; title: string | null; status: string; errorCode: string | null; errorMessage: string | null }[];
  nextCursor: string | null;
}

export interface ProviderConnection {
  providerId: string;
  status: ConnectionStatus;
  available?: boolean;
  message?: string;
  connectedAt?: string | null;
  lastSyncAt?: string | null;
  hasKey?: boolean;
  nextSyncAt?: string | null;
  latestSync?: GarminSync | null;
}

export type ConnectionStart =
  | { kind: "demo-connected"; connection: ProviderConnection }
  | { kind: "oauth-redirect"; authorizationUrl: string }
  | { kind: "unavailable"; connection: ProviderConnection };

export type ImportStatus = "queued" | "processing" | "complete" | "failed" | "deleting";

export interface ImportJob {
  id: string;
  artifactId?: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  status: ImportStatus;
  errorCode?: string | null;
  errorMessage?: string | null;
  activityId?: string | null;
  duplicate?: boolean;
  timeZone?: string;
  timeZoneInferred?: boolean;
  origin?: string;
  mediaType?: string;
}

export interface ImportPage {
  items: ImportJob[];
  nextCursor: string | null;
}

export interface DuplicateCandidate {
  id: string;
  activity: ActivitySummary;
  candidate: ActivitySummary;
  evidence: Record<string, unknown>;
  status: string;
}

export interface AthleteSession {
  athlete: { id: string; email: string; displayName: string; timeZone: string };
  expiresAt: string;
}

export interface ActivityFilter {
  sport: Sport | "all";
  period: "7d" | "30d" | "90d" | "all";
  query: string;
  cursor?: string | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatStatus {
  configured: boolean;
  provider: string;
  providerLabel: string;
  model: string | null;
  message: string;
}

export interface ChatReply {
  message: ChatMessage;
  provider: string;
  model: string;
}

export interface TrainingDataSource {
  getRacePredictions(signal?: AbortSignal): Promise<RacePredictionsData>;
  updateRacePredictionSettings(settings: RacePredictionSettings): Promise<RacePredictionSettings>;
  getPerformance(signal?: AbortSignal): Promise<PerformanceData>;
  updatePerformanceSettings(maxHeartRate: number | null): Promise<{ maxHeartRate: number | null }>;
  updateActivityExertion(id: string, perceivedExertion: number | null): Promise<ActivityEffort>;
  getCalendar(year?: number, signal?: AbortSignal): Promise<CalendarData>;
  getHallOfFame(signal?: AbortSignal): Promise<HallOfFameData>;
  getChatStatus(signal?: AbortSignal): Promise<ChatStatus>;
  sendChatMessage(messages: ChatMessage[], distanceUnit: "km" | "mi", signal?: AbortSignal): Promise<ChatReply>;
  listActivities(filter?: ActivityFilter): Promise<ActivityPage>;
  getActivity(id: string): Promise<Activity | null>;
  updateActivityTitle(id: string, title: string): Promise<Activity>;
  deleteActivity(id: string): Promise<void>;
  getDashboard(): Promise<DashboardData>;
  getOverview(filter?: OverviewFilter, signal?: AbortSignal): Promise<OverviewData>;
  getConnection(providerId: string): Promise<ProviderConnection>;
  beginConnection(providerId: string): Promise<ConnectionStart>;
  saveGarminKey(apiKey: string): Promise<ProviderConnection>;
  syncGarmin(): Promise<GarminSync>;
  getGarminSync(id: string): Promise<GarminSync>;
  getGarminSyncItems(id: string, cursor?: string): Promise<GarminSyncItemPage>;
  disconnect(providerId: string): Promise<ProviderConnection>;
  listImports(cursor?: string): Promise<ImportPage>;
  getImport(id: string): Promise<ImportJob | null>;
  createImport(file: File, simulateFailure?: boolean, timeZone?: string): Promise<ImportJob>;
  retryImport(id: string): Promise<ImportJob>;
  deleteImport(id: string): Promise<void>;
  listDuplicates(): Promise<DuplicateCandidate[]>;
  resolveDuplicate(id: string, action: "link" | "keep_separate"): Promise<void>;
  getSession(): Promise<AthleteSession>;
  login(email: string, password: string): Promise<AthleteSession>;
  logout(): Promise<void>;
}
