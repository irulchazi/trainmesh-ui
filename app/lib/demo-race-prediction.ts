import { getDemoActivities } from "./activities";
import { addEffortDays } from "./performance";
import { raceDistances } from "./race-prediction";
import type { RacePrediction, RacePredictionsData, RacePredictionSettings, RaceReference } from "./types";

const KEY = "trainmesh-demo-race-prediction-v1";
let memory: RacePredictionSettings = { reference: null, weeklyDistanceMeters: null };

function validSettings(value: unknown, today: string): value is RacePredictionSettings {
  if (!value || typeof value !== "object" || !("reference" in value) || !("weeklyDistanceMeters" in value)) return false;
  const weekly = value.weeklyDistanceMeters;
  if (weekly !== null && (typeof weekly !== "number" || !Number.isFinite(weekly) || weekly < 0)) return false;
  const ref = value.reference;
  if (ref === null) return true;
  if (!ref || typeof ref !== "object" || !("distanceMeters" in ref) || !("elapsedSeconds" in ref) || !("raceDate" in ref)) return false;
  return raceDistances.some((race) => race.distanceMeters === ref.distanceMeters)
    && typeof ref.elapsedSeconds === "number" && Number.isFinite(ref.elapsedSeconds) && ref.elapsedSeconds > 0
    && raceDistances.every((race) => Number.isFinite(ref.elapsedSeconds as number * (race.distanceMeters / Number(ref.distanceMeters)) ** 1.07))
    && typeof ref.raceDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ref.raceDate)
    && Number.isFinite(Date.parse(`${ref.raceDate}T12:00:00Z`))
    && new Date(`${ref.raceDate}T12:00:00Z`).toISOString().slice(0, 10) === ref.raceDate && ref.raceDate <= today;
}

function read(today: string): RacePredictionSettings {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (validSettings(value, today)) memory = value;
  } catch { /* Keep preview preferences in memory when storage is unavailable. */ }
  return structuredClone(memory);
}

// Illustrative demo calculations only. Live predictions always come from the API.
export function getDemoRacePredictions(today: string): RacePredictionsData {
  const settings = read(today);
  const windowStart = addEffortDays(today, -89);
  const candidates: RaceReference[] = getDemoActivities(new Date(`${today}T12:00:00Z`))
    .filter((run) => run.sport === "running" && run.localDate >= windowStart && run.localDate <= today && !run.title.includes("Trail"))
    .flatMap((run) => raceDistances.filter((race) => run.distanceMeters !== null && run.distanceMeters >= race.distanceMeters && run.elapsedSeconds !== null && run.elapsedSeconds > 0)
      .map((race) => ({ distanceMeters: race.distanceMeters, elapsedSeconds: run.elapsedSeconds! * race.distanceMeters / run.distanceMeters!, raceDate: run.localDate, source: "automatic" as const, activityId: run.id, activityTitle: run.title })));
  candidates.sort((a, b) => a.elapsedSeconds * (10000 / a.distanceMeters) ** 1.07 - b.elapsedSeconds * (10000 / b.distanceMeters) ** 1.07 || b.raceDate.localeCompare(a.raceDate) || a.activityId!.localeCompare(b.activityId!) || a.distanceMeters - b.distanceMeters);
  const reference: RaceReference | null = settings.reference ? { ...settings.reference, source: "manual", activityId: null, activityTitle: null } : candidates[0] ?? null;
  const weekly = settings.weeklyDistanceMeters;
  const predictions: RacePrediction[] = raceDistances.map(({ label, distanceMeters }) => {
    const baseline = reference ? reference.elapsedSeconds * (distanceMeters / reference.distanceMeters) ** 1.07 : null;
    const same = reference?.distanceMeters === distanceMeters;
    const adjusted = !same && distanceMeters === 42195 && baseline !== null && weekly !== null
      ? 42195 / (0.16018617 + 0.83076202 * (42195 / baseline) + 0.06423826 * (weekly / 1609.344 / 10)) : null;
    return { label, distanceMeters, predictedSeconds: adjusted ?? baseline, baselineSeconds: baseline,
      method: reference ? same ? "reference" : adjusted !== null ? "vickers_vertosick_model1" : "riegel" : null,
      note: reference && distanceMeters === 42195 && !same && adjusted === null ? "Riegel baseline; mileage adjustment unavailable." : null };
  });
  return { today, windowStart, settings, reference, referenceStale: reference !== null && reference.raceDate < windowStart,
    recordedWeeklyDistanceMeters: null, weeklyDistanceMeters: weekly, mileageSource: weekly === null ? null : "manual",
    mileageUnavailableReason: "Sample history does not cover eight complete weeks. Enter weekly mileage to preview the marathon adjustment.", predictions,
    unavailableReason: reference ? null : "No qualifying recorded effort in the last 90 days. Enter a race result or import a run with a recorded 5K or longer effort." };
}

export function setDemoRaceSettings(settings: RacePredictionSettings, today: string): RacePredictionSettings {
  if (!validSettings(settings, today)) throw new Error("Enter a supported distance, positive finish time, nonfuture race date and nonnegative weekly distance.");
  memory = structuredClone(settings);
  try { localStorage.setItem(KEY, JSON.stringify(memory)); }
  catch { /* Keep preview preferences in memory when storage is unavailable. */ }
  return structuredClone(memory);
}

export function resetDemoRacePredictions() {
  memory = { reference: null, weeklyDistanceMeters: null };
  try { localStorage.removeItem(KEY); } catch { /* In-memory preview. */ }
}
