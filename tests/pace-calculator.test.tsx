import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import PaceCalculator from "../app/routes/pace-calculator";
import { calculatorDistances, calculatorFinishSeconds, calculatorPaceColumns, formatCalculatorTime, parseCalculatorPace } from "../app/lib/pace-calculator";
import { UnitProvider } from "../app/lib/unit-context";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function renderCalculator() { return render(<UnitProvider><PaceCalculator /></UnitProvider>); }
function calculate(minutes: string, seconds: string) {
  fireEvent.change(screen.getByLabelText("Minutes"), { target: { value: minutes } });
  fireEvent.change(screen.getByLabelText("Seconds"), { target: { value: seconds } });
  fireEvent.click(screen.getByRole("button", { name: "Calculate finish times" }));
}

describe("pace calculations", () => {
  it("uses exact metric, mile, half-marathon and marathon distances", () => {
    expect(calculatorFinishSeconds(5000, 300)).toBe(1500);
    expect(formatCalculatorTime(calculatorFinishSeconds(21097.5, 300))).toBe("1:45:29");
    expect(formatCalculatorTime(calculatorFinishSeconds(42195, 300))).toBe("3:30:59");
    expect(calculatorFinishSeconds(16093.44, 600 / 1.609344)).toBeCloseTo(6000);
    expect(formatCalculatorTime(3599.6)).toBe("1:00:00");
    expect(formatCalculatorTime(59.6)).toBe("1:00");
  });

  it("rejects empty, negative, fractional, out-of-range and zero inputs", () => {
    for (const [minutes, seconds] of [["", "0"], ["5", ""], ["-1", "30"], ["1.5", "0"], ["5", "60"], ["0", "0"], ["1000", "0"], ["NaN", "0"]]) {
      expect(parseCalculatorPace(minutes, seconds)).toBeNull();
    }
    expect(parseCalculatorPace("0", "01")).toBe(1);
    expect(parseCalculatorPace("5", "30")).toBe(330);
  });

  it("keeps comparison paces positive and generates sorted splits without duplicate races", () => {
    expect(calculatorPaceColumns(30, "km").map((column) => column.secondsPerUnit)).toEqual([30, 60, 90]);
    expect(calculatorPaceColumns(1 / 1.609344, "km").some((column) => column.offset === 0)).toBe(true);
    for (const unit of ["km", "mi"] as const) {
      const distances = calculatorDistances(unit, true);
      expect(new Set(distances.map((distance) => distance.meters)).size).toBe(distances.length);
      expect(distances.at(-1)?.meters).toBe(50000);
      expect(distances.filter((distance) => distance.race)).toHaveLength(6);
      expect(distances.every((distance, index) => index === 0 || distance.meters > distances[index - 1].meters)).toBe(true);
    }
    expect(calculatorDistances("km", true).filter((distance) => distance.meters === 10000)).toHaveLength(1);
    expect(calculatorDistances("mi", true).filter((distance) => distance.meters === 16093.44)).toHaveLength(1);
  });
});

describe("Pace Calculator", () => {
  it("calculates race finishes and highlights the submitted pace in the comparison", () => {
    renderCalculator();
    calculate("5", "00");
    expect(screen.getByRole("article", { name: "5K finish time" })).toHaveTextContent("25:00");
    expect(screen.getByRole("article", { name: "Marathon finish time" })).toHaveTextContent("3:30:59");
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: /Your pace 5:00/ })).toHaveClass("pace-selected-column");
    const row = within(table).getByRole("rowheader", { name: "5K" }).closest("tr")!;
    expect(within(row).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["20:00", "22:30", "25:00", "27:30", "30:00"]);
  });

  it("preserves finish times across unit conversions and repeated calculation", () => {
    renderCalculator();
    calculate("5", "00");
    fireEvent.click(screen.getByRole("radio", { name: "min /mi" }));
    expect(screen.getByLabelText("Minutes")).toHaveValue(8);
    expect(screen.getByLabelText("Seconds")).toHaveValue(3);
    fireEvent.click(screen.getByRole("button", { name: "Calculate finish times" }));
    expect(screen.getByRole("article", { name: "Marathon finish time" })).toHaveTextContent("3:30:59");
    fireEvent.click(screen.getByRole("radio", { name: "min /km" }));
    expect(screen.getByLabelText("Minutes")).toHaveValue(5);
    expect(screen.getByLabelText("Seconds")).toHaveValue(0);
  });

  it("calculates a pace entered in miles and honors the stored unit", () => {
    localStorage.setItem("trainmesh-distance-unit", "mi");
    renderCalculator();
    expect(screen.getByRole("radio", { name: "min /mi" })).toBeChecked();
    const initialMarathon = screen.getByRole("article", { name: "Marathon finish time" }).textContent;
    fireEvent.click(screen.getByRole("button", { name: "Calculate finish times" }));
    expect(screen.getByRole("article", { name: "Marathon finish time" }).textContent).toBe(initialMarathon);
    calculate("10", "00");
    const row = within(screen.getByRole("table")).getByRole("rowheader", { name: "10 mile" }).closest("tr")!;
    expect(within(row).getByText("1:40:00")).toHaveClass("pace-selected-column");
  });

  it("keeps prior results when invalid and recovers after a valid pace", () => {
    renderCalculator();
    const previous = screen.getByRole("article", { name: "5K finish time" }).textContent;
    calculate("0", "00");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a pace greater than zero");
    expect(screen.getByLabelText("Minutes")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("article", { name: "5K finish time" }).textContent).toBe(previous);
    calculate("4", "30");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "5K finish time" })).toHaveTextContent("22:30");
  });

  it("expands the full split table in the selected unit", () => {
    renderCalculator();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("rowheader")).toHaveLength(6);
    fireEvent.click(screen.getByRole("checkbox", { name: "Show all splits" }));
    expect(within(table).getByRole("rowheader", { name: "1 km" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "min /mi" }));
    expect(within(table).getByRole("rowheader", { name: "1 mi" })).toBeInTheDocument();
    expect(within(table).queryByRole("rowheader", { name: "1 km" })).not.toBeInTheDocument();
  });
});
