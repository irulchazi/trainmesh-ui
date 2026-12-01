import { getDemoActivities } from "./activities";
import { averageEffort, demoPerformance } from "./performance";

const KEY = "trainmesh-demo-performance-v1";
let maximum: number | null = 190;
let exertions: Record<string, number> = {};

function read() {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!parsed || typeof parsed !== "object" || !("maxHeartRate" in parsed) || !("exertions" in parsed)) return;
    if (parsed.maxHeartRate === null || (typeof parsed.maxHeartRate === "number" && Number.isInteger(parsed.maxHeartRate) && parsed.maxHeartRate >= 100 && parsed.maxHeartRate <= 240)) maximum = parsed.maxHeartRate;
    if (parsed.exertions && typeof parsed.exertions === "object") exertions = Object.fromEntries(Object.entries(parsed.exertions).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isInteger(entry[1]) && entry[1] >= 1 && entry[1] <= 10));
  } catch { /* Demo preferences remain available in memory. */ }
}

function write() {
  try { localStorage.setItem(KEY, JSON.stringify({ maxHeartRate: maximum, exertions })); }
  catch { /* Demo preferences remain available in memory. */ }
}

export function getDemoPerformance(today: string) { read(); return demoPerformance(getDemoActivities(), today, maximum, exertions); }
export function getDemoEffort(id: string) {
  read();
  const activity = getDemoActivities().find((item) => item.id === id);
  if (!activity) throw new Error("Activity not found.");
  return averageEffort(activity, maximum, exertions[id] ?? null);
}
export function setDemoMaximum(value: number | null) {
  read();
  if (value !== null && (!Number.isInteger(value) || value < 100 || value > 240)) throw new Error("Use a max heart rate between 100 and 240 bpm.");
  maximum = value; write(); return { maxHeartRate: maximum };
}
export function setDemoExertion(id: string, value: number | null) {
  read(); getDemoEffort(id);
  if (value !== null && (!Number.isInteger(value) || value < 1 || value > 10)) throw new Error("Use perceived exertion from 1 to 10.");
  if (value === null) delete exertions[id]; else exertions[id] = value;
  write(); return getDemoEffort(id);
}
export function resetDemoPerformance() {
  maximum = 190; exertions = {};
  try { localStorage.removeItem(KEY); } catch { /* In-memory preview. */ }
}
