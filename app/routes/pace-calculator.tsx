import { ArrowRight, Calculator, Flag, Info, Timer } from "lucide-react";
import { useState, type FormEvent } from "react";
import { PageIntro, SectionTitle } from "../components/ui";
import {
  calculatorDistances,
  calculatorFinishSeconds,
  calculatorPaceColumns,
  calculatorRaces,
  formatCalculatorTime,
  paceUnitKilometers,
  parseCalculatorPace,
} from "../lib/pace-calculator";
import { useDistanceUnit } from "../lib/unit-context";
import type { DistanceUnit } from "../lib/types";

export function meta() { return [{ title: "Pace Calculator · TrainMesh" }]; }

function paceFields(seconds: number) {
  const rounded = Math.max(1, Math.round(seconds));
  return { minutes: String(Math.floor(rounded / 60)), seconds: String(rounded % 60).padStart(2, "0") };
}

export default function PaceCalculator() {
  const { unit, setUnit } = useDistanceUnit();
  const [pace, setPace] = useState(330);
  const [draft, setDraft] = useState<{ minutes: string; seconds: string; unit: DistanceUnit }>(() => ({ ...paceFields(330), unit: "km" }));
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [allSplits, setAllSplits] = useState(false);
  const draftSeconds = parseCalculatorPace(draft.minutes, draft.seconds);
  const fields = draft.unit === unit || draftSeconds === null ? draft : paceFields(draftSeconds / paceUnitKilometers[draft.unit] * paceUnitKilometers[unit]);
  const columns = calculatorPaceColumns(pace, unit);
  const distances = calculatorDistances(unit, allSplits);
  const paceLabel = `${formatCalculatorTime(pace * paceUnitKilometers[unit])} /${unit}`;
  const summaryRaces = calculatorRaces.filter((race) => [5000, 10000, 21097.5, 42195].includes(race.meters));

  function updateField(field: "minutes" | "seconds", value: string) {
    setDraft({ minutes: fields.minutes, seconds: fields.seconds, [field]: value, unit });
    setError("");
  }

  function selectUnit(next: DistanceUnit) {
    setUnit(next);
    setError("");
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftSeconds === null) {
      setError("Enter a pace greater than zero, with 0–999 minutes and 0–59 seconds.");
      setAnnouncement("");
      return;
    }
    const nextPace = draftSeconds / paceUnitKilometers[draft.unit];
    setPace(nextPace);
    setError("");
    setAnnouncement(`Finish times calculated at ${formatCalculatorTime(nextPace * paceUnitKilometers[unit])} per ${unit === "km" ? "kilometer" : "mile"}.`);
  }

  return <div className="page-stack performance-page pace-page">
    <PageIntro eyebrow="PERFORMANCE" title="Running Pace Calculator" description="Find your pace. Picture your finish." />
    <div className="pace-overview">
      <section className="surface-card pace-input-card" aria-labelledby="pace-input-title">
        <span className="pace-section-label"><Calculator size={18} aria-hidden="true" />PLAN YOUR RUN</span>
        <h2 id="pace-input-title">Set your expected pace</h2>
        <p>Enter your pace to see finish times for popular race distances.</p>
        <form onSubmit={calculate} noValidate>
          <div className="pace-fields">
            <label htmlFor="pace-minutes">Minutes<input id="pace-minutes" type="number" inputMode="numeric" min="0" max="999" step="1" required value={fields.minutes} onChange={(event) => updateField("minutes", event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? "pace-error" : undefined} /></label>
            <span className="pace-colon" aria-hidden="true">:</span>
            <label htmlFor="pace-seconds">Seconds<input id="pace-seconds" type="number" inputMode="numeric" min="0" max="59" step="1" required value={fields.seconds} onChange={(event) => updateField("seconds", event.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? "pace-error" : undefined} /></label>
          </div>
          <fieldset className="pace-unit-field"><legend>Pace unit</legend><div className="pace-unit-options">
            <label><input type="radio" name="pace-unit" value="km" checked={unit === "km"} onChange={() => selectUnit("km")} /><span>min /km</span></label>
            <label><input type="radio" name="pace-unit" value="mi" checked={unit === "mi"} onChange={() => selectUnit("mi")} /><span>min /mi</span></label>
          </div></fieldset>
          {error && <p id="pace-error" className="form-error" role="alert">{error}</p>}
          <button className="button button--primary" type="submit">Calculate finish times<ArrowRight size={16} aria-hidden="true" /></button>
        </form>
        <p className="pace-conversion">Switch units to convert your pace automatically.</p>
      </section>
      <section className="surface-card pace-races" aria-labelledby="pace-races-title">
        <div className="pace-races-heading"><div><span className="pace-section-label"><Flag size={17} aria-hidden="true" />YOUR FINISH LINE</span><h2 id="pace-races-title">One pace. Four possibilities.</h2></div><span className="pace-current"><Timer size={14} aria-hidden="true" />{paceLabel}</span></div>
        <div className="pace-race-grid">{summaryRaces.map((race) => <article key={race.meters} aria-label={`${race.label} finish time`}>
          <h3>{race.label}</h3><strong>{formatCalculatorTime(calculatorFinishSeconds(race.meters, pace))}</strong><span>{(race.meters / (paceUnitKilometers[unit] * 1000)).toLocaleString("en-US", { maximumFractionDigits: 2 })} {unit}</span>
        </article>)}</div>
        <p className="pace-assumption"><Info size={15} aria-hidden="true" />Times assume a steady pace from start to finish.</p>
      </section>
    </div>
    <p className="sr-only" role="status">{announcement}</p>
    <section className="surface-card pace-comparison" aria-labelledby="pace-comparison-title">
      <SectionTitle id="pace-comparison-title" title="Estimated finish times" subtitle={`Compare your ${paceLabel} pace with faster and slower options.`} action={<label className="pace-splits-toggle"><input type="checkbox" checked={allSplits} onChange={(event) => setAllSplits(event.target.checked)} />Show all splits</label>} />
      {/* Keyboard focus lets users scroll the comparison without a pointer. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="pace-table-scroll" role="region" aria-label="Finish time comparison table" tabIndex={0}>
        <table className="pace-table">
          <caption className="sr-only">Finish times at your selected pace and up to 60 seconds faster or slower per {unit === "km" ? "kilometer" : "mile"}. Times are hours, minutes and seconds, rounded to the nearest second.</caption>
          <thead><tr><th scope="col">Distance</th>{columns.map((column) => <th scope="col" key={column.offset} className={column.offset === 0 ? "pace-selected-column" : undefined}><span>{column.offset === 0 ? "Your pace" : `${Math.abs(column.offset)}s ${column.offset < 0 ? "faster" : "slower"}`}</span>{" "}<strong>{formatCalculatorTime(column.secondsPerUnit)}<small> /{unit}</small></strong></th>)}</tr></thead>
          <tbody>{distances.map((distance) => <tr key={distance.meters} className={distance.race ? "pace-race-row" : undefined}>
            <th scope="row">{distance.race && <Flag size={13} aria-hidden="true" />}{distance.label}</th>
            {columns.map((column) => <td key={column.offset} className={column.offset === 0 ? "pace-selected-column" : undefined}>{formatCalculatorTime(calculatorFinishSeconds(distance.meters, column.secondsPerKm))}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <div className="pace-table-footer"><span><i aria-hidden="true" />Your selected pace</span><p>{allSplits ? `Every ${unit === "km" ? "kilometer" : "mile"} through 50K, plus race distances.` : "5K, 10K, 10 mile, half marathon, marathon and 50K."}</p></div>
    </section>
    <details className="surface-card effort-method"><summary><Info size={17} aria-hidden="true" />How the pace calculator works</summary><div>
      <p>Finish time = pace × distance. For example, 5:00 per kilometer gives a 25:00 5K and a 50:00 10K. The highlighted column uses your calculated pace; neighboring columns compare paces 30 and 60 seconds faster or slower per kilometer or mile. Only positive paces are shown.</p>
      <p>Half Marathon uses 21.0975 km, Marathon uses 42.195 km, and one mile is 1.609344 km. Calculations use the full distance and round finish times to the nearest second. Unit conversion preserves your calculated finish times; displayed paces are rounded to the nearest second.</p>
      <p>These are constant-pace calculations. Hills, weather, fatigue and stops can change your actual finish time.</p>
    </div></details>
  </div>;
}
