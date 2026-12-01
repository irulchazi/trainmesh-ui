import { createContext, useContext, useState, type ReactNode } from "react";
import type { DistanceUnit } from "./types";

const UNIT_KEY = "trainmesh-distance-unit";
const UnitContext = createContext<{ unit: DistanceUnit; setUnit: (unit: DistanceUnit) => void }>({
  unit: "km",
  setUnit: () => undefined,
});

export function useDistanceUnit() {
  return useContext(UnitContext);
}

export function UnitProvider({ children }: { children: ReactNode }) {
  const [unit, setUnit] = useState<DistanceUnit>(() => {
    if (typeof window === "undefined") return "km";
    try {
      return window.localStorage.getItem(UNIT_KEY) === "mi" ? "mi" : "km";
    } catch {
      return "km";
    }
  });

  function changeUnit(nextUnit: DistanceUnit) {
    setUnit(nextUnit);
    try {
      window.localStorage.setItem(UNIT_KEY, nextUnit);
    } catch {
      // Keep the in-memory preference for this session.
    }
  }

  return <UnitContext.Provider value={{ unit, setUnit: changeUnit }}>{children}</UnitContext.Provider>;
}
