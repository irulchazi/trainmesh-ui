import { ArrowRight, CalendarDays, Flag, Info, SlidersHorizontal, Timer } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/race-prediction";
import { PageIntro } from "../components/ui";
import { dataSource, isDemoMode } from "../lib/data-source";
import { formatDistance, formatPace } from "../lib/format";
import { effortDate } from "../lib/performance";
import { formatRecordTime } from "../lib/personal-bests";
import { parseRaceTime, predictionMethods, raceDistances } from "../lib/race-prediction";
import type { DistanceUnit, RaceDistance, RacePredictionSettings } from "../lib/types";
import { useDistanceUnit } from "../lib/unit-context";

export function meta() { return [{ title: "Race Prediction · TrainMesh" }]; }
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  return dataSource.getRacePredictions(request.signal);
}

function ReferenceForm({ settings, today, unit, saving, onSave }: {
  settings: RacePredictionSettings;
  today: string;
  unit: DistanceUnit;
  saving: boolean;
  onSave: (value: RacePredictionSettings, reset?: boolean) => Promise<void>;
}) {
  const [manual, setManual] = useState(settings.reference !== null);
  const [distance, setDistance] = useState<RaceDistance>(settings.reference?.distanceMeters ?? 10000);
  const [time, setTime] = useState(settings.reference ? formatRecordTime(settings.reference.elapsedSeconds) : "");
  const [date, setDate] = useState(settings.reference?.raceDate ?? today);
  const metersPerUnit = unit === "mi" ? 1609.344 : 1000;
  const [weekly, setWeekly] = useState(settings.weeklyDistanceMeters === null ? "" : String(Number((settings.weeklyDistanceMeters / metersPerUnit).toFixed(6))));
  const [validation, setValidation] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidation("");
    const seconds = parseRaceTime(time);
    if (manual && seconds === null) { setValidation("Enter a positive time as M:SS or H:MM:SS, such as 50:00."); return; }
    const weeklyMeters = weekly.trim() === "" ? null : Number(weekly) * metersPerUnit;
    if (weeklyMeters !== null && (!Number.isFinite(weeklyMeters) || weeklyMeters < 0)) { setValidation("Enter a nonnegative weekly distance or leave it blank."); return; }
    if (manual && (!date || date > today)) { setValidation("Choose a race date on or before today."); return; }
    void onSave({ reference: manual && seconds !== null ? { distanceMeters: distance, elapsedSeconds: seconds, raceDate: date } : null, weeklyDistanceMeters: weeklyMeters });
  }

  return <section className="surface-card race-settings" aria-labelledby="race-settings-title">
    <span className="effort-setting-icon"><SlidersHorizontal size={21} aria-hidden="true" /></span>
    <h2 id="race-settings-title">Make it representative</h2>
    <p>A recent race or sustained hard effort gives the most useful estimate. Your inputs are saved for future visits.</p>
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <label className="race-manual-toggle"><input type="checkbox" checked={manual} onChange={(event) => setManual(event.target.checked)} />Use a known race result</label>
        {manual ? <div className="race-reference-fields">
          <label htmlFor="race-distance">Race distance</label>
          <select id="race-distance" value={distance} onChange={(event) => setDistance(Number(event.target.value) as RaceDistance)}>{raceDistances.map((race) => <option value={race.distanceMeters} key={race.distanceMeters}>{race.label}</option>)}</select>
          <label htmlFor="race-time">Finish time</label>
          <input id="race-time" type="text" inputMode="text" placeholder="50:00" required value={time} onChange={(event) => setTime(event.target.value)} aria-describedby="race-time-help" />
          <p id="race-time-help">Elapsed time, including stops. Use M:SS or H:MM:SS.</p>
          <label htmlFor="race-date">Race date</label>
          <input id="race-date" type="date" required max={today} value={date} onChange={(event) => setDate(event.target.value)} />
        </div> : <p className="race-form-help">Automatic selection uses your strongest recorded effort from the last 90 days.</p>}
        <label htmlFor="race-weekly">Typical weekly distance ({unit}/week)</label>
        <input id="race-weekly" type="number" min="0" step="any" placeholder="Use recorded average" value={weekly} onChange={(event) => setWeekly(event.target.value)} aria-describedby="race-weekly-help" />
        <p id="race-weekly-help">Optional. Leave blank to use your recorded eight-week average. Used for marathon extrapolation.</p>
        <button className="button button--primary" type="submit">{saving ? "Saving…" : "Save prediction inputs"}</button>
        <button className="button button--outline" type="button" disabled={settings.reference === null && settings.weeklyDistanceMeters === null} onClick={() => { setValidation(""); void onSave({ reference: null, weeklyDistanceMeters: null }, true); }}>Use automatic</button>
      </fieldset>
    </form>
    {validation && <p className="form-error" role="alert">{validation}</p>}
  </section>;
}

export default function RacePrediction({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { unit } = useDistanceUnit();
  const revalidator = useRevalidator();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const { reference, predictions, settings } = loaderData;

  async function save(value: RacePredictionSettings, reset = false) {
    setSaving(true); setError(""); setMessage("");
    try {
      await dataSource.updateRacePredictionSettings(value);
      await revalidator.revalidate();
      setMessage(reset ? "Automatic selection restored. Saved overrides cleared." : "Prediction inputs saved. Estimates updated.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to save prediction inputs."); }
    finally { setSaving(false); }
  }

  return <div className="page-stack performance-page">
    <PageIntro eyebrow="PERFORMANCE" title="Race Prediction" description="Turn recent efforts into a race-day perspective." />
    <div className="race-layout">
        <section className="surface-card race-overview" aria-labelledby="race-heading">
          <div className="effort-card-heading"><span><Flag size={19} aria-hidden="true" />RACE PREDICTION</span><a href="#race-method" className="icon-button" aria-label="How race predictions work"><Info size={18} aria-hidden="true" /></a></div>
          <h2 id="race-heading">A finish line to aim for.</h2>
          <p>Estimates for a representative effort on a comparable road course. Hills, weather, pacing and endurance preparation can change your result.</p>
          {isDemoMode && <p className="race-demo-note">Demo estimates are illustrative. Automatic references use sample-run average pace; demo imports do not calculate real predictions.</p>}
          {reference ? <div className="race-reference" aria-label="Prediction reference">
            <span className="race-source-label">{reference.source === "manual" ? "SAVED RACE RESULT" : "TRAINING-BASED ESTIMATE · LAST 90 DAYS"}</span>
            <strong>{raceDistances.find((race) => race.distanceMeters === reference.distanceMeters)?.label} in {formatRecordTime(reference.elapsedSeconds)}</strong>
            <span><CalendarDays size={14} aria-hidden="true" />{effortDate(reference.raceDate, { month: "short", day: "numeric", year: "numeric" })}</span>
            {reference.activityId && <Link className="text-link" to={`/activities/${reference.activityId}`}>{reference.activityTitle}<ArrowRight size={14} aria-hidden="true" /></Link>}
            {loaderData.referenceStale && <p className="race-age-note">This saved reference is outside the last 90 days. Update it if your fitness has changed.</p>}
          </div> : <div className="race-empty"><h3>Start with a recent effort</h3><p>{loaderData.unavailableReason}</p><a className="text-link" href="#race-settings-title">Enter a race result<ArrowRight size={14} aria-hidden="true" /></a><Link className="text-link" to="/sources">Connect Garmin or import a FIT file<ArrowRight size={14} aria-hidden="true" /></Link></div>}
        </section>
      <aside className="race-settings-stack">
        <ReferenceForm key={`${JSON.stringify(settings)}-${unit}`} settings={settings} today={loaderData.today} unit={unit} saving={saving} onSave={save} />
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="effort-save-message" role="status">{message}</p>}
      </aside>
        <section className="race-grid" aria-label="Race predictions">
          {predictions.map((prediction) => <article className="surface-card race-card" key={prediction.distanceMeters} aria-label={`${prediction.label} prediction`}>
            <div className="race-card-heading"><Flag size={18} aria-hidden="true" /><span>{prediction.method === "reference" ? "REFERENCE" : "ESTIMATED FINISH"}</span></div>
            <h2>{prediction.label}</h2>
            <p className="race-distance">{formatDistance(prediction.distanceMeters, unit, 2)}</p>
            <p className="race-time">{prediction.predictedSeconds === null ? "—" : formatRecordTime(prediction.predictedSeconds)}</p>
            <p className="race-pace"><Timer size={14} aria-hidden="true" />{prediction.predictedSeconds === null ? "Add a reference to estimate" : formatPace(prediction.distanceMeters, prediction.predictedSeconds, unit)}</p>
            <p className="race-method-label">{prediction.method ? predictionMethods[prediction.method] : "Awaiting a reference"}</p>
            {prediction.note && <p className="race-card-note">{prediction.note}</p>}
            {prediction.method === "vickers_vertosick_model1" && prediction.baselineSeconds !== null && <details className="race-baseline"><summary>Compare Riegel baseline</summary><p>{formatRecordTime(prediction.baselineSeconds)} · {formatPace(prediction.distanceMeters, prediction.baselineSeconds, unit)}</p></details>}
          </article>)}
        </section>
        <section className="surface-card race-mileage" aria-labelledby="race-mileage-title"><h2 id="race-mileage-title">Marathon endurance context</h2>
          <p>{loaderData.weeklyDistanceMeters === null ? "Typical weekly distance unavailable" : `${formatDistance(loaderData.weeklyDistanceMeters, unit)} per week`}<span>{loaderData.mileageSource === "manual" ? "Saved mileage override" : loaderData.mileageSource === "recorded" ? "Recorded average · previous eight complete weeks" : "Enter typical weekly distance to enable the mileage adjustment."}</span></p>
          {loaderData.mileageSource !== "manual" && loaderData.mileageUnavailableReason && <p className="race-form-help">{loaderData.mileageUnavailableReason}</p>}
        </section>
    </div>
    <details id="race-method" className="surface-card effort-method"><summary><Info size={17} aria-hidden="true" />How race predictions work</summary><div>
      <p><strong>Reference selection:</strong> automatic estimates use the strongest recorded 5K, 10K, half-marathon or marathon segment in the last 90 days, including today. We compare Riegel-equivalent 10K times; ties favor the most recent effort. Explicit trail and indoor runs are excluded. Elapsed times include stops. Shorter 1K efforts and summary-only runs cannot supply a reference.</p>
      <p><strong>Riegel:</strong> reference time × (target distance ÷ reference distance)<sup>1.07</sup>. Matching distances retain the reference performance. Training segments may not be maximum efforts; automatic selection is a TrainMesh heuristic.</p>
      <p><strong>Marathon:</strong> when weekly mileage is available, we use Vickers–Vertosick Model 1, a published adjustment of Riegel velocity using typical weekly mileage. Otherwise the Riegel baseline remains visible. A marathon reference keeps its recorded time.</p>
      <p><strong>Mileage:</strong> the preceding eight complete Monday–Sunday weeks, including rest weeks. History must reach the start and running distances must be complete. Running legs count once. This recorded average is a proxy for typical training mileage; you can override it. Activity dates use recorded local dates; today uses your account’s time zone.</p>
      <p>Manual results and mileage override automatic inputs until cleared. Estimates recalculate when this page loads after imports, changes or deletions. These are model estimates; published study accuracy is not measured TrainMesh accuracy, and we do not show uncalibrated confidence ranges.</p>
      <p><a className="text-link" href="https://link.springer.com/article/10.1186/s13102-016-0052-y" target="_blank" rel="noreferrer">Read the marathon model study<ArrowRight size={14} aria-hidden="true" /></a></p>
      <p><a className="text-link" href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11495242/" target="_blank" rel="noreferrer">Read the methods review<ArrowRight size={14} aria-hidden="true" /></a></p>
    </div></details>
  </div>;
}

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  return <div className="page-stack performance-page"><PageIntro eyebrow="PERFORMANCE" title="Race Prediction" description="Turn recent efforts into a race-day perspective." /><div className="surface-card effort-empty"><p role="alert">Unable to load your race predictions. Please try again.</p><button type="button" className="button button--primary" disabled={revalidator.state === "loading"} onClick={() => { void revalidator.revalidate(); }}>{revalidator.state === "loading" ? "Loading…" : "Try again"}</button></div></div>;
}
