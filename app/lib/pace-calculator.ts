import type { DistanceUnit } from "./types";

export const paceUnitKilometers: Record<DistanceUnit, number> = { km: 1, mi: 1.609344 };

export const calculatorRaces = [
  { label: "5K", meters: 5000 },
  { label: "10K", meters: 10000 },
  { label: "10 mile", meters: 16093.44 },
  { label: "Half Marathon", meters: 21097.5 },
  { label: "Marathon", meters: 42195 },
  { label: "50K", meters: 50000 },
];

export function parseCalculatorPace(minutes: string, seconds: string): number | null {
  if (!/^\d+$/.test(minutes) || !/^\d+$/.test(seconds)) return null;
  const min = Number(minutes);
  const sec = Number(seconds);
  if (min > 999 || sec > 59 || min * 60 + sec <= 0) return null;
  return min * 60 + sec;
}

export function formatCalculatorTime(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = String(total % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remaining}` : `${minutes}:${remaining}`;
}

export function calculatorFinishSeconds(meters: number, secondsPerKm: number): number {
  return meters / 1000 * secondsPerKm;
}

export function calculatorPaceColumns(secondsPerKm: number, unit: DistanceUnit) {
  const secondsPerUnit = secondsPerKm * paceUnitKilometers[unit];
  return [-60, -30, 0, 30, 60]
    .filter((offset) => secondsPerUnit + offset > 0)
    .map((offset) => ({ offset, secondsPerUnit: secondsPerUnit + offset, secondsPerKm: (secondsPerUnit + offset) / paceUnitKilometers[unit] }));
}

export function calculatorDistances(unit: DistanceUnit, allSplits: boolean) {
  const distances = new Map(calculatorRaces.map((race) => [race.meters, { ...race, race: true }]));
  if (allSplits) {
    const step = paceUnitKilometers[unit] * 1000;
    const count = unit === "km" ? 50 : 31;
    for (let distance = 1; distance <= count; distance++) {
      const meters = Math.round(distance * step * 1000) / 1000;
      if (!distances.has(meters)) distances.set(meters, { label: `${distance} ${unit}`, meters, race: false });
    }
  }
  return [...distances.values()].sort((left, right) => left.meters - right.meters);
}
