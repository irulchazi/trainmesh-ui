import type { RaceDistance, RacePrediction } from "./types";

export const raceDistances: { label: string; distanceMeters: RaceDistance }[] = [
  { label: "5K", distanceMeters: 5000 },
  { label: "10K", distanceMeters: 10000 },
  { label: "Half Marathon", distanceMeters: 21097.5 },
  { label: "Marathon", distanceMeters: 42195 },
];

export const predictionMethods: Record<NonNullable<RacePrediction["method"]>, string> = {
  reference: "Reference performance",
  riegel: "Riegel estimate",
  vickers_vertosick_model1: "Mileage-adjusted estimate",
};

export function parseRaceTime(value: string): number | null {
  if (!/^\d+(?::\d{1,2})?:\d{2}$/.test(value)) return null;
  const parts = value.split(":").map(Number);
  if (parts.at(-1)! >= 60 || (parts.length === 3 && parts[1] >= 60)) return null;
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
