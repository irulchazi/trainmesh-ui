import { ArrowRight, ChevronLeft, ChevronRight, HeartPulse, Info, SlidersHorizontal, TrendingUp } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/performance";
import { PageIntro, SectionTitle, SportIcon } from "../components/ui";
import { EffortDailyBars, effortWeekLabel, RelativeEffortChart } from "../components/relative-effort-chart";
import { dataSource, isDemoMode } from "../lib/data-source";
import { effortDate, effortMessage, effortSources } from "../lib/performance";
import { formatDuration, sportLabel } from "../lib/format";

export function meta() { return [{ title: "Relative Effort · TrainMesh" }]; }
export async function clientLoader({ request }: Route.ClientLoaderArgs) { return dataSource.getPerformance(request.signal); }

export default function Performance({ loaderData }: Pick<Route.ComponentProps, "loaderData">) {
  const { weeks, today, maxHeartRate } = loaderData;
  const [params, setParams] = useSearchParams();
  const revalidator = useRevalidator();
  const [maximum, setMaximum] = useState(String(maxHeartRate ?? ""));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const requestedIndex = weeks.findIndex((week) => week.weekStart === params.get("week"));
  const selectedIndex = requestedIndex === -1 ? weeks.length - 1 : requestedIndex;
  const week = weeks[selectedIndex];
  const current = selectedIndex === weeks.length - 1;
  const insight = effortMessage(week, current);
  const scoredCount = week.activities.length - week.missingCount;

  function selectWeek(start: string) { setParams(start === weeks.at(-1)?.weekStart ? {} : { week: start }, { preventScrollReset: true }); }
  function previousWeek() { if (selectedIndex > 0) selectWeek(weeks[selectedIndex - 1].weekStart); }
  function nextWeek() { if (!current) selectWeek(weeks[selectedIndex + 1].weekStart); }
  function thisWeek() { selectWeek(weeks[weeks.length - 1].weekStart); }
  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      await dataSource.updatePerformanceSettings(Number(maximum));
      await revalidator.revalidate();
      setMessage("Heart-rate setting saved. Effort scores updated.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to save your setting."); }
    finally { setSaving(false); }
  }

  return <div className="page-stack performance-page">
    <PageIntro eyebrow="PERFORMANCE" title="Relative Effort" description="Understand your effort. Find your rhythm." />
    <div className="performance-layout">
      <section className="surface-card effort-summary" aria-labelledby="effort-heading">
        <div className="effort-card-heading"><span><TrendingUp size={19} aria-hidden="true" />RELATIVE EFFORT</span><a href="#effort-method" className="icon-button" aria-label="How Relative Effort works"><Info size={18} aria-hidden="true" /></a></div>
        <div className={`effort-insight effort-insight--${week.status}`} aria-live="polite"><h2 id="effort-heading">{insight.title}</h2><p>{insight.description}</p></div>
        <div className="effort-period"><div><span className="eyebrow">{current ? "THIS WEEK" : "SELECTED WEEK"}</span><p>{effortWeekLabel(week)}{current && <span className="effort-live">So far</span>}</p></div><div className="effort-week-controls"><button className="icon-button" type="button" disabled={selectedIndex === 0} onClick={previousWeek} aria-label="Previous week"><ChevronLeft size={17} aria-hidden="true" /></button><button className="icon-button" type="button" disabled={current} onClick={nextWeek} aria-label="Next week"><ChevronRight size={17} aria-hidden="true" /></button></div></div>
        <div className="effort-stats"><EffortDailyBars week={week} today={today} /><div><span>{week.missingCount ? "Scored effort" : "Score"}</span><strong>{week.score}<small>pts</small></strong></div><div><span>Suggested range</span><strong className="effort-range">{week.range ? `${week.range.lower}–${week.range.upper}` : "—"}</strong></div></div>
        <RelativeEffortChart weeks={weeks} selected={week.weekStart} onSelect={selectWeek} />
        <div className="effort-summary-footer"><span>{scoredCount} of {week.activities.length} {week.activities.length === 1 ? "activity" : "activities"} scored{week.missingCount > 0 && ` · ${week.missingCount} missing`}</span>{!current && <button type="button" className="text-link" onClick={thisWeek}>Back to this week<ArrowRight size={14} aria-hidden="true" /></button>}</div>
      </section>
      <aside className="effort-settings-stack">
        <section className="surface-card effort-settings" aria-labelledby="effort-settings-title"><span className="effort-setting-icon"><SlidersHorizontal size={21} aria-hidden="true" /></span><h2 id="effort-settings-title">Make it personal</h2><p>{maxHeartRate === null ? "Set your maximum heart rate to calculate effort from your recorded heart-rate data." : "Your heart-rate zones turn time and intensity into a score that’s relative to you."}</p><form onSubmit={saveSettings}><label htmlFor="max-heart-rate">Maximum heart rate</label><div className="effort-hr-input"><input id="max-heart-rate" type="number" min="100" max="240" step="1" required value={maximum} onChange={(event) => setMaximum(event.target.value)} aria-describedby="effort-hr-help" /><span>bpm</span></div><p id="effort-hr-help">Use your known max heart rate, between 100 and 240 bpm.</p><button className="button button--primary" type="submit" disabled={saving || !maximum}>{saving ? "Saving…" : "Save heart rate"}</button></form>{error && <p className="form-error" role="alert">{error}</p>}{message && <p className="effort-save-message" role="status">{message}</p>}{maxHeartRate !== null && <div className="effort-zones" aria-label="Heart-rate zones">{[0.5, 0.6, 0.7, 0.8, 0.9].map((threshold, index) => <span key={threshold} title={`Zone ${index + 1}: ${Math.ceil(maxHeartRate * threshold)} bpm and above`}><i style={{ opacity: 0.28 + index * 0.18 }} /><small>Z{index + 1}</small><strong>{Math.ceil(maxHeartRate * threshold)}+</strong></span>)}</div>}</section>
        <div className="effort-tip"><HeartPulse size={19} aria-hidden="true" /><div><strong>No heart-rate data?</strong><p>Open an activity and add how it felt on a 1–10 scale. Perceived exertion can power your effort score.</p></div></div>
      </aside>
    </div>
    <section className="surface-card effort-activities" aria-labelledby="effort-activities-title"><SectionTitle id="effort-activities-title" title={current ? "This week’s activities" : "Week’s activities"} subtitle={`${effortWeekLabel(week)} · All sports`} action={<Link className="text-link" to="/activities">View all<ArrowRight size={14} aria-hidden="true" /></Link>} />{week.activities.length ? <div className="effort-activity-list">{week.activities.map((activity) => <Link key={activity.id} to={`/activities/${activity.id}`} className="effort-activity"><SportIcon sport={activity.sport} /><div className="effort-activity-name"><strong>{activity.title}</strong><span>{effortDate(activity.localDate)} · {sportLabel(activity.sport)} · {formatDuration(activity.activeSeconds)}</span></div><div className="effort-activity-score"><strong>{activity.score === null ? "—" : activity.score}<small>{activity.score === null ? "Unscored" : "pts"}</small></strong><span>{activity.source ? effortSources[activity.source] : activity.activeSeconds === null || activity.activeSeconds <= 0 ? "Active duration unavailable" : "Add perceived exertion"}</span></div><ChevronRight size={17} aria-hidden="true" /></Link>)}</div> : <div className="effort-empty"><HeartPulse size={29} aria-hidden="true" /><h3>{current ? "A new week, a fresh start" : "No activities this week"}</h3><p>Your recorded activities will contribute to your weekly effort.</p><Link className="button button--outline" to="/sources">Connect Garmin or import a FIT file<ArrowRight size={15} aria-hidden="true" /></Link></div>}</section>
    <details id="effort-method" className="surface-card effort-method"><summary><Info size={17} aria-hidden="true" />How Relative Effort works</summary><div><p>Relative Effort combines duration and intensity into a training-load estimate across your sports. {isDemoMode ? "These are illustrative scores from sample activities. Demo imports do not calculate real effort." : "These are TrainMesh estimates; scores will differ from Strava."}</p><p><strong>Heart rate:</strong> active minutes in zones starting at 50%, 60%, 70%, 80% and 90% of your max heart rate earn 1, 2, 3, 4 and 5 points per minute. Below 50% earns zero. Original FIT samples are used when they cover at least 80% of every session. Pauses, missing readings and gaps over 15 seconds are excluded; a recorded average heart rate is the fallback.</p><p><strong>Perceived exertion:</strong> active minutes × your 1–10 rating ÷ 2. A saved rating takes priority over heart rate. All sports use the same intensity scale.</p><p><strong>Your range:</strong> 75–150% of the average score from the preceding three complete calendar weeks, including rest weeks. A range needs history reaching the start of those weeks, a positive average, and no unscored activities in the baseline. Current-week scores accumulate through today in your account’s time zone; activity dates use their recorded local date.</p><p>Missing duration or intensity stays unscored. The chart shows totals for scored activities, and incomplete weeks are flagged. Scores and ranges update after imports, edits, deletions or setting changes.</p><a className="text-link" href="https://support.strava.com/en-us/articles/15401794-what-is-relative-effort-on-strava" target="_blank" rel="noreferrer">Read the Strava reference<ArrowRight size={14} aria-hidden="true" /></a></div></details>
  </div>;
}

export function ErrorBoundary() {
  const revalidator = useRevalidator();
  function retry() { void revalidator.revalidate(); }
  return <div className="page-stack"><PageIntro eyebrow="PERFORMANCE" title="Relative Effort" description="Understand your effort. Find your rhythm." /><div className="surface-card effort-empty"><p role="alert">Unable to load your relative effort. Please try again.</p><button type="button" className="button button--primary" disabled={revalidator.state === "loading"} onClick={retry}>{revalidator.state === "loading" ? "Loading…" : "Try again"}</button></div></div>;
}
