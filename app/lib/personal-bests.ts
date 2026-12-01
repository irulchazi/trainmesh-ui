import type { Activity, HallOfFameData } from "./types";

export function formatRecordTime(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remaining}` : `${minutes}:${remaining}`;
}

// Illustrative demo values only. Live records come from original FIT distance
// samples on the backend and are never extrapolated from an activity average.
export function demoPersonalBests(activities: Activity[]): HallOfFameData {
  const runs = activities.filter((activity) => activity.sport === "running");
  const distances = [
    { label: "1K", distanceMeters: 1000 },
    { label: "5K", distanceMeters: 5000 },
    { label: "10K", distanceMeters: 10000 },
    { label: "Half Marathon", distanceMeters: 21097.5 },
    { label: "Marathon", distanceMeters: 42195 },
  ];
  return {
    runningActivityCount: runs.length,
    eligibleActivityCount: runs.filter((run) => run.distanceMeters !== null && run.distanceMeters >= 1000 && run.elapsedSeconds !== null && run.elapsedSeconds > 0).length,
    records: distances.map((distance) => {
      const candidates = runs.filter((run) => run.distanceMeters !== null && run.distanceMeters >= distance.distanceMeters && run.elapsedSeconds !== null && run.elapsedSeconds > 0);
      candidates.sort((a, b) => a.elapsedSeconds! / a.distanceMeters! - b.elapsedSeconds! / b.distanceMeters!);
      const run = candidates[0];
      const duration = run ? run.elapsedSeconds! * distance.distanceMeters / run.distanceMeters! : 0;
      return { ...distance, effort: run ? {
        activityId: run.id, activityTitle: run.title, startedAt: run.startedAt, timeZone: run.timeZone,
        elapsedSeconds: duration, startOffsetSeconds: 0, endOffsetSeconds: duration,
      } : null };
    }),
  };
}
