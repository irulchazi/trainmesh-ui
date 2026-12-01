import { ArrowLeft, CalendarDays, Clock3, Download, Flame, HeartPulse, Mountain, Pencil, Route, Trash2, Zap } from "lucide-react";
import { Link, useNavigate, useRevalidator } from "react-router";
import { useState, type FormEvent } from "react";
import type { Route as ActivityRoute } from "./+types/activity-detail";
import { SectionTitle, SportIcon } from "../components/ui";
import { ActivityCharts } from "../components/activity-charts";
import { ActivityMap } from "../components/activity-map";
import { ActivityEffortCard } from "../components/activity-effort";
import { dataSource, isDemoMode } from "../lib/data-source";
import { formatDate, formatDistance, formatDuration, formatPerformance, sportLabel, supportsPerformance } from "../lib/format";
import type { ActivityLeg } from "../lib/types";
import { useDistanceUnit } from "../lib/unit-context";
import { activitySourceLabel } from "../lib/providers";

export function meta() {
  return [{ title: "Activity detail · TrainMesh" }];
}

export async function clientLoader({ params }: ActivityRoute.ClientLoaderArgs) {
  const activity = await dataSource.getActivity(params.activityId);
  if (!activity) throw new Response("Activity not found", { status: 404 });
  return activity;
}

function LegDetail({ leg, index }: { leg: ActivityLeg; index: number }) {
  const { unit } = useDistanceUnit();
  const performance = supportsPerformance(leg.sport);
  return (
    <section className="surface-card leg-card" aria-label={`${sportLabel(leg.sport)} leg`}>
      <SectionTitle title={`${String(index + 1).padStart(2, "0")} · ${sportLabel(leg.sport)}`} subtitle={leg.subSport ? sportLabel(leg.subSport) : undefined} />
      <div className="leg-summary">
        <span><small>Distance</small><strong>{formatDistance(leg.distanceMeters, unit, 2)}</strong></span>
        <span><small>Active time</small><strong>{formatDuration(leg.activeSeconds)}</strong></span>
        {performance && <span><small>{leg.sport === "running" ? "Pace" : "Speed"}</small><strong>{formatPerformance(leg.sport, leg.distanceMeters, leg.activeSeconds, unit, leg.avgSpeedMps)}</strong></span>}
      </div>
      <ActivityCharts leg={leg} />
      {leg.laps.length > 0 && <div className="table-scroll"><table><thead><tr><th scope="col">Lap</th><th scope="col">Distance</th><th scope="col">Active time</th>{performance && <th scope="col">{leg.sport === "running" ? "Pace" : "Speed"}</th>}<th scope="col">Avg HR</th></tr></thead><tbody>{leg.laps.map((lap) => <tr key={lap.number}><th scope="row">{String(lap.number).padStart(2, "0")}</th><td>{formatDistance(lap.distanceMeters, unit, 2)}</td><td>{formatDuration(lap.activeSeconds)}</td>{performance && <td>{formatPerformance(leg.sport, lap.distanceMeters, lap.activeSeconds, unit)}</td>}<td>{lap.avgHeartRate === null ? "—" : `${Math.round(lap.avgHeartRate)} bpm`}</td></tr>)}</tbody></table></div>}
    </section>
  );
}

export default function ActivityDetail({ loaderData: activity }: ActivityRoute.ComponentProps) {
  const { unit } = useDistanceUnit();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const [error, setError] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(activity.title);
  const [savingName, setSavingName] = useState(false);
  const performance = supportsPerformance(activity.sport);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingName(true); setError("");
    try {
      await dataSource.updateActivityTitle(activity.id, draftName.trim());
      await revalidator.revalidate();
      setEditingName(false);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to rename this activity."); }
    finally { setSavingName(false); }
  }

  async function deleteActivity() {
    if (!window.confirm("Delete this activity and all of its sources? Synced activities will stay deleted locally.")) return;
    try {
      await dataSource.deleteActivity(activity.id);
      navigate("/activities", { replace: true });
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to delete this activity."); }
  }
  return (
    <div className="page-stack">
      {error && <p className="form-error" role="alert">{error}</p>}
      {editingName && <form className="activity-name-form" onSubmit={saveName}><label htmlFor="activity-name">Activity name</label><input id="activity-name" value={draftName} onChange={(event) => setDraftName(event.target.value)} maxLength={200} required ref={(input) => input?.focus()} /><div className="inline-actions"><button className="button button--small button--primary" type="submit" disabled={savingName || !draftName.trim()}>{savingName ? "Saving…" : "Save name"}</button><button className="button button--small button--outline" type="button" onClick={() => setEditingName(false)} disabled={savingName}>Cancel</button></div></form>}
      <div className="detail-actions"><Link className="back-link" to="/activities"><ArrowLeft size={16} aria-hidden="true" /> All activities</Link>{!isDemoMode && <span><a className="button button--small button--outline" href={`/api/activities/${activity.id}/export`}><Download size={15} /> Export JSON</a><button className="button button--small button--outline" type="button" onClick={() => void deleteActivity()}><Trash2 size={15} /> Delete</button></span>}</div>
      <div className="detail-header"><div className="detail-header-top"><SportIcon sport={activity.sport} subSport={activity.subSport} /><span className="eyebrow">{sportLabel(activity.sport).toUpperCase()} · {isDemoMode ? "SAMPLE GARMIN ACTIVITY" : activitySourceLabel(activity.sourceOrigins, activity.detailLevel).toUpperCase()}</span></div><div className="activity-name-heading"><h1>{activity.title}</h1>{!isDemoMode && <button className="icon-button" type="button" aria-label="Rename activity" disabled={editingName} onClick={() => { setDraftName(activity.title); setEditingName(true); }}><Pencil size={16} aria-hidden="true" /></button>}</div><p><CalendarDays size={16} aria-hidden="true" /> {formatDate(activity.startedAt, { weekday: "long", month: "long", day: "numeric", year: "numeric" }, activity.timeZone)} <span>·</span> {activity.device ?? "Unknown device"}</p></div>
      <div className="detail-metrics">
        <div className="detail-metric"><Route size={20} aria-hidden="true" /><span>Distance</span><strong>{formatDistance(activity.distanceMeters, unit, 2)}</strong></div>
        <div className="detail-metric"><Clock3 size={20} aria-hidden="true" /><span>Active time</span><strong>{formatDuration(activity.activeSeconds)}</strong></div>
        <div className="detail-metric"><Zap size={20} aria-hidden="true" /><span>{performance ? activity.sport === "running" ? "Avg pace" : "Avg speed" : "Elapsed time"}</span><strong>{performance ? formatPerformance(activity.sport, activity.distanceMeters, activity.activeSeconds, unit, activity.avgSpeedMps) : formatDuration(activity.elapsedSeconds)}</strong></div>
        <div className="detail-metric"><Mountain size={20} aria-hidden="true" /><span>Elevation</span><strong>{activity.elevationMeters === null ? "—" : `${Math.round(activity.elevationMeters)} m`}</strong></div>
        <div className="detail-metric"><Flame size={20} aria-hidden="true" /><span>Calories</span><strong>{activity.calories == null ? "—" : `${Math.round(activity.calories).toLocaleString()} kcal`}</strong></div>
      </div>
      <div className="detail-grid">
        <div className="detail-main-column"><ActivityMap activity={activity} demo={isDemoMode} /><section className="surface-card detail-chart-card" aria-label="Activity sessions"><SectionTitle title={activity.legCount > 1 ? "Multisport sessions" : "Session"} subtitle={`${activity.legCount} ${activity.legCount === 1 ? "leg" : "legs"} in this activity`} /><div className="session-list">{activity.detailLevel === "summary" && <p className="input-help">Session details are unavailable for this summary-only activity.</p>}{activity.legs.map((leg) => <div className="session-row" key={leg.id}><SportIcon sport={leg.sport} subSport={leg.subSport} /><span><strong>{sportLabel(leg.sport)}</strong><small>{formatDistance(leg.distanceMeters, unit)} · {formatDuration(leg.activeSeconds)}</small></span></div>)}</div></section></div>
        <aside className="surface-card detail-insights" aria-label="Activity details"><SectionTitle title="At a glance" /><div className="insight-row"><span className="insight-icon insight-icon--red"><HeartPulse size={19} aria-hidden="true" /></span><span>Average heart rate</span><strong>{activity.avgHeartRate === null ? "—" : `${Math.round(activity.avgHeartRate)} bpm`}</strong></div>{activity.avgPower !== null && <div className="insight-row"><span className="insight-icon insight-icon--blue"><Zap size={19} aria-hidden="true" /></span><span>Average power</span><strong>{Math.round(activity.avgPower)} W</strong></div>}<div className="insight-row"><span className="insight-icon insight-icon--blue"><Clock3 size={19} aria-hidden="true" /></span><span>Elapsed / moving</span><strong>{formatDuration(activity.elapsedSeconds)} / {formatDuration(activity.movingSeconds)}</strong></div><div className="insight-row"><span className="insight-icon insight-icon--navy"><Route size={19} aria-hidden="true" /></span><span>Activity source</span><strong>{isDemoMode ? "Garmin demo" : activitySourceLabel(activity.sourceOrigins, activity.detailLevel)}</strong></div><div className="source-note">{isDemoMode ? "This activity is sample data. No Garmin account is connected to this preview." : activity.detailLevel === "summary" ? "Garmin summary only. The original FIT file is unavailable; sessions, laps, and sensor data are not provided." : "Original FIT measurements are preserved. Missing measurements stay empty."}</div></aside>
      </div>
      {activity.effort && <ActivityEffortCard key={activity.id} activityId={activity.id} effort={activity.effort} />}
      <div className="leg-stack">{activity.legs.map((leg, index) => <LegDetail key={leg.id} leg={leg} index={index} />)}</div>
    </div>
  );
}
