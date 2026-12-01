import { HeartPulse } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useRevalidator } from "react-router";
import { dataSource } from "../lib/data-source";
import { effortSources } from "../lib/performance";
import type { ActivityEffort } from "../lib/types";

export function ActivityEffortCard({ activityId, effort }: { activityId: string; effort: ActivityEffort }) {
  const revalidator = useRevalidator();
  const [exertion, setExertion] = useState(String(effort.perceivedExertion ?? ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setSaved(false);
    try { await dataSource.updateActivityExertion(activityId, exertion ? Number(exertion) : null); await revalidator.revalidate(); setSaved(true); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to save perceived exertion."); }
    finally { setSaving(false); }
  }
  return <section className="surface-card activity-effort" aria-labelledby="activity-effort-title"><div className="activity-effort-overview"><HeartPulse size={23} aria-hidden="true" /><div><h2 id="activity-effort-title">Relative Effort</h2><p>{effort.source ? effortSources[effort.source] : "Add perceived exertion or set your max heart rate in Performance."}</p></div><strong>{effort.score ?? "—"}<small>{effort.score === null ? "Unscored" : "points"}</small></strong></div><form onSubmit={save}><div><label htmlFor="perceived-exertion">How did this activity feel?</label><p id="exertion-help">A rating overrides heart rate. Choose “Use heart rate” to clear it.</p></div><select id="perceived-exertion" value={exertion} onChange={(event) => { setExertion(event.target.value); setSaved(false); }} aria-describedby="exertion-help"><option value="">Use heart rate</option>{["Very easy", "Easy", "Light", "Moderate", "Somewhat hard", "Hard", "Very hard", "Extremely hard", "Near maximum", "Maximum effort"].map((label, index) => <option key={label} value={index + 1}>{index + 1} · {label}</option>)}</select><button className="button button--outline" type="submit" disabled={saving}>{saving ? "Saving…" : "Save exertion"}</button></form>{error && <p className="form-error" role="alert">{error}</p>}{saved && <p role="status" className="effort-save-message">Perceived exertion saved. Effort updated.</p>}<Link to="/performance" className="text-link">View weekly effort →</Link></section>;
}
