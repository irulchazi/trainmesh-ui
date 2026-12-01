import type { Activity, ActivityFilter, DashboardData, RoutePoint, Sport, StreamPoint, WeeklyPoint } from "./types";
import { dashboardToday } from "./dashboard";

interface Seed {
  id: string;
  daysAgo: number;
  hour: number;
  title: string;
  sport: Sport;
  distanceMeters: number;
  durationSeconds: number;
  elevationMeters: number;
  avgHeartRate: number;
  avgPower?: number;
  device: string;
}

const seeds: Seed[] = [
  { id: "run-01", daysAgo: 0, hour: 6, title: "Morning tempo run", sport: "running", distanceMeters: 10420, durationSeconds: 3180, elevationMeters: 82, avgHeartRate: 156, device: "Forerunner 965" },
  { id: "ride-01", daysAgo: 2, hour: 7, title: "Coastal endurance ride", sport: "cycling", distanceMeters: 58300, durationSeconds: 7800, elevationMeters: 620, avgHeartRate: 135, avgPower: 184, device: "Edge 840" },
  { id: "run-02", daysAgo: 4, hour: 6, title: "Easy aerobic miles", sport: "running", distanceMeters: 8110, durationSeconds: 2910, elevationMeters: 54, avgHeartRate: 139, device: "Forerunner 965" },
  { id: "run-03", daysAgo: 6, hour: 6, title: "Long run · riverside", sport: "running", distanceMeters: 21640, durationSeconds: 7140, elevationMeters: 145, avgHeartRate: 147, device: "Forerunner 965" },
  { id: "ride-02", daysAgo: 8, hour: 16, title: "After-work spin", sport: "cycling", distanceMeters: 32600, durationSeconds: 4200, elevationMeters: 188, avgHeartRate: 129, avgPower: 162, device: "Edge 840" },
  { id: "run-04", daysAgo: 10, hour: 6, title: "Track intervals", sport: "running", distanceMeters: 9200, durationSeconds: 2990, elevationMeters: 22, avgHeartRate: 163, device: "Forerunner 965" },
  { id: "run-05", daysAgo: 13, hour: 7, title: "Steady Sunday run", sport: "running", distanceMeters: 16940, durationSeconds: 5580, elevationMeters: 107, avgHeartRate: 145, device: "Forerunner 965" },
  { id: "ride-03", daysAgo: 15, hour: 7, title: "Rolling hills ride", sport: "cycling", distanceMeters: 70400, durationSeconds: 9450, elevationMeters: 840, avgHeartRate: 141, avgPower: 198, device: "Edge 840" },
  { id: "run-06", daysAgo: 18, hour: 6, title: "Recovery jog", sport: "running", distanceMeters: 6200, durationSeconds: 2390, elevationMeters: 36, avgHeartRate: 132, device: "Forerunner 965" },
  { id: "run-07", daysAgo: 21, hour: 6, title: "Progression run", sport: "running", distanceMeters: 12300, durationSeconds: 3830, elevationMeters: 75, avgHeartRate: 151, device: "Forerunner 965" },
  { id: "ride-04", daysAgo: 24, hour: 7, title: "Saturday group ride", sport: "cycling", distanceMeters: 81200, durationSeconds: 10800, elevationMeters: 930, avgHeartRate: 143, avgPower: 205, device: "Edge 840" },
  { id: "run-08", daysAgo: 28, hour: 6, title: "Easy morning run", sport: "running", distanceMeters: 7900, durationSeconds: 2820, elevationMeters: 49, avgHeartRate: 137, device: "Forerunner 965" },
  { id: "run-09", daysAgo: 31, hour: 6, title: "Threshold repeats", sport: "running", distanceMeters: 11100, durationSeconds: 3470, elevationMeters: 63, avgHeartRate: 159, device: "Forerunner 965" },
  { id: "ride-05", daysAgo: 33, hour: 7, title: "Base building ride", sport: "cycling", distanceMeters: 55200, durationSeconds: 7260, elevationMeters: 470, avgHeartRate: 133, avgPower: 174, device: "Edge 840" },
  { id: "run-10", daysAgo: 35, hour: 7, title: "Trail long run", sport: "running", distanceMeters: 18700, durationSeconds: 6900, elevationMeters: 510, avgHeartRate: 149, device: "Forerunner 965" },
  { id: "run-11", daysAgo: 36, hour: 6, title: "Short easy run", sport: "running", distanceMeters: 5800, durationSeconds: 2180, elevationMeters: 34, avgHeartRate: 136, device: "Forerunner 965" },
];

function dateDaysAgo(daysAgo: number, hour: number, now: Date): string {
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
}

function createStream(seed: Seed): StreamPoint[] {
  const durationMinutes = seed.durationSeconds / 60;
  return Array.from({ length: 25 }, (_, index) => {
    const pulse = Math.sin(index * 0.92) * 5 + Math.sin(index * 0.27) * 4;
    const warmup = index < 4 ? (4 - index) * 3 : 0;
    return {
      offsetSeconds: Math.round((durationMinutes * index * 60) / 24),
      heartRate: Math.round(seed.avgHeartRate + pulse - warmup),
      power: seed.avgPower ? Math.round(seed.avgPower + Math.sin(index * 1.1) * 18 + Math.cos(index * 0.42) * 13) : null,
      speedMps: seed.distanceMeters / seed.durationSeconds * (1 + Math.sin(index * 0.8) * 0.08),
      altitudeMeters: 25 + Math.sin(index * 0.4) * 8,
      cadenceRpm: (seed.sport === "running" ? 78 : 85) + Math.sin(index * 0.7) * 4,
      strideLengthMeters: seed.sport === "running" ? 0.85 + Math.sin(index * 0.8) * 0.08 : null,
      timerRunning: true,
    };
  });
}

// Deliberately synthetic geometry, labeled as illustrative in the map card.
function createSampleRoute(seed: Seed): RoutePoint[] {
  return Array.from({ length: 121 }, (_, index) => {
    const angle = index / 120 * Math.PI * 2;
    return {
      latitude: -6.2185 + Math.sin(angle) * 0.0045,
      longitude: 106.8025 + Math.cos(angle) * 0.0035,
      offsetSeconds: seed.durationSeconds * index / 120,
      speedMps: (seed.sport === "cycling" ? 6 : 2.5) + Math.sin(angle * 3) * 0.8,
    };
  });
}

export function getDemoActivities(now = new Date()): Activity[] {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return seeds.map((seed) => {
    const startedAt = dateDaysAgo(seed.daysAgo, seed.hour, now);
    const laps = Array.from({ length: 5 }, (_, index) => ({
      number: index + 1,
      distanceMeters: Math.round(seed.distanceMeters / 5),
      elapsedSeconds: Math.round((seed.durationSeconds / 5) * (1 + (index - 2) * 0.025)),
      activeSeconds: Math.round((seed.durationSeconds / 5) * (1 + (index - 2) * 0.025)),
      avgHeartRate: seed.avgHeartRate + index - 2,
    }));
    const stream = createStream(seed);
    return {
      id: seed.id,
      title: seed.title,
      sport: seed.sport,
      subSport: "generic",
      startedAt,
      localDate: dashboardToday(timeZone, new Date(startedAt)),
      timeZone,
      elapsedSeconds: seed.durationSeconds,
      activeSeconds: seed.durationSeconds,
      movingSeconds: null,
      distanceMeters: seed.distanceMeters,
      elevationMeters: seed.elevationMeters,
      avgHeartRate: seed.avgHeartRate,
      avgPower: seed.avgPower ?? null,
      device: seed.device,
      legCount: 1,
      sourceCount: 1,
      legs: [{
        id: `${seed.id}-leg-1`,
        position: 0,
        sport: seed.sport,
        subSport: "generic",
        startedAt,
        elapsedSeconds: seed.durationSeconds,
        activeSeconds: seed.durationSeconds,
        movingSeconds: null,
        distanceMeters: seed.distanceMeters,
        elevationMeters: seed.elevationMeters,
        avgHeartRate: seed.avgHeartRate,
        avgPower: seed.avgPower ?? null,
        laps,
        stream,
        routeSegments: [createSampleRoute(seed)],
      }],
    };
  });
}

function mondayStart(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}

export function buildDashboard(activities: Activity[], now = new Date()): DashboardData {
  const thisMonday = mondayStart(now);
  const trend: WeeklyPoint[] = Array.from({ length: 6 }, (_, index) => {
    const weekStart = new Date(thisMonday);
    weekStart.setDate(weekStart.getDate() - (5 - index) * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    const sessions = activities.filter((activity) => {
      const date = new Date(activity.startedAt);
      return date >= weekStart && date < weekEnd;
    });
    return {
      weekStart: weekStart.toISOString(),
      label: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(weekStart),
      distanceMeters: sessions.reduce((total, activity) => total + (activity.distanceMeters ?? 0), 0),
      durationSeconds: sessions.reduce((total, activity) => total + (activity.activeSeconds ?? 0), 0),
      sessions: sessions.length,
      ascentMeters: sessions.reduce((total, activity) => total + (activity.elevationMeters ?? 0), 0),
      distanceComplete: true,
      durationComplete: true,
      ascentComplete: true,
    };
  });
  return {
    current: trend[5],
    previous: trend[4],
    trend,
    recent: [...activities].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5),
    activityCount: activities.length,
  };
}

export function filterActivities(activities: Activity[], filter: ActivityFilter, now = new Date()): Activity[] {
  const threshold = new Date(now);
  threshold.setHours(0, 0, 0, 0);
  const days = filter.period === "7d" ? 7 : filter.period === "30d" ? 30 : filter.period === "90d" ? 90 : null;
  if (days !== null) threshold.setDate(threshold.getDate() - (days - 1));
  const query = filter.query.trim().toLowerCase();
  return activities
    .filter((activity) => filter.sport === "all" || activity.sport === filter.sport)
    .filter((activity) => days === null || new Date(activity.startedAt) >= threshold)
    .filter((activity) => !query || `${activity.title} ${activity.sport} ${activity.device}`.toLowerCase().includes(query))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
